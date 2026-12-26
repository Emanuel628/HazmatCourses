import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {accountService} from '../src/auth/accounts.mjs';
import {contactService} from '../src/employer/contacts.mjs';
import {renewalPlanningJoin,renewalTodaySql} from '../src/employer/renewal-planning.mjs';
import {Client} from 'pg';
import {readFile} from 'node:fs/promises';
import {queueRenewalNotices,leaseRenewalNotice,renewalMessage,finishRenewalNotice} from '../src/employer/notifications.mjs';
import {renewalNoticeWorker} from '../src/employer/notification-worker.mjs';
import {migrate} from '../db/migrate.mjs';
test('migration ledger, replay, and checksum drift on disposable PostgreSQL',async()=>{
 const connectionString=process.env.TEST_DATABASE_URL;
 assert.ok(connectionString);
 assert.equal(new URL(connectionString).pathname,'/hazmat_migration_test');
 const client=new Client({connectionString});
 await client.connect();
 try{
  assert.equal(await migrate(client),12);
  assert.equal(await migrate(client),0);
  const {rows}=await client.query('SELECT name,checksum FROM public.hazmat_schema_migrations ORDER BY name');
  assert.equal(rows.length,12);
  assert.ok(rows.every(r=>/^[a-f0-9]{64}$/.test(r.checksum)));
  await client.query("UPDATE public.hazmat_schema_migrations SET checksum='invalid' WHERE name=$1",[rows[0].name]);
  await assert.rejects(migrate(client),/Migration history mismatch/);
  await client.query('UPDATE public.hazmat_schema_migrations SET checksum=$1 WHERE name=$2',[rows[0].checksum,rows[0].name]);
  assert.equal(await migrate(client),0);
  // Run the actual shared SQL projection with a fixed test clock. The public
  // service never accepts a caller-supplied as-of date.
  const boundary=await client.query(`WITH fixtures(id,course_key,completed_at) AS (VALUES
   (1,'ground','2024-02-27T23:59:59Z'::timestamptz),
   (2,'ground','2024-02-29T01:30:00Z'::timestamptz),
   (3,'ground','2024-02-29T23:30:00-02:00'::timestamptz),
   (4,'air','2024-02-29T01:30:00Z'::timestamptz),
   (5,'sea','2024-02-29T01:30:00Z'::timestamptz),
   (6,'ground',NULL::timestamptz),(7,'other','2024-02-29T01:30:00Z'::timestamptz))
   SELECT r.id,plan.due_on::text AS "dueOn",renewal.state,renewal.days_remaining AS "daysRemaining"
   FROM fixtures r CROSS JOIN LATERAL (SELECT r.completed_at) t
   ${renewalPlanningJoin.replace(renewalTodaySql,"DATE '2027-02-28'")} ORDER BY r.id`);
  assert.deepEqual(boundary.rows,[
   {id:1,dueOn:'2027-02-27',state:'past',daysRemaining:-1},
   {id:2,dueOn:'2027-02-28',state:'today',daysRemaining:0},
   {id:3,dueOn:'2027-03-01',state:'future',daysRemaining:1},
   {id:4,dueOn:null,state:'review',daysRemaining:null},
   {id:5,dueOn:null,state:'review',daysRemaining:null},
   {id:6,dueOn:null,state:null,daysRemaining:null},
   {id:7,dueOn:null,state:null,daysRemaining:null}
  ]);
  await client.query('CREATE ROLE hazmat_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT');
  await client.query(await readFile(new URL('../db/runtime-grants.sql',import.meta.url),'utf8'));
  const {rows:[a,b]}=await client.query("INSERT INTO employers(name) VALUES('Tenant A'),('Tenant B') RETURNING id");
  const tokens=[randomBytes(32).toString('hex'),randomBytes(32).toString('hex')];
  for(const [i,tenant] of [a,b].entries()){
   const {rows:[account]}=await client.query("INSERT INTO accounts(email,password_hash,verified_at) VALUES($1,'fixture',now()) RETURNING id",['fixture'+i+'@example.com']);
   await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES($1,$2)',[tenant.id,account.id]);
   await client.query("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(tokens[i]).digest(),account.id]);
  }
  const {rows:[unverified]}=await client.query("INSERT INTO accounts(email,password_hash) VALUES('verify-fixture@example.com','fixture') RETURNING id");
  const digest=randomBytes(32),replacement=randomBytes(32),reset=randomBytes(32);
  const issue=async(id,purpose,hash)=>(await client.query('SELECT public.issue_account_action($1,$2,$3) AS ok',[id,purpose,hash])).rows[0].ok;
  const redeem=async(hash,purpose,password=null)=>(await client.query('SELECT public.redeem_account_action($1,$2,$3) AS ok',[hash,purpose,password])).rows[0].ok;
  assert.equal(await issue(unverified.id,'reset_password',reset),false);
  assert.equal(await issue(unverified.id,'verify_email',digest),true);
  assert.equal(await issue(unverified.id,'verify_email',replacement),true);
  assert.equal(await redeem(digest,'verify_email'),false);
  assert.equal(await redeem(replacement,'reset_password'),false);
  assert.equal(await redeem(replacement,'verify_email'),true);
  assert.equal(await redeem(replacement,'verify_email'),false);
  assert.equal(await issue(unverified.id,'reset_password',reset),true);
  await client.query("UPDATE account_action_tokens SET created_at=now()-interval '2 hours',expires_at=now()-interval '1 hour' WHERE token_hash=$1",[reset]);
  const passwordHash='scrypt-v1'+String.fromCharCode(36)+'a'.repeat(32)+String.fromCharCode(36)+'b'.repeat(64);
  assert.equal(await redeem(reset,'reset_password',passwordHash),false);
  const fresh=randomBytes(32);
  assert.equal(await issue(unverified.id,'reset_password',fresh),true);
  await client.query("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[randomBytes(32),unverified.id]);
  assert.equal(await redeem(fresh,'reset_password',passwordHash),true);
  assert.equal((await client.query('SELECT * FROM sessions WHERE account_id=$1',[unverified.id])).rowCount,0);
  assert.equal(await redeem(fresh,'reset_password',passwordHash),false);
  await client.query('SET ROLE hazmat_runtime');
  try{
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[a.id]);
   await client.query("INSERT INTO employee_contacts(employer_id,first_name,last_name) VALUES($1,'Test','Learner')",[a.id]);
   assert.equal((await client.query('SELECT * FROM employee_contacts')).rowCount,1);
   await client.query('COMMIT');
   assert.equal((await client.query('SELECT * FROM employee_contacts')).rowCount,0);
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   assert.equal((await client.query('SELECT * FROM employee_contacts')).rowCount,0);
   assert.equal((await client.query('DELETE FROM employee_contacts WHERE employer_id=$1',[a.id])).rowCount,0);
   await assert.rejects(client.query("INSERT INTO employee_contacts(employer_id,first_name,last_name) VALUES($1,'Forbidden','Contact')",[a.id]),{code:'42501'});
   await client.query('ROLLBACK');
   await assert.rejects(client.query('CREATE TABLE public.forbidden(id int)'),{code:'42501'});
   await assert.rejects(client.query('DELETE FROM employer_audit_events'),{code:'42501'});
   await assert.rejects(client.query('SELECT * FROM hazmat_schema_migrations'),{code:'42501'});
   await assert.rejects(client.query('SELECT * FROM account_action_tokens'),{code:'42501'});
   assert.equal((await client.query("SELECT public.issue_account_action(NULL,'verify_email',NULL) AS ok")).rows[0].ok,false);
   const accountApi=await accountService({query:(...args)=>client.query(...args)});
   const {rows:[newAccount]}=await client.query("INSERT INTO accounts(email,password_hash) VALUES('action-service@example.com','fixture') RETURNING id");
   assert.equal(await accountApi.issueAction('missing@example.com','verify_email'),null);
   const verification=await accountApi.issueAction('action-service@example.com','verify_email');
   assert.equal(verification.email,'action-service@example.com');
   assert.equal(await accountApi.verifyEmail(verification.token),true);
   assert.equal(await accountApi.verifyEmail(verification.token),false);
   const recovery=await accountApi.issueAction('action-service@example.com','reset_password');
   assert.equal(await accountApi.resetPassword(recovery.token,'short'),false);
   assert.equal(await accountApi.resetPassword(recovery.token,'a sufficiently long test password'),true);
   assert.equal(await accountApi.resetPassword(recovery.token,'another sufficiently long password'),false);
   assert.equal((await accountApi.authenticate('action-service@example.com','a sufficiently long test password')).accountId,newAccount.id);
   const queuedHash=randomBytes(32);
   const queue=async(hash,payload)=>(await client.query("SELECT public.queue_account_email($1,'reset_password',$2,$3) AS ok",[newAccount.id,hash,payload])).rows[0].ok;
   assert.equal(await queue(queuedHash,Buffer.alloc(1)),false);
   assert.equal(await queue(queuedHash,randomBytes(64)),true);
   const {rows:[job]}=await client.query('SELECT * FROM public.lease_account_email()');
   assert.ok(job.token_hash.equals(queuedHash));
   assert.equal((await client.query('SELECT * FROM public.lease_account_email()')).rowCount,0);
   const finish=async(lease,sent)=>(await client.query('SELECT public.finish_account_email($1,$2,$3) AS ok',[job.id,lease,sent])).rows[0].ok;
   assert.equal(await finish(randomUUID(),true),false);
   assert.equal(await finish(job.lease_id,true),true);
   assert.equal(await finish(job.lease_id,true),false);
   await assert.rejects(client.query('SELECT * FROM account_email_outbox'),{code:'42501'});
   await assert.rejects(client.query('UPDATE accounts SET verified_at=NULL'),{code:'42501'});
   await assert.rejects(client.query('UPDATE employer_owners SET account_id=account_id'),{code:'42501'});
   const service=contactService({connect:async()=>({query:client.query.bind(client),release(){}})});
   assert.equal((await service.list(tokens[0])).total,1);
   assert.equal((await service.list(tokens[1])).total,0);
   const emptyOverview=await service.overview(tokens[0]);
   assert.equal(emptyOverview.contacts,1);
   assert.deepEqual(emptyOverview.totals,{requests:0,granted:0,unissued:0,revoked:0});
   assert.deepEqual(emptyOverview.recent,[]);
   assert.deepEqual(emptyOverview.training,{started:0,completed:0,unknown:0});
   assert.deepEqual(emptyOverview.renewals,{asOf:emptyOverview.renewals.asOf,past:0,today:0,future:0,review:0,next:[]});
   assert.deepEqual(emptyOverview.external,{total:0,past:0,today:0,future:0,review:0});
   // Synthetic access fixtures under the restricted role; no payment or delivery services.
   const insertRequest=async(tenant,name,course)=>(await client.query("INSERT INTO enrollment_requests(employer_id,request_key,learner_first,learner_last,learner_email,course_key) VALUES($1,$2,$3,'Overview',$4,$5) RETURNING id",[tenant,randomUUID(),name,name.toLowerCase()+'@example.com',course])).rows[0].id;
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[a.id]);
   const groundRequest=await insertRequest(a.id,'Ground','ground');
   await insertRequest(a.id,'Air','air');
   const seaRequest=await insertRequest(a.id,'Sea','sea');
   await client.query("INSERT INTO course_entitlements(employer_id,request_id,payment_reference) VALUES($1,$2,'fixture-grant')",[a.id,groundRequest]);
   await client.query("INSERT INTO course_entitlements(employer_id,request_id,payment_reference,revoked_at) VALUES($1,$2,'fixture-revoked',now())",[a.id,seaRequest]);
   await client.query('COMMIT');
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   await insertRequest(b.id,'OtherTenant','ground');
   await client.query('COMMIT');
   // A trusted, privileged fixture writer supplies evidence. Runtime can never
   // manufacture starts or graded completion records, even for its own tenant.
   await client.query('RESET ROLE');
   const {rows:[groundGrant]}=await client.query("UPDATE course_entitlements SET claimed_account_id=$3 WHERE employer_id=$1 AND request_id=$2 RETURNING id",[a.id,groundRequest,newAccount.id]);
   const {rows:[seaGrant]}=await client.query("UPDATE course_entitlements SET claimed_account_id=$3 WHERE employer_id=$1 AND request_id=$2 RETURNING id",[a.id,seaRequest,unverified.id]);
   const insertEvidence=(tenant,grant,learner,correct,total,completed)=>client.query(
    "INSERT INTO platform_training_records(employer_id,entitlement_id,learner_account_id,curriculum_revision,evidence_reference,started_at,completed_at,assessment_correct,assessment_total) VALUES($1,$2,$3,'fixture-revision','fixture-evidence',now()-interval '2 hours',CASE WHEN $6::boolean THEN now()-interval '1 hour' END,$4,$5)",
    [tenant,grant,learner,correct,total,completed]);
   await assert.rejects(insertEvidence(a.id,groundGrant.id,newAccount.id,7,10,true),{code:'23514'});
   await assert.rejects(insertEvidence(a.id,groundGrant.id,unverified.id,8,10,true),{code:'23503'});
   await assert.rejects(insertEvidence(b.id,groundGrant.id,newAccount.id,8,10,true),{code:'23503'});
   await insertEvidence(a.id,groundGrant.id,newAccount.id,8,10,true);
   await assert.rejects(insertEvidence(a.id,groundGrant.id,newAccount.id,9,10,true),{code:'23505'});
   await insertEvidence(a.id,seaGrant.id,unverified.id,null,null,false);
   await client.query('SET ROLE hazmat_runtime');
   assert.equal((await client.query('SELECT * FROM platform_training_records')).rowCount,0);
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[a.id]);
   assert.equal((await client.query('SELECT * FROM platform_training_records')).rowCount,2);
   await client.query('COMMIT');
   await assert.rejects(client.query('UPDATE platform_training_records SET assessment_correct=10'),{code:'42501'});
   await assert.rejects(client.query('DELETE FROM platform_training_records'),{code:'42501'});
   await assert.rejects(insertEvidence(a.id,groundGrant.id,newAccount.id,8,10,true),{code:'42501'});
   const overviewA=await service.overview(tokens[0]),overviewB=await service.overview(tokens[1]);
   assert.deepEqual(overviewA.training,{started:1,completed:1,unknown:1});
   assert.deepEqual(overviewB.training,{started:0,completed:0,unknown:1});
   assert.equal(overviewA.renewals.future,1);assert.equal(overviewA.renewals.past,0);assert.equal(overviewA.renewals.review,0);
   assert.equal(overviewA.renewals.next.length,1);assert.equal(overviewA.renewals.next[0].employee,'Ground Overview');
   assert.deepEqual(overviewB.renewals,{asOf:overviewB.renewals.asOf,past:0,today:0,future:0,review:0,next:[]});
   assert.equal(overviewA.contacts,1);
   assert.deepEqual(overviewA.totals,{requests:3,granted:1,unissued:1,revoked:1});
   assert.deepEqual(overviewA.courses,[
    {course:'ground',requests:1,granted:1,unissued:0,revoked:0},
    {course:'air',requests:1,granted:0,unissued:1,revoked:0},
    {course:'sea',requests:1,granted:0,unissued:0,revoked:1}
   ]);
   assert.deepEqual(overviewA.recent.map(r=>r.employee).sort(),['Air Overview','Ground Overview','Sea Overview']);
   assert.ok(overviewA.recent.every(r=>Object.keys(r).sort().join(',')==='access,course,employee,requestedAt'));
   assert.deepEqual(overviewB.totals,{requests:1,granted:0,unissued:1,revoked:0});
   assert.deepEqual(overviewB.recent.map(r=>r.employee),['OtherTenant Overview']);
   assert.equal((await client.query('SELECT * FROM enrollment_requests')).rowCount,0);
   // Match exact name/email, never name alone. Request-only identities persist
   // after contact deletion and are never replaced with another same-name contact.
   const matchedContact=await service.create(tokens[0],{first:'Ground',last:'Overview',email:'ground@example.com',department:'Safety',location:'Site A'});
   const sameName=await service.create(tokens[0],{first:'Ground',last:'Overview',email:'different@example.com',department:'Warehouse'});
   const noEmail=await service.create(tokens[0],{first:'Ground',last:'Overview'});
   const matrix=await service.trainingMatrix(tokens[0],{search:'Ground Overview'});
   assert.equal(matrix.total,3);
   const actual=matrix.employees.find(row=>row.email==='ground@example.com');
   assert.equal(actual.inDirectory,true);assert.equal(actual.department,'Safety');assert.equal(actual.location,'Site A');
   assert.deepEqual(Object.keys(actual.courses),['ground']);assert.equal(actual.courses.ground.access,'granted');
   assert.equal(actual.courses.ground.progress.correct,8);
   assert.equal(actual.courses.ground.progress.total,10);
   assert.ok(actual.courses.ground.progress.completedAt);
   const renewal=actual.courses.ground.renewal;
   assert.equal(renewal.state,'future');
   assert.equal(renewal.dueOn,overviewA.renewals.next[0].dueOn);
   assert.equal(renewal.daysRemaining,(Date.parse(renewal.dueOn)-Date.parse(renewal.asOf))/86400000);
   assert.equal((await service.trainingMatrix(tokens[0],{course:'ground',renewal:'future',through:renewal.dueOn})).total,1);
   assert.equal((await service.trainingMatrix(tokens[0],{renewal:'future',through:'2000-01-01'})).total,0);
   assert.equal((await service.trainingMatrix(tokens[1],{renewal:'future'})).total,0);
   assert.equal((await service.trainingMatrix(tokens[0],{course:'sea',renewal:'review'})).total,0);
   assert.equal((await service.trainingMatrix(tokens[0],{course:'air',access:'unissued'})).employees[0].courses.air.renewal,null);
   await assert.rejects(service.trainingMatrix(tokens[0],{through:'2026-02-30'}),{code:'INVALID_FILTER'});
   assert.equal(actual.courses.ground.progress.revision,'fixture-revision');
   assert.deepEqual(Object.keys(actual.courses.ground.progress).sort(),['completedAt','correct','revision','startedAt','total']);
   assert.equal((await service.trainingMatrix(tokens[0],{learning:'completed'})).total,1);
   assert.equal((await service.trainingMatrix(tokens[0],{learning:'started',access:'revoked',course:'sea'})).total,1);
   assert.equal((await service.trainingMatrix(tokens[0],{learning:'completed',course:'sea'})).total,0);
   assert.equal((await service.trainingMatrix(tokens[0],{learning:'unknown',course:'air'})).employees[0].courses.air.progress,null);
   assert.equal((await service.trainingMatrix(tokens[1],{learning:'completed'})).total,0);
   assert.deepEqual(matrix.employees.find(row=>row.email==='different@example.com').courses,{});
   assert.deepEqual(matrix.employees.find(row=>row.email===null).courses,{});
   assert.equal((await service.trainingMatrix(tokens[0],{department:'Safety',location:'Site A',course:'ground',access:'granted'})).total,1);
   const missing=await service.trainingMatrix(tokens[0],{search:'Ground Overview',course:'ground',access:'no_request'});
   assert.equal(missing.total,2);assert.ok(missing.employees.every(row=>!row.courses.ground));
   const pending=await service.trainingMatrix(tokens[0],{course:'air',access:'unissued'});
   assert.equal(pending.total,1);assert.equal(pending.employees[0].first,'Air');assert.equal(pending.employees[0].inDirectory,false);
   const paged=await service.trainingMatrix(tokens[0],{search:'Ground Overview',limit:1,offset:1});
   assert.equal(paged.total,3);assert.equal(paged.employees.length,1);
   assert.deepEqual(await service.trainingMatrix(tokens[0],{search:'Ground Overview',limit:1,offset:10}),{total:3,employees:[]});
   const otherTenant=await service.trainingMatrix(tokens[1]);assert.equal(otherTenant.total,1);assert.equal(otherTenant.employees[0].first,'OtherTenant');
   // External evidence is independent of platform progress, selected by exact
   // contact identity/version, reviewed by the authenticated employer.
   assert.equal(actual.contactId,matchedContact.id);
   const external={id:randomUUID(),contactId:matchedContact.id,contactVersion:matchedContact.version,course:'ground',
    title:'External DOT training',scope:'Training and assessment documented',provider:'Fixture trainer',providerAddress:'Business address',
    materials:'Material reference',evidence:'Completion evidence reference',reviewed:true,completedOn:'2024-02-29',reviewOn:'9999-12-31',reviewBasis:'Employer planning policy'};
   await assert.rejects(service.createExternal(tokens[1],external),{code:'CONTACT_CONFLICT'});
   await assert.rejects(service.createExternal(tokens[0],{...external,contactVersion:'999'}),{code:'CONTACT_CONFLICT'});
   await assert.rejects(service.createExternal(tokens[0],{...external,completedOn:'9999-01-01'}),{code:'INVALID_EXTERNAL_RECORD'});
   assert.deepEqual(await service.createExternal(tokens[0],external),{id:external.id});
   assert.deepEqual(await service.createExternal(tokens[0],external),{id:external.id});
   await assert.rejects(service.createExternal(tokens[0],{...external,title:'Changed'}),{code:'EXTERNAL_RECORD_CONFLICT'});
   await assert.rejects(service.createExternal(tokens[0],{...external,id:randomUUID()}),{code:'EXTERNAL_RECORD_CONFLICT'});
   const airExternal={...external,id:randomUUID(),contactId:noEmail.id,contactVersion:noEmail.version,course:'air',completedOn:'2024-02',reviewOn:'',reviewBasis:''};
   await service.createExternal(tokens[0],airExternal);
   const seaExternal={...external,id:randomUUID(),contactId:sameName.id,contactVersion:sameName.version,course:'sea',completedOn:'2024-02-29',reviewOn:'2024-03-01'};
   await service.createExternal(tokens[0],seaExternal);
   assert.deepEqual((await service.overview(tokens[0])).external,{total:3,past:1,today:0,future:1,review:1});
   assert.deepEqual((await service.overview(tokens[0])).training,overviewA.training);
   assert.deepEqual((await service.overview(tokens[1])).external,{total:0,past:0,today:0,future:0,review:0});
   assert.equal((await service.listExternal(tokens[0],{contact:matchedContact.id})).total,1);
   assert.equal((await service.listExternal(tokens[0],{course:'air',state:'review'})).records[0].completedOn,'2024-02');
   assert.equal((await service.listExternal(tokens[0],{through:'2024-03-01',state:'past'})).records[0].id,seaExternal.id);
   assert.equal((await service.listExternal(tokens[0],{limit:1,offset:2})).records.length,1);
   assert.deepEqual(await service.listExternal(tokens[1],{contact:matchedContact.id}),{total:0,records:[]});
   await assert.rejects(service.withdrawExternal(tokens[1],{id:external.id,confirm:true}),{code:'EXTERNAL_RECORD_CONFLICT'});
   assert.equal((await client.query('SELECT * FROM external_training_records')).rowCount,0);
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   assert.equal((await client.query('SELECT * FROM external_training_records')).rowCount,0);
   await assert.rejects(client.query('INSERT INTO external_training_withdrawals(employer_id,record_id,withdrawn_by) VALUES($1,$2,$3)',[a.id,external.id,newAccount.id]),{code:'42501'});
   await client.query('ROLLBACK');
   await assert.rejects(client.query('UPDATE external_training_records SET course_title=course_title'),{code:'42501'});
   await assert.rejects(client.query('DELETE FROM external_training_records'),{code:'42501'});
   await service.withdrawExternal(tokens[0],{id:seaExternal.id,confirm:true});
   assert.deepEqual(await service.withdrawExternal(tokens[0],{id:seaExternal.id,confirm:true}),{id:seaExternal.id,withdrawn:true});
   assert.equal((await service.listExternal(tokens[0],{state:'withdrawn'})).records[0].id,seaExternal.id);
   assert.equal((await service.overview(tokens[0])).external.total,2);
   await assert.rejects(client.query('DELETE FROM external_training_withdrawals'),{code:'42501'});
   assert.deepEqual(await service.deleteSelected(tokens[0],[{id:matchedContact.id,version:matchedContact.version}]),{deleted:1});
   const externalPreserved=(await service.listExternal(tokens[0],{contact:matchedContact.id})).records[0];
   assert.equal(externalPreserved.inDirectory,false);
   assert.equal(externalPreserved.email,'ground@example.com');
   assert.deepEqual(await service.createExternal(tokens[0],external),{id:external.id});
   await assert.rejects(service.createExternal(tokens[0],{...external,id:randomUUID()}),{code:'CONTACT_CONFLICT'});

   const preserved=await service.trainingMatrix(tokens[0],{course:'ground',access:'granted'});
   assert.equal(preserved.total,1);assert.equal(preserved.employees[0].inDirectory,false);
   assert.equal(preserved.employees[0].email,'ground@example.com');
   assert.equal(preserved.employees[0].courses.ground.progress.correct,8);
   assert.equal(preserved.employees[0].courses.ground.renewal.dueOn,renewal.dueOn);
   // Completed sea evidence on a revoked entitlement still needs policy review.
   // Only the privileged fixture writer may record completion.
   await client.query('RESET ROLE');
   await client.query("UPDATE platform_training_records SET completed_at=started_at,assessment_correct=9,assessment_total=10 WHERE employer_id=$1 AND entitlement_id=$2",[a.id,seaGrant.id]);
   await client.query('SET ROLE hazmat_runtime');
   const seaReview=await service.trainingMatrix(tokens[0],{course:'sea',renewal:'review',access:'revoked'});
   assert.equal(seaReview.total,1);
   assert.deepEqual(seaReview.employees[0].courses.sea.renewal,{asOf:seaReview.employees[0].courses.sea.renewal.asOf,state:'review',dueOn:null,daysRemaining:null});
   assert.equal((await service.trainingMatrix(tokens[0],{course:'sea',renewal:'review',through:'9999-12-31'})).total,0);
   assert.equal((await service.overview(tokens[0])).renewals.review,1);
   assert.equal((await service.overview(tokens[1])).renewals.review,0);
   assert.deepEqual(await service.deleteSelected(tokens[0],[{id:sameName.id,version:sameName.version},{id:noEmail.id,version:noEmail.version}]),{deleted:2});
   const contact=await service.create(tokens[0],{first:'Service',last:'Fixture'});
   await assert.rejects(service.update(tokens[1],contact.id,contact.version,{first:'Other',last:'Tenant'}),{code:'CONTACT_CONFLICT'});
   const updated=await service.update(tokens[0],contact.id,contact.version,{first:'Updated',last:'Fixture',location:'Training site'});
   await assert.rejects(service.update(tokens[0],contact.id,contact.version,{first:'Stale',last:'Fixture'}),{code:'CONTACT_CONFLICT'});
   await assert.rejects(service.deleteAll(tokens[0],'DELETE',2),{code:'REAUTH_REQUIRED'});
   const input={first:'Service',last:'Fixture',email:'learner@example.com',course:'ground',requestKey:randomUUID(),resolution:{action:'skip'}};
   const request=await service.requestEnrollment(tokens[0],input);
   assert.deepEqual(await service.requestEnrollment(tokens[0],input),request);
   assert.equal((await service.enrollmentMatch(tokens[0],{first:input.first,last:input.last,email:input.email})).matches.length,0);
   // A fresh key does not authorize a second request for the same learner/course.
   // The save attempted in the rejected transaction must also be rolled back.
   await assert.rejects(service.requestEnrollment(tokens[0],{...input,requestKey:randomUUID(),department:'Safety',resolution:{action:'save'}}),{code:'ENROLLMENT_CONFLICT'});
   assert.equal((await service.enrollmentMatch(tokens[0],{first:input.first,last:input.last,email:input.email})).matches.length,0);
   const save={...input,first:'Saved',email:'saved@example.com',requestKey:randomUUID(),department:'Safety',resolution:{action:'save'}};
   const savedRequest=await service.requestEnrollment(tokens[0],save);
   assert.deepEqual(await service.requestEnrollment(tokens[0],save),savedRequest);
   const saved=(await service.enrollmentMatch(tokens[0],{first:' saved ',last:'FIXTURE',email:'SAVED@example.com'})).exact;
   assert.ok(saved);assert.equal(saved.department,'Safety');
   assert.equal((await service.enrollmentMatch(tokens[1],{first:save.first,last:save.last,email:save.email})).exact,null);
   const reusable=await service.create(tokens[0],{first:'Reusable',last:'Fixture',email:'reusable@example.com',department:'Safety'});
   const reuse={...input,first:'Reusable',email:'reusable@example.com',requestKey:randomUUID(),department:'Do not overwrite',resolution:{action:'reuse',id:reusable.id,version:reusable.version}};
   const reusedRequest=await service.requestEnrollment(tokens[0],reuse);
   assert.deepEqual(await service.requestEnrollment(tokens[0],reuse),reusedRequest);
   assert.equal((await service.enrollmentMatch(tokens[0],{first:reuse.first,last:reuse.last,email:reuse.email})).exact.department,'Safety');
   await assert.rejects(service.requestEnrollment(tokens[0],{...reuse,requestKey:randomUUID()}),{code:'ENROLLMENT_CONFLICT'});
   await assert.rejects(service.requestEnrollment(tokens[0],{...save,requestKey:randomUUID()}),{code:'CONTACT_CONFLICT'});
   const newEmail={first:'Updated',last:'Fixture',email:'updated@example.com',department:'Warehouse',course:'ground',requestKey:randomUUID(),resolution:{action:'update',id:updated.id,version:updated.version}};
   assert.deepEqual((await service.enrollmentMatch(tokens[0],{first:newEmail.first,last:newEmail.last,email:newEmail.email})).matches.map(c=>c.id),[updated.id]);
   await assert.rejects(service.requestEnrollment(tokens[1],newEmail),{code:'CONTACT_CONFLICT'});
   const newRequest=await service.requestEnrollment(tokens[0],newEmail);
   assert.deepEqual(await service.requestEnrollment(tokens[0],newEmail),newRequest);
   const changed=(await service.enrollmentMatch(tokens[0],{first:newEmail.first,last:newEmail.last,email:newEmail.email})).exact;
   assert.equal(changed.id,updated.id);assert.equal(changed.location,'Training site');assert.equal(changed.department,'Warehouse');
   await assert.rejects(service.requestEnrollment(tokens[0],{...newEmail,requestKey:randomUUID(),email:'stale@example.com'}),{code:'CONTACT_CONFLICT'});
   assert.deepEqual(await service.deleteSelected(tokens[0],[{id:changed.id,version:changed.version},{id:saved.id,version:saved.version},{id:reusable.id,version:reusable.version}]),{deleted:3});
   assert.deepEqual(await service.requestEnrollment(tokens[0],newEmail),newRequest);
   assert.equal((await service.list(tokens[0])).total,1);
   assert.equal((await client.query('SELECT * FROM employee_contacts')).rowCount,0);
   await assert.rejects(service.list(randomBytes(32).toString('hex')),{code:'UNAUTHENTICATED'});
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
  // Renewal notices: due-date trigger, idempotency, tenant scope, withdrawal.
  const key=randomBytes(32);
  const {rows:[owner]}=await client.query('SELECT account_id FROM employer_owners WHERE employer_id=$1',[a.id]);
  const external=async(reviewOn,email,first='Notice',completed='2020-01-01')=>{const id=randomUUID(),contact=randomUUID();if(email)await client.query('INSERT INTO employee_contacts(employer_id,id,first_name,last_name,email) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[a.id,contact,first,'Fixture-'+id,email.toLowerCase()]);await client.query(`INSERT INTO external_training_records(employer_id,id,source_contact_id,source_contact_version,learner_first,learner_last,learner_email,course_key,course_title,scope_description,provider_name,provider_address,materials_reference,evidence_reference,completed_on,completion_precision,review_on,review_basis,recorded_by)
   VALUES($1,$2,$3,1,$7,'Fixture',$4,'sea','Course','Scope','Provider','Address','Materials','Evidence',$8::date,'day',$5::date,'Policy',$6)`,[a.id,id,contact,email,reviewOn,owner.account_id,first,completed]);return id;};
  const dueId=await external('2021-01-01','notice@example.com');
  await external('9999-01-01','later@example.com');
  await external('2021-01-01',null);
  // Retrained since: the older due record must not be queued.
  await external('2021-01-01','retrained@example.com','Retrained');
  await external('9999-01-01','RETRAINED@example.com','Retrained','2024-01-01');
  // A verified ground completion more than three years old is also due.
  const {rows:[req]}=await client.query("INSERT INTO enrollment_requests(employer_id,request_key,learner_first,learner_last,learner_email,course_key) VALUES($1,$2,'Platform','Fixture','platform-notice@example.com','ground') RETURNING id",[a.id,randomUUID()]);
  const {rows:[grant]}=await client.query("INSERT INTO course_entitlements(employer_id,request_id,payment_reference,claimed_account_id) VALUES($1,$2,'fixture-notice',$3) RETURNING id",[a.id,req.id,owner.account_id]);
  await client.query("INSERT INTO platform_training_records(employer_id,entitlement_id,learner_account_id,curriculum_revision,evidence_reference,started_at,completed_at,assessment_correct,assessment_total) VALUES($1,$2,$3,'fixture','fixture','2020-01-01','2020-01-02',10,10)",[a.id,grant.id,owner.account_id]);
  await client.query('SET ROLE hazmat_runtime');
  try{
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:0});
   await client.query('ROLLBACK');
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[a.id]);
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:2});
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:0});
   const first=await leaseRenewalNotice(client,a.id),second=await leaseRenewalNotice(client,a.id);
   const job=[first,second].find(j=>j.external_record_id===dueId),platform=[first,second].find(j=>j.entitlement_id===grant.id);
   assert.equal(renewalMessage(platform,a.id,key).to,'platform-notice@example.com');
   assert.equal(await finishRenewalNotice(client,a.id,platform,true),true);
   assert.equal(renewalMessage(job,a.id,key).to,'notice@example.com');
   assert.equal(await finishRenewalNotice(client,a.id,job,false),true);
   // Retraining after a notice is queued retires it before the next attempt.
   await client.query('SAVEPOINT retrain');
   await external('9999-01-01','notice@example.com','Notice','2025-01-01');
   await client.query('UPDATE training_notification_outbox SET next_attempt_at=now()');
   assert.equal(await leaseRenewalNotice(client,a.id),null);
   await client.query('ROLLBACK TO SAVEPOINT retrain');
   // So does deleting the contact or changing its address.
   for(const change of ["DELETE FROM employee_contacts WHERE email='notice@example.com'","UPDATE employee_contacts SET email='moved@example.com' WHERE email='notice@example.com'"]){
    await client.query('SAVEPOINT contact');
    assert.equal((await client.query(change)).rowCount,1);
    await client.query('UPDATE training_notification_outbox SET next_attempt_at=now()');
    assert.equal(await leaseRenewalNotice(client,a.id),null);
    assert.equal((await client.query('SELECT stopped_reason FROM training_notification_outbox WHERE external_record_id=$1',[dueId])).rows[0].stopped_reason,'contact_changed');
    await client.query('ROLLBACK TO SAVEPOINT contact');
   }
   await client.query('INSERT INTO external_training_withdrawals(employer_id,record_id,withdrawn_by) VALUES($1,$2,$3)',[a.id,dueId,owner.account_id]);
   await client.query('UPDATE training_notification_outbox SET next_attempt_at=now()');
   assert.equal(await leaseRenewalNotice(client,a.id),null);
   const {rows:[row]}=await client.query('SELECT failed_at,stopped_reason,octet_length(encrypted_payload) AS size FROM training_notification_outbox WHERE external_record_id=$1',[dueId]);
   assert.ok(row.failed_at);assert.equal(row.size,0);assert.equal(row.stopped_reason,'withdrawn');
   await assert.rejects(client.query('DELETE FROM training_notification_outbox'),{code:'42501'});
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
  // The worker end to end with real commits, restricted role and a fake provider.
  await client.query('SET ROLE hazmat_runtime');
  try{
   const sent=[];
   const worker=renewalNoticeWorker({key,pool:{query:(...args)=>client.query(...args),connect:async()=>({query:client.query.bind(client),release(){}})},send:async(message,{idempotencyKey})=>{sent.push([message.to,idempotencyKey]);}});
   for(let i=0;i<3;i++)assert.equal((await worker.runOnce()).errors,0);
   assert.deepEqual(sent.map(s=>s[0]).sort(),['notice@example.com','platform-notice@example.com']);
   assert.equal(new Set(sent.map(s=>s[1])).size,2);
   // Employer view: own notices only, no recipient data.
   const status=contactService({connect:async()=>({query:client.query.bind(client),release(){}})});
   const own=await status.listNotices(tokens[0]);
   assert.deepEqual(own.counts,{waiting:0,sent:2,stopped:0});assert.equal(own.total,2);
   assert.deepEqual(own.notices.map(n=>n.source).sort(),['external','platform']);
   assert.ok(own.notices.every(n=>n.first&&n.sentAt&&!('email' in n)&&!JSON.stringify(n).includes('@')));
   assert.equal((await status.listNotices(tokens[0],{status:'stopped'})).total,0);
   assert.equal((await status.listNotices(tokens[0],{limit:1,offset:1})).notices.length,1);
   assert.equal((await status.listNotices(tokens[1])).total,0);
   await assert.rejects(status.listNotices(tokens[0],{status:'bogus'}),{code:'INVALID_FILTER'});
   await assert.rejects(status.listNotices(randomBytes(32).toString('hex')),{code:'UNAUTHENTICATED'});
  }finally{await client.query('RESET ROLE');}
  assert.equal((await client.query('SELECT * FROM account_email_outbox WHERE sent_at IS NOT NULL AND encrypted_payload=decode(repeat(\'00\',30),\'hex\')')).rowCount,1);
 }finally{await client.end();}
});



