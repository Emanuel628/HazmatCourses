import {hashPassword} from '../src/auth/passwords.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {accountService} from '../src/auth/accounts.mjs';
import {sessionService} from '../src/auth/sessions.mjs';
import {contactService} from '../src/employer/contacts.mjs';
import {courseCertificateIssuer} from '../src/employer/course-certificates.mjs';
import {readTrainingEvidence,trainingEvidenceVersion} from '../src/employer/training-records.mjs';
import {renewalPlanningJoin,renewalTodaySql} from '../src/employer/renewal-planning.mjs';
import {Client} from 'pg';
import {readFile,readdir,copyFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {queueRenewalNotices,leaseRenewalNotice,validateRenewalLease,renewalMessage,finishRenewalNotice} from '../src/employer/notifications.mjs';
import {renewalNoticeWorker} from '../src/employer/notification-worker.mjs';
import {migrate} from '../db/migrate.mjs';
import {paymentService} from '../src/employer/payment-service.mjs';
import {verifyReleaseDatabase} from '../db/release-preflight.mjs';
import {checkForkliftHttp} from './forklift-http-integration.mjs';
test('migration ledger, replay, and checksum drift on disposable PostgreSQL',async()=>{
 const connectionString=process.env.TEST_DATABASE_URL;
 assert.ok(connectionString);
 assert.equal(new URL(connectionString).pathname,'/hazmat_migration_test');
 const client=new Client({connectionString});
 await client.connect();
 try{
  // Reproduce the production ledger (001–004), not a new empty database.
  const initial=await mkdtemp(join(tmpdir(),'hazmat-pre-005-'));
  try{
   const migrationDir=new URL('../db/migrations/',import.meta.url);
   for(const name of (await readdir(migrationDir)).filter(n=>/^00[1-4]_.*\.sql$/.test(n)))await copyFile(new URL(name,migrationDir),join(initial,name));
   assert.equal(await migrate(client,pathToFileURL(initial+'/')),4);
  }finally{await rm(initial,{recursive:true,force:true});}
  const initialLedger=(await client.query('SELECT name,checksum,applied_at FROM public.hazmat_schema_migrations ORDER BY name')).rows;
  const {rows:[preserved]}=await client.query("INSERT INTO accounts(email,password_hash) VALUES('pre-upgrade@example.invalid','preserved-hash') RETURNING id");
  await client.query('CREATE ROLE hazmat_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT');
  // A grant failure after pending SQL must roll back BOTH the schema and ledger.
  await assert.rejects(migrate(client,undefined,{reconcileGrants:true,requirePaymentRole:true}),/Missing payment role/);
  assert.deepEqual((await client.query('SELECT name,checksum,applied_at FROM public.hazmat_schema_migrations ORDER BY name')).rows,initialLedger);
  assert.equal((await client.query("SELECT to_regprocedure('public.claim_auth_attempt(text,bytea)') AS fn")).rows[0].fn,null);
  assert.equal((await client.query('SELECT password_hash FROM accounts WHERE id=$1',[preserved.id])).rows[0].password_hash,'preserved-hash');
  // Upgrade from the actual 019 schema to exercise legacy account revocation,
  // not just a fresh empty database.
  const prior=await mkdtemp(join(tmpdir(),'hazmat-pre-020-'));
  try{
   const migrationDir=new URL('../db/migrations/',import.meta.url);
   for(const name of (await readdir(migrationDir)).filter(n=>/^0(0[1-9]|1[0-9])_.*\.sql$/.test(n)))await copyFile(new URL(name,migrationDir),join(prior,name));
   assert.equal(await migrate(client,pathToFileURL(prior+'/')),15);
  }finally{await rm(prior,{recursive:true,force:true});}
  const {rows:[legacy]}=await client.query("INSERT INTO accounts(email,password_hash,verified_at) VALUES('legacy-owner@example.invalid','legacy',now()) RETURNING id");
  const {rows:[legacyTenant]}=await client.query("INSERT INTO employers(name) VALUES('Legacy fixture') RETURNING id");
  await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES($1,$2)',[legacyTenant.id,legacy.id]);
  const oldToken=randomBytes(32),oldReset=randomBytes(32);
  await client.query("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[oldToken,legacy.id]);
  await client.query("SELECT public.issue_account_action($1,'reset_password',$2)",[legacy.id,oldReset]);
  const {rows:[otherAccount]}=await client.query("INSERT INTO accounts(email,password_hash,verified_at) VALUES('non-employer@example.invalid','fixture',now()) RETURNING id");
  // Stage the actual pre-separation schema to prove existing student IDs and credentials survive 026.
  const preSeparation=await mkdtemp(join(tmpdir(),'hazmat-pre-026-'));
  try{
   const migrationDir=new URL('../db/migrations/',import.meta.url);
   for(const name of (await readdir(migrationDir)).filter(n=>/^\d{3}_[a-z_]+\.sql$/.test(n)&&Number(n.slice(0,3))<26))await copyFile(new URL(name,migrationDir),join(preSeparation,name));
   assert.equal(await migrate(client,pathToFileURL(preSeparation+'/')),6);
  }finally{await rm(preSeparation,{recursive:true,force:true});}
  const legacyStudentPassword='Existing student fixture password!';
  const legacyStudentHash=await hashPassword(legacyStudentPassword);
  assert.equal((await client.query("SELECT public.register_student($1,$2,'Existing','Learner') AS ok",['existing-student@example.invalid',legacyStudentHash])).rows[0].ok,true);
  const {rows:[legacyStudent]}=await client.query("UPDATE accounts SET verified_at=now() WHERE email='existing-student@example.invalid' RETURNING id");
  const legacyStudentSession=randomBytes(32);
  assert.equal((await client.query('SELECT public.issue_student_session($1,$2,$3) AS ok',[legacyStudent.id,legacyStudentHash,legacyStudentSession])).rows[0].ok,true);
  // Account-only deployments may omit the payment role; grants still apply.
  assert.equal(await migrate(client,undefined,{reconcileGrants:true}),8);
  assert.equal((await client.query('SELECT password_hash FROM accounts WHERE id=$1',[preserved.id])).rows[0].password_hash,'preserved-hash');
  const {rows:[authGrants]}=await client.query("SELECT has_function_privilege('hazmat_runtime','public.claim_auth_attempt(text,bytea)','EXECUTE') AS auth,has_function_privilege('hazmat_runtime','public.lease_account_email()','EXECUTE') AS email");
  assert.deepEqual(authGrants,{auth:true,email:true});
  await client.query('CREATE ROLE hazmat_payments NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT');
  // No pending migrations: reconciliation still repairs any missing grants.
  await client.query('REVOKE EXECUTE ON FUNCTION public.claim_auth_attempt(text,bytea) FROM hazmat_runtime');
  assert.equal(await migrate(client,undefined,{reconcileGrants:true,requirePaymentRole:true}),0);
  assert.equal((await client.query("SELECT has_function_privilege('hazmat_runtime','public.claim_auth_attempt(text,bytea)','EXECUTE') AS allowed")).rows[0].allowed,true);
  assert.equal((await client.query("SELECT has_function_privilege('hazmat_payments','public.lookup_checkout_attempt(uuid)','EXECUTE') AS allowed")).rows[0].allowed,true);
  // Same browser retains its verified registration credential; an unrelated
  // browser authenticates by email but cannot activate an unknown password.
  const initialHash=await hashPassword('fixture registration password');
  const unusedHash=await hashPassword('unavailable random fixture password');
  for(const sameBrowser of [true,false]){
   const email=(sameBrowser?'same':'cross')+'-browser@example.invalid';
   const {rows:[account]}=await client.query('INSERT INTO accounts(email,password_hash) VALUES($1,$2) RETURNING id',[email,initialHash]);
   const {rows:[tenant]}=await client.query("INSERT INTO employers(name) VALUES('Verification fixture') RETURNING id");
   await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES($1,$2)',[tenant.id,account.id]);
   const link=randomBytes(32),session=randomBytes(32);
   assert.equal((await client.query("SELECT public.issue_account_action($1,'verify_email',$2) AS ok",[account.id,link])).rows[0].ok,true);
   await client.query('SET ROLE hazmat_runtime');
   try{
    const verify=()=>client.query('SELECT public.verify_employer_email_session($1,$2,$3,$4,NULL) AS result',[link,session,sameBrowser?account.id:null,unusedHash]);
    assert.equal((await verify()).rows[0].result,sameBrowser?'verified':'password_setup_required');
    assert.equal((await verify()).rows[0].result,null);
   }finally{await client.query('RESET ROLE');}
   const {rows:[saved]}=await client.query('SELECT password_hash,verified_at,employer_password_setup_required FROM accounts WHERE id=$1',[account.id]);
   assert.ok(saved.verified_at);
   assert.equal(saved.password_hash,sameBrowser?initialHash:unusedHash);
   assert.equal(saved.employer_password_setup_required,!sameBrowser);
   assert.equal((await client.query('SELECT account_id FROM sessions WHERE token_hash=$1',[session])).rows[0].account_id,account.id);
   if(!sameBrowser){
    const reset=randomBytes(32);
    assert.equal((await client.query("SELECT public.issue_account_action($1,'reset_password',$2) AS ok",[account.id,reset])).rows[0].ok,true);
    assert.equal((await client.query('SELECT public.redeem_employer_password_reset($1,$2) AS ok',[reset,initialHash])).rows[0].ok,true);
    assert.equal((await client.query('SELECT employer_password_setup_required FROM accounts WHERE id=$1',[account.id])).rows[0].employer_password_setup_required,false);
    assert.equal((await client.query('SELECT * FROM sessions WHERE token_hash=$1',[session])).rowCount,0);
   }
  }
  const studentProofEmail='verification-portal-boundary@example.invalid';
  await client.query("SELECT public.register_student($1,$2,'Boundary','Fixture')",[studentProofEmail,initialHash]);
  const {rows:[studentProofAccount]}=await client.query('SELECT id FROM accounts WHERE email=$1',[studentProofEmail]);
  const studentProof=randomBytes(32);
  await client.query("SELECT public.issue_account_action($1,'verify_email',$2)",[studentProofAccount.id,studentProof]);
  assert.equal((await client.query('SELECT public.verify_employer_email_session($1,$2,NULL,$3,NULL) AS result',[studentProof,randomBytes(32),unusedHash])).rows[0].result,null);
  assert.equal((await client.query('SELECT consumed_at FROM account_action_tokens WHERE token_hash=$1',[studentProof])).rows[0].consumed_at,null);
  assert.deepEqual((await client.query('SELECT id,account_role,password_hash FROM accounts WHERE id=$1',[legacyStudent.id])).rows[0],{id:legacyStudent.id,account_role:'student',password_hash:legacyStudentHash});
  assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,false)',[legacyStudentSession])).rows,[{authenticated:true,course_key:null}]);
  assert.equal(await migrate(client),0);
  assert.equal((await client.query('SELECT verified_at FROM accounts WHERE id=$1',[legacy.id])).rows[0].verified_at,null);
  assert.ok((await client.query('SELECT verified_at FROM accounts WHERE id=$1',[otherAccount.id])).rows[0].verified_at);
  assert.equal((await client.query('SELECT * FROM sessions WHERE account_id=$1',[legacy.id])).rowCount,0);
  assert.ok((await client.query('SELECT consumed_at FROM account_action_tokens WHERE token_hash=$1',[oldReset])).rows[0].consumed_at);
  assert.equal((await client.query('SELECT * FROM employer_owners WHERE account_id=$1',[legacy.id])).rowCount,1);
  const {rows}=await client.query('SELECT name,checksum FROM public.hazmat_schema_migrations ORDER BY name');
  assert.equal(rows.length,33);
  assert.ok(rows.some(r=>r.name.startsWith('033_password_first_registration')));
  // New accounts can establish separate sessions before mailbox confirmation.
  const openService=await accountService({connect:async()=>({query:(...args)=>client.query(...args),release(){}}),query:(...args)=>client.query(...args)});
  const openEmail='password-first@example.invalid',openPassword='Fixture password-first password!';
  const openOwner=await openService.registerEmployer({email:openEmail,password:openPassword,company:'Password-first fixture'});
  const openStudent=await openService.registerStudent({email:openEmail,password:openPassword,first:'First',last:'Student'});
  assert.notEqual(openOwner.accountId,openStudent.accountId);
  assert.equal((await openService.authenticate(openEmail,openPassword,'employer')).accountId,openOwner.accountId);
  assert.equal((await openService.authenticate(openEmail,openPassword,'student')).accountId,openStudent.accountId);
  assert.equal(await openService.registerStudent({email:openEmail,password:openPassword,first:'Duplicate',last:'Student'}),null);
  const openOwnerSession=randomBytes(32),openStudentSession=randomBytes(32),openLink=randomBytes(32);
  await client.query('SET ROLE hazmat_runtime');
  try{
   assert.equal((await client.query('SELECT public.issue_auth_session($1,$2,$3) AS ok',[openOwner.accountId,openOwner.credentialHash,openOwnerSession])).rows[0].ok,true);
   assert.equal((await client.query('SELECT public.issue_student_session($1,$2,$3) AS ok',[openStudent.accountId,openStudent.credentialHash,openStudentSession])).rows[0].ok,true);
   assert.equal((await client.query('SELECT public.issue_auth_session($1,$2,$3) AS ok',[openStudent.accountId,openStudent.credentialHash,randomBytes(32)])).rows[0].ok,false);
   assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,false)',[openStudentSession])).rows,[{authenticated:true,course_key:null}]);
   assert.equal((await client.query("SELECT public.issue_account_action($1,'verify_email',$2) AS ok",[openStudent.accountId,openLink])).rows[0].ok,true);
   assert.equal((await client.query("SELECT public.verify_signed_in_email($1,$2,'student') AS ok",[openLink,openOwnerSession])).rows[0].ok,false);
   assert.equal((await client.query("SELECT public.verify_legacy_student_email_session($1,$2,$3) AS ok",[openLink,randomBytes(32),unusedHash])).rows[0].ok,false);
   assert.equal((await client.query("SELECT public.verify_signed_in_email($1,$2,'student') AS ok",[openLink,openStudentSession])).rows[0].ok,true);
   assert.equal((await client.query("SELECT public.verify_signed_in_email($1,$2,'student') AS ok",[openLink,openStudentSession])).rows[0].ok,false);
  }finally{await client.query('RESET ROLE');}
  assert.equal((await client.query('SELECT verified_at FROM accounts WHERE id=$1',[openOwner.accountId])).rows[0].verified_at,null);
  assert.equal((await client.query('SELECT password_hash FROM accounts WHERE id=$1',[openStudent.accountId])).rows[0].password_hash,openStudent.credentialHash);
  assert.ok(rows.some(r=>r.name.startsWith('032_employer_email_signin')));
  assert.ok(rows.some(r=>r.name.startsWith('031_forklift_certification_records')));
  assert.ok(rows.some(r=>r.name.startsWith('030_forklift_practical_workflow')));
  assert.ok(rows.some(r=>r.name.startsWith('029_forklift_randomized_final')));
  assert.ok(rows.some(r=>r.name.startsWith('028_forklift_commercial_access')));
  assert.ok(rows.some(r=>r.name.startsWith('027_forklift_assessment_persistence')));
  assert.ok(rows.some(r=>r.name.startsWith('026_separate_portal_accounts')));
  assert.ok(rows.some(r=>r.name.startsWith('025_release_safeguards')));
  assert.ok(rows.some(r=>r.name.startsWith('024_stripe_checkout_delivery')));
  assert.ok(rows.some(r=>r.name.startsWith('023_student_learning_evidence')));
  assert.ok(rows.some(r=>r.name.startsWith('022_student_identity_access')));
  assert.ok(rows.some(r=>r.name.startsWith('021_employer_auth_protection')));
  assert.ok(rows.some(r=>r.name.startsWith('020_employer_email_ownership')));
  assert.ok(rows.some(r=>r.name.startsWith('016_forklift_training_evidence')));
  assert.ok(rows.some(r=>r.name.startsWith('017_course_completion_certificates')));
  assert.ok(rows.some(r=>r.name.startsWith('018_employer_company_profile')));
  assert.ok(rows.some(r=>r.name.startsWith('019_forklift_assessment_attempts')));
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
  const {rows:[a,b]}=await client.query("INSERT INTO employers(name) VALUES('Tenant A'),('Tenant B') RETURNING id");
  const tokens=[randomBytes(32).toString('hex'),randomBytes(32).toString('hex')];
  for(const [i,tenant] of [a,b].entries()){
   const {rows:[account]}=await client.query("INSERT INTO accounts(email,password_hash,verified_at) VALUES($1,'fixture',now()) RETURNING id",['fixture'+i+'@example.com']);
   await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES($1,$2)',[tenant.id,account.id]);
   await client.query("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(tokens[i]).digest(),account.id]);
  }
  // Phase 7C: verify a distinct student identity and paid invitation boundary.
  const studentHash='scrypt-v1'+String.fromCharCode(36)+'c'.repeat(32)+String.fromCharCode(36)+'d'.repeat(64);
  const studentReplacement='scrypt-v1'+String.fromCharCode(36)+'e'.repeat(32)+String.fromCharCode(36)+'f'.repeat(64);
  const sutEmail='student-boundary@example.invalid',otherEmail='other-student-boundary@example.invalid';
  const dbCall=async(sql,args)=>(await client.query(sql,args)).rows[0].ok;
  await client.query('SET ROLE hazmat_runtime');
  try{
   assert.equal(await dbCall('SELECT public.register_student($1,$2,$3,$4) AS ok',[sutEmail,studentHash,'Student','Fixture']),true);
   assert.equal(await dbCall('SELECT public.register_student($1,$2,$3,$4) AS ok',[otherEmail,studentHash,'Other','Fixture']),true);
   assert.equal(await dbCall('SELECT public.register_student($1,$2,$3,$4) AS ok',['fixture0@example.com',studentHash,'Separate','Fixture']),true);
   assert.equal(await dbCall('SELECT public.register_student($1,$2,$3,$4) AS ok',[sutEmail,studentHash,'Duplicate','Fixture']),false);
   await assert.rejects(client.query('SELECT * FROM student_sessions'),{code:'42501'});
   await assert.rejects(client.query('SELECT first_name FROM student_accounts'),{code:'42501'});
  }finally{await client.query('RESET ROLE');}
  const studentId=(await client.query('SELECT id FROM accounts WHERE email=$1',[sutEmail])).rows[0].id;
  const otherStudentId=(await client.query('SELECT id FROM accounts WHERE email=$1',[otherEmail])).rows[0].id;
  const studentSession=randomBytes(32),otherStudentSession=randomBytes(32),verifyLink=randomBytes(32),otherVerify=randomBytes(32);
  await client.query('SET ROLE hazmat_runtime');
  try{
   assert.equal(await dbCall('SELECT public.issue_student_session($1,$2,$3) AS ok',[studentId,studentHash,studentSession]),false);
   for(const [id,link,session] of [[studentId,verifyLink,studentSession],[otherStudentId,otherVerify,otherStudentSession]]){
    assert.equal(await dbCall("SELECT public.issue_account_action($1,'verify_email',$2) AS ok",[id,link]),true);
    assert.equal(await dbCall("SELECT public.redeem_account_action($1,'verify_email',NULL) AS ok",[link]),false);
    assert.equal(await dbCall("SELECT public.redeem_role_account_action($1,'verify_email',$2,'employer') AS ok",[link,studentReplacement]),false);
    assert.equal(await dbCall("SELECT public.redeem_role_account_action($1,'verify_email',$2,'student') AS ok",[link,studentReplacement]),true);
    assert.equal(await dbCall("SELECT public.redeem_role_account_action($1,'verify_email',$2,'student') AS ok",[link,studentReplacement]),false);
    assert.equal(await dbCall('SELECT public.issue_student_session($1,$2,$3) AS ok',[id,studentHash,session]),false);
    assert.equal(await dbCall('SELECT public.issue_student_session($1,$2,$3) AS ok',[id,studentReplacement,session]),true);
   }
   const owner=(await client.query("SELECT id FROM accounts WHERE email='fixture0@example.com' AND account_role='employer'")).rows[0].id;
   assert.equal(await dbCall('SELECT public.issue_student_session($1,$2,$3) AS ok',[owner,'fixture',randomBytes(32)]),false);
   assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,false)',[createHash('sha256').update(tokens[0]).digest()])).rows,[{authenticated:false,course_key:null}]);
   assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,false)',[studentSession])).rows,[{authenticated:true,course_key:null}]);
  }finally{await client.query('RESET ROLE');}
  // Same normalized email, separate IDs, passwords, sessions, and verification/reset actions.
  const dualEmail='two-portals@example.invalid';
  const dualOwnerPassword='Employer-only fixture password!';
  const dualStudentPassword='Student-only fixture password!';
  const dualResetPassword='Student reset fixture password!';
  const dualOwnerHash=await hashPassword(dualOwnerPassword),dualStudentHash=await hashPassword(dualStudentPassword);
  const {rows:[dualOwner]}=await client.query("INSERT INTO accounts(email,password_hash,verified_at) VALUES($1,$2,now()) RETURNING id",[dualEmail,dualOwnerHash]);
  const {rows:[dualTenant]}=await client.query("INSERT INTO employers(name) VALUES('Dual account boundary') RETURNING id");
  await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES($1,$2)',[dualTenant.id,dualOwner.id]);
  await client.query('SET ROLE hazmat_runtime');
  try{
   const identity=await accountService({query:(...args)=>client.query(...args)});
   assert.equal(await identity.authenticate(dualEmail,dualOwnerPassword,'student'),null);
   assert.equal(await dbCall('SELECT public.register_student($1,$2,$3,$4) AS ok',[dualEmail,dualStudentHash,'Separate','Student']),true);
   assert.equal(await dbCall('SELECT public.register_student($1,$2,$3,$4) AS ok',[dualEmail,dualStudentHash,'Duplicate','Student']),false);
   const {rows:[dualStudent]}=await client.query("SELECT id FROM accounts WHERE email=$1 AND account_role='student'",[dualEmail]);
   assert.notEqual(dualStudent.id,dualOwner.id);
   const activation=await identity.issueAction(dualEmail,'verify_email','student');
   assert.equal(await identity.redeemRoleAction(activation.token,dualStudentPassword,'verify_email','employer'),false);
   assert.equal(await identity.redeemRoleAction(activation.token,dualStudentPassword,'verify_email','student'),true);
   assert.equal((await identity.authenticate(dualEmail.toUpperCase(),dualOwnerPassword,'employer')).accountId,dualOwner.id);
   assert.equal((await identity.authenticate(dualEmail,dualStudentPassword,'student')).accountId,dualStudent.id);
   assert.equal(await identity.authenticate(dualEmail,dualOwnerPassword,'student'),null);
   assert.equal(await identity.authenticate(dualEmail,dualStudentPassword,'employer'),null);
   const ownerSession=await sessionService({query:(...args)=>client.query(...args)}).issue(dualOwner.id,dualOwnerHash);
   const verifiedStudent=await identity.authenticate(dualEmail,dualStudentPassword,'student');
   const learnerSession=randomBytes(32);
   assert.equal(await dbCall('SELECT public.issue_auth_session($1,$2,$3) AS ok',[dualStudent.id,verifiedStudent.credentialHash,randomBytes(32)]),false);
   assert.equal(await dbCall('SELECT public.issue_student_session($1,$2,$3) AS ok',[dualStudent.id,verifiedStudent.credentialHash,learnerSession]),true);
   const recovery=await identity.issueAction(dualEmail,'reset_password','student');
   assert.equal(await identity.redeemRoleAction(recovery.token,dualResetPassword,'reset_password','employer'),false);
   assert.equal(await identity.redeemRoleAction(recovery.token,dualResetPassword,'reset_password','student'),true);
   assert.equal(await identity.authenticate(dualEmail,dualStudentPassword,'student'),null);
   assert.equal((await identity.authenticate(dualEmail,dualResetPassword,'student')).accountId,dualStudent.id);
   assert.equal((await identity.authenticate(dualEmail,dualOwnerPassword,'employer')).accountId,dualOwner.id);
   assert.ok(await sessionService({query:(...args)=>client.query(...args)}).validate(ownerSession));
   assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,false)',[learnerSession])).rows,[{authenticated:false,course_key:null}]);
   const samePasswordRecovery=await identity.issueAction(dualEmail,'reset_password','student');
   assert.equal(await identity.redeemRoleAction(samePasswordRecovery.token,dualOwnerPassword,'reset_password','student'),true);
   assert.equal((await identity.authenticate(dualEmail,dualOwnerPassword,'student')).accountId,dualStudent.id);
   assert.equal((await identity.authenticate(dualEmail,dualOwnerPassword,'employer')).accountId,dualOwner.id);
  }finally{await client.query('RESET ROLE');}
  const makeStudentInvite=async(tenant,email,course,{expired=false,paid=true,confirmed=true}={})=>{
   const {rows:[req]}=await client.query("INSERT INTO enrollment_requests(employer_id,request_key,learner_first,learner_last,learner_email,course_key) VALUES($1,$2,'Student','Boundary',$3,$4) RETURNING id",[tenant,randomUUID(),email,course]);
   const intent='pi_'+randomUUID();
   const {rows:[order]}=await client.query("INSERT INTO payment_orders(employer_id,request_id,amount_minor,currency,status,paid_at,stripe_payment_intent_id) VALUES($1,$2,25000,'usd',$3,CASE WHEN $3='paid' THEN now() ELSE NULL END,$4) RETURNING id",[tenant,req.id,paid?'paid':'pending',intent]);
   if(confirmed)await client.query("INSERT INTO payment_events(employer_id,event_id,order_id,event_type) VALUES($1,$2,$3,'checkout.session.completed')",[tenant,'evt_'+randomUUID(),order.id]);
   const {rows:[grant]}=await client.query('INSERT INTO course_entitlements(employer_id,request_id,payment_reference) VALUES($1,$2,$3) RETURNING id',[tenant,req.id,intent]);
   const token=randomBytes(32);
   await client.query("INSERT INTO course_access_tokens(employer_id,entitlement_id,token_hash,expires_at) VALUES($1,$2,$3,now()+CASE WHEN $4::boolean THEN interval '-1 minute' ELSE interval '1 hour' END)",[tenant,grant.id,token,expired]);
   return {token,grant:grant.id,order:order.id};
  };
  const {rows:[studentTenant,otherStudentTenant]}=await client.query("INSERT INTO employers(name) VALUES('Student boundary A'),('Student boundary B') RETURNING id");
  const validInvite=await makeStudentInvite(studentTenant.id,sutEmail,'ground');
  const expiredInvite=await makeStudentInvite(studentTenant.id,sutEmail,'air',{expired:true});
  const unpaidInvite=await makeStudentInvite(studentTenant.id,sutEmail,'sea',{paid:false});
  const unconfirmedInvite=await makeStudentInvite(studentTenant.id,sutEmail,'forklift',{confirmed:false});
  const foreignInvite=await makeStudentInvite(otherStudentTenant.id,otherEmail,'ground');
  await client.query('SET ROLE hazmat_runtime');
  try{
   const claimStudent=(session,token)=>dbCall('SELECT public.claim_student_entitlement($1,$2) AS ok',[session,token]);
   for(const invite of [expiredInvite,unpaidInvite,unconfirmedInvite,foreignInvite])assert.equal(await claimStudent(studentSession,invite.token),false);
   assert.equal(await claimStudent(otherStudentSession,validInvite.token),false);
   assert.equal(await claimStudent(randomBytes(32),validInvite.token),false);
   await client.query('BEGIN');await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   assert.equal(await claimStudent(studentSession,validInvite.token),true); // independent of caller tenant
   await client.query('COMMIT');
   assert.equal(await claimStudent(studentSession,validInvite.token),false);
   assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,false)',[studentSession])).rows,[{authenticated:true,course_key:null},{authenticated:true,course_key:'ground'}]);
   assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,false)',[otherStudentSession])).rows,[{authenticated:true,course_key:null}]);
   await assert.rejects(client.query('UPDATE course_entitlements SET claimed_account_id=$1',[otherStudentId]),{code:'42501'});
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
  // Phase 7D: disposable release fixtures only. No sample release is migrated.
  const learningRevision='1234567890abcdef',wrongRevision='abcdef1234567890',releaseQuestions=Array.from({length:5},(_,i)=>({prompt:'Synthetic question '+i,choices:['correct','incorrect'],correct:0,explanation:'Synthetic explanation'}));
  const finalState=async(session=studentSession,grant=validInvite.grant,rev=learningRevision)=>(await client.query('SELECT public.student_final_state($1,$2,$3) AS result',[session,grant,rev])).rows[0].result;
  const visitStudent=(route,record=true,session=studentSession,grant=validInvite.grant,rev=learningRevision)=>dbCall('SELECT public.record_student_lesson($1,$2,$3,$4,$5) AS ok',[session,grant,rev,route,record]);
  const gradeStudent=async(request,answers,session=studentSession,grant=validInvite.grant,rev=learningRevision)=>(await client.query('SELECT public.submit_student_final($1,$2,$3,$4,$5::jsonb) AS result',[session,grant,rev,request,JSON.stringify(answers)])).rows[0].result;
  const studentOverview=async(session=studentSession)=>(await client.query('SELECT public.student_learning_overview($1,$2) AS result',[session,learningRevision])).rows[0].result;
  await client.query('SET ROLE hazmat_runtime');
  try{
   assert.deepEqual(await finalState(),{state:'unreleased'});
   assert.equal(await finalState(otherStudentSession),null);
   assert.equal(await visitStudent('ground',true,otherStudentSession),false);
   assert.equal(await visitStudent('ground',false),true);
   assert.equal((await studentOverview())[0].visited,0);
   assert.equal(await visitStudent('ground'),true);
   assert.equal(await visitStudent('ground'),true);
   assert.equal((await studentOverview())[0].visited,1);
   assert.equal((await studentOverview())[0].lastRoute,'ground');
   assert.deepEqual(await studentOverview(otherStudentSession),[]);
   assert.deepEqual(await gradeStudent(randomUUID(),{'0':0}),{error:'NOT_READY'});
   await assert.rejects(client.query('SELECT * FROM approved_learning_releases'),{code:'42501'});
   await assert.rejects(client.query('SELECT * FROM student_final_attempts'),{code:'42501'});
   await assert.rejects(client.query('INSERT INTO student_lesson_visits DEFAULT VALUES'),{code:'42501'});
   await assert.rejects(client.query('INSERT INTO platform_training_records DEFAULT VALUES'),{code:'42501'});
   await assert.rejects(client.query('INSERT INTO course_completion_certificates DEFAULT VALUES'),{code:'42501'});
  }finally{await client.query('RESET ROLE');}
  assert.equal((await client.query('SELECT * FROM platform_training_records WHERE entitlement_id=$1',[validInvite.grant])).rowCount,0);
  await client.query("INSERT INTO approved_learning_releases(course_key,curriculum_revision,assessment_revision,required_routes,questions,course_title,provider_name,provider_address,materials_reference,approval_reference) VALUES('ground',$1,$2,$3,$4::jsonb,'Synthetic course','Synthetic provider','Synthetic address','Synthetic materials','Disposable approval fixture')",[learningRevision,'a'.repeat(64),['ground','ground-2'],JSON.stringify(releaseQuestions)]);
  await assert.rejects(client.query("UPDATE approved_learning_releases SET course_title='tampered'"),{code:'23514'});
  await client.query('SET ROLE hazmat_runtime');
  const firstAttempt=randomUUID(),retryAttempt=randomUUID();
  try{
   assert.deepEqual(await finalState(),{state:'locked',visited:1,required:2});
   assert.equal(await visitStudent('ground-2',true,studentSession,validInvite.grant,wrongRevision),true);
   assert.deepEqual(await finalState(),{state:'locked',visited:1,required:2});
   assert.equal(await visitStudent('ground-2'),true);
   const ready=await finalState();
   assert.equal(ready.state,'ready');assert.equal(ready.questions.length,5);assert.equal(ready.review.length,0);
   assert.ok(ready.questions.every(q=>!Object.hasOwn(q,'correct')&&!Object.hasOwn(q,'explanation')));
   assert.deepEqual(await gradeStudent(randomUUID(),{'0':0}),{error:'INVALID_ANSWERS'});
   assert.deepEqual(await gradeStudent(randomUUID(),{'0':0,'1':0,'2':0,'3':1,'4':7}),{error:'INVALID_ANSWERS'});
   assert.deepEqual(await gradeStudent(randomUUID(),{'0':0,'1':0,'2':0,'3':1,'4':1},otherStudentSession),{error:'UNAVAILABLE'});
   const answers={'0':0,'1':0,'2':0,'3':1,'4':1},failed=await gradeStudent(firstAttempt,answers);
   assert.equal(failed.state,'retry');assert.equal(failed.correct,3);assert.equal(failed.total,5);assert.equal(failed.certificates.length,0);
   assert.deepEqual(failed.questions.map(q=>q.id),[3,4]);assert.equal(failed.review.length,5);
   assert.equal((await gradeStudent(firstAttempt,answers)).attempts,1);
   assert.deepEqual(await gradeStudent(firstAttempt,{'0':1}),{error:'REQUEST_CONFLICT'});
   assert.deepEqual(await gradeStudent(randomUUID(),{'0':0,'3':0,'4':1}),{error:'INVALID_ANSWERS'});
   const passed=await gradeStudent(retryAttempt,{'3':0,'4':1});
   assert.equal(passed.state,'passed');assert.equal(passed.correct,4);assert.equal(passed.total,5);assert.equal(passed.attempts,2);
   assert.equal(passed.questions.length,0);assert.equal(passed.certificates.length,1);
   assert.equal((await gradeStudent(retryAttempt,{'3':0,'4':1})).certificates[0].reference,passed.certificates[0].reference);
   assert.deepEqual(await gradeStudent(randomUUID(),{'4':0}),{error:'NOT_READY'});
   assert.equal((await studentOverview())[0].certificates[0].reference,passed.certificates[0].reference);
  }finally{await client.query('RESET ROLE');}
  const {rows:[gradedEvidence]}=await client.query('SELECT * FROM platform_training_records WHERE entitlement_id=$1',[validInvite.grant]);
  assert.equal(gradedEvidence.assessment_correct,4);assert.equal(gradedEvidence.assessment_total,5);assert.ok(gradedEvidence.completed_at);
  const {rows:[issuedCertificate]}=await client.query('SELECT reference,encode(evidence_hash,\'hex\') AS hash FROM course_completion_certificates WHERE entitlement_id=$1',[validInvite.grant]);
  const {rows:[gradedRequest]}=await client.query('SELECT request_id FROM course_entitlements WHERE id=$1',[validInvite.grant]);
  const originalEvidence=await readTrainingEvidence(client,studentTenant.id,{source:'platform',id:gradedRequest.request_id});
  assert.equal(issuedCertificate.hash,trainingEvidenceVersion(originalEvidence.record));
  assert.equal((await client.query('SELECT * FROM student_final_attempts WHERE entitlement_id=$1',[validInvite.grant])).rowCount,2);
  await assert.rejects(client.query('UPDATE student_final_attempts SET correct=5 WHERE entitlement_id=$1',[validInvite.grant]),{code:'23514'});
  await client.query("UPDATE payment_orders SET status='refunded' WHERE id=$1",[validInvite.order]);
  assert.equal(await visitStudent('ground'),false);
  assert.equal((await finalState()).state,'inactive');
  assert.equal((await studentOverview())[0].certificates[0].reference,issuedCertificate.reference);

  assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,false)',[studentSession])).rows,[{authenticated:true,course_key:null}]);
  // Forklift attempts: authenticated paid assignment, retry idempotency, privacy, and server scoring.
  const forkliftInvite=await makeStudentInvite(otherStudentTenant.id,sutEmail,'forklift');
  const forkliftRelease='f'.repeat(16),forkliftQuestions=JSON.parse(await readFile(new URL('../courses/forklift/final-exam-bank.json',import.meta.url),'utf8'));
  const insertForkliftRelease=questions=>client.query("INSERT INTO approved_learning_releases(course_key,curriculum_revision,assessment_revision,required_routes,questions,course_title,provider_name,provider_address,materials_reference,approval_reference) VALUES('forklift',$1,$2,$3,$4::jsonb,'Synthetic forklift theory','Synthetic provider','Synthetic address','Synthetic materials','Disposable approval fixture')",[forkliftRelease,'b'.repeat(64),['forklift-1'],JSON.stringify(questions)]);
  await assert.rejects(insertForkliftRelease(forkliftQuestions.slice(0,39)),{code:'23514'});
  await insertForkliftRelease(forkliftQuestions);
  await client.query('UPDATE payment_orders SET checkout_revision=$2 WHERE id=$1',[forkliftInvite.order,forkliftRelease]);
  const forkliftAccess=(session,grant,rev=forkliftRelease)=>dbCall('SELECT public.forklift_course_access($1,$2,$3) AS ok',[session,grant,rev]);
  const fkKey=[...'BACDABCDAB'];
  const fkSubmit=async(req,answers,session=studentSession,grant=forkliftInvite.grant,version='forklift-module-1-v1')=>(await client.query('SELECT public.submit_forklift_assessment($1,$2,$3,$4,$5::jsonb) AS result',[session,grant,req,version,JSON.stringify(answers)])).rows[0].result;
  const fkOpen=async(retry=false,session=studentSession,grant=forkliftInvite.grant)=>(await client.query('SELECT public.open_forklift_final($1,$2,$3,$4) AS result',[session,grant,forkliftRelease,retry])).rows[0].result;
  const fkFinal=async(exam,answers,session=studentSession)=>(await client.query('SELECT public.submit_forklift_final($1,$2,$3,$4,$5::jsonb) AS result',[session,forkliftInvite.grant,forkliftRelease,exam,JSON.stringify(answers)])).rows[0].result;
  const keyFor=exam=>exam.questions.map(q=>{const source=forkliftQuestions.find(x=>x.prompt===q.prompt);return q.choices.indexOf(source.choices[source.correct]);});
  const fkHistory=async(session=studentSession,grant=forkliftInvite.grant)=>(await client.query('SELECT public.forklift_assessment_history($1,$2) AS result',[session,grant])).rows[0].result;
  const rawPracticalTokens=new Map();
  const practicalOwner=async(tenant,email)=>{
   const {rows:[account]}=await client.query("INSERT INTO accounts(email,password_hash,verified_at) VALUES($1,'fixture',now()) RETURNING id",[email]);
   await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES($1,$2)',[tenant,account.id]);
   const raw=randomBytes(32).toString('hex'),token=createHash('sha256').update(raw).digest();
   rawPracticalTokens.set(token.toString('hex'),raw);
   await client.query("INSERT INTO sessions(token_hash,account_id,expires_at,last_seen_at) VALUES($1,$2,now()+interval '1 hour',now())",[token,account.id]);
   return token;
  };
  const practicalSession=await practicalOwner(otherStudentTenant.id,'forklift-practical-owner@example.invalid'),foreignPracticalSession=await practicalOwner(studentTenant.id,'forklift-foreign-owner@example.invalid');
  const {rows:[practicalContact]}=await client.query("INSERT INTO employee_contacts(employer_id,first_name,last_name,email) VALUES($1,'Student','Boundary',$2) RETURNING id",[otherStudentTenant.id,sutEmail]);
  const candidates=async(session=practicalSession)=>(await client.query("SELECT public.forklift_practical_candidates($1,'',0) AS result",[session])).rows[0].result;
  const practicalWrite=async(action,id,data,session=practicalSession)=>(await client.query('SELECT public.forklift_practical_write($1,$2,$3,$4::jsonb) AS result',[session,action,id,JSON.stringify(data)])).rows[0].result;
  await client.query('SET ROLE hazmat_runtime');
  try{
   assert.deepEqual(await candidates(),{records:[],hasMore:false});
   assert.equal(await dbCall('SELECT public.claim_student_entitlement($1,$2) AS ok',[studentSession,forkliftInvite.token]),true);
   assert.deepEqual(await fkHistory(),{active:true,attempts:[]});
   assert.equal(await forkliftAccess(studentSession,forkliftInvite.grant),true);
   assert.equal(await forkliftAccess(studentSession,forkliftInvite.grant,'e'.repeat(16)),false);
   assert.equal(await forkliftAccess(otherStudentSession,forkliftInvite.grant),false);
   assert.equal(await forkliftAccess(studentSession,validInvite.grant),false);
   assert.equal(await forkliftAccess(studentSession,unconfirmedInvite.grant),false);
   assert.equal(await fkHistory(otherStudentSession),null);
   assert.deepEqual(await fkSubmit(randomUUID(),fkKey,otherStudentSession),{error:'UNAVAILABLE'});
   assert.deepEqual(await fkSubmit(randomUUID(),fkKey,studentSession,validInvite.grant),{error:'UNAVAILABLE'});
   assert.deepEqual(await fkSubmit(randomUUID(),fkKey,studentSession,unconfirmedInvite.grant),{error:'UNAVAILABLE'});
   assert.deepEqual(await fkSubmit(randomUUID(),[]),{error:'INVALID_ANSWERS'});
   assert.deepEqual(await fkSubmit(randomUUID(),Array(40).fill('A'),studentSession,forkliftInvite.grant,'forklift-final-v1'),{error:'INVALID_ANSWERS'});
   assert.deepEqual(await fkOpen(false,otherStudentSession),{error:'UNAVAILABLE'});
   const exam=await fkOpen();
   assert.equal(exam.state,'ready');assert.equal(exam.questions.length,40);
   assert.ok(exam.questions.every(q=>Object.keys(q).sort().join(',')==='choices,id,prompt'));
   assert.deepEqual(await fkOpen(),exam);assert.deepEqual(await fkOpen(true),exam);
   assert.deepEqual(await fkHistory(),{active:true,attempts:[]});
   const answers=keyFor(exam),criticalIndex=exam.questions.findIndex(q=>q.prompt===forkliftQuestions.find(q=>q.critical==='SC01').prompt);
   const failAnswers=[...answers];failAnswers[criticalIndex]=(failAnswers[criticalIndex]+1)%4;
   assert.deepEqual(await fkFinal(exam.examId,answers,otherStudentSession),{error:'UNAVAILABLE'});
   const fail=await fkFinal(exam.examId,failAnswers);assert.equal(fail.correct,39);assert.equal(fail.state,'retry');assert.deepEqual(fail.criticalMissed,['SC01']);
   assert.deepEqual(await fkFinal(exam.examId,failAnswers),fail);
   assert.deepEqual(await fkFinal(exam.examId,answers),{error:'REQUEST_CONFLICT'});
   const retry=await fkOpen(true);assert.notEqual(retry.examId,exam.examId);assert.notDeepEqual(retry.questions,exam.questions);
   const pass=await fkFinal(retry.examId,keyFor(retry));assert.equal(pass.correct,40);assert.equal(pass.state,'passed');
   assert.deepEqual(await fkOpen(true),pass);
   const mod=await fkSubmit(randomUUID(),[...'BACDABCDAB'],studentSession,forkliftInvite.grant,'forklift-module-1-v1');
   assert.equal(mod.total,10);assert.equal(mod.passed,true);
   assert.equal((await fkHistory()).attempts.length,3);
   const eligible=await candidates();assert.equal(eligible.records.length,1);assert.equal(eligible.records[0].contactId,practicalContact.id);assert.equal(eligible.records[0].attemptId,retry.examId);
   assert.deepEqual(await candidates(foreignPracticalSession),{records:[],hasMore:false});
   assert.deepEqual(await candidates(studentSession),{error:'UNAUTHENTICATED'});
   const scopeId=randomUUID(),scopeData={contactId:practicalContact.id,attemptId:retry.examId,equipmentScope:'Sit-down truck, standard forks',workplaceScope:'Warehouse A'};
   assert.deepEqual(await practicalWrite('scope',scopeId,scopeData,foreignPracticalSession),{error:'FORKLIFT_SCOPE_NOT_FOUND'});
   assert.deepEqual(await practicalWrite('scope',randomUUID(),{...scopeData,attemptId:exam.examId}),{error:'FORKLIFT_SCOPE_NOT_FOUND'});
   assert.deepEqual(await practicalWrite('scope',scopeId,scopeData),{scopeId});
   assert.deepEqual(await practicalWrite('scope',scopeId,scopeData),{scopeId});
   assert.deepEqual(await practicalWrite('scope',randomUUID(),scopeData),{scopeId});
   assert.deepEqual(await practicalWrite('scope',scopeId,{...scopeData,workplaceScope:'Other'}),{error:'REQUEST_CONFLICT'});
   const date=new Date().toISOString().slice(0,10),common={scopeId,date,person:'Qualified fixture',qualifications:'Training and experience with actual truck',attested:true,notes:''};
   const training={...common,demonstrations:'Trainer demonstrated inspection and maneuvers.',exercises:'Trainee performed supervised maneuvers.'};
   const practicalId=randomUUID(),evaluationId=randomUUID();
   const tasks=Object.fromEntries(['inspection','controls','travel','loadHandling','pedestrians','parking','energy','siteHazards'].map(k=>[k,{status:'competent',reason:''}]));
   const evaluation={...common,practicalId,tasks};
   assert.deepEqual(await practicalWrite('evaluation',evaluationId,evaluation),{error:'REQUEST_CONFLICT'});
   assert.deepEqual(await practicalWrite('practical',practicalId,{...training,attested:false}),{error:'INVALID_REQUEST'});
   assert.deepEqual(await practicalWrite('practical',practicalId,training,foreignPracticalSession),{error:'FORKLIFT_SCOPE_NOT_FOUND'});
   assert.deepEqual(await practicalWrite('practical',practicalId,training),{eventId:practicalId,outcome:'complete',nextEvaluationOn:null});
   assert.deepEqual(await practicalWrite('practical',practicalId,training),{eventId:practicalId,outcome:'complete',nextEvaluationOn:null});
   assert.deepEqual(await practicalWrite('evaluation',evaluationId,{...evaluation,tasks:{...tasks,travel:{status:'not_applicable',reason:'skip'}}}),{error:'INVALID_REQUEST'});
   const incomplete=await practicalWrite('evaluation',evaluationId,{...evaluation,tasks:{...tasks,travel:{status:'not_observed',reason:'Reevaluate travel'}}});
   assert.equal(incomplete.outcome,'needs_reassessment');assert.equal(incomplete.nextEvaluationOn,null);
   const competent=await practicalWrite('evaluation',randomUUID(),evaluation);assert.equal(competent.outcome,'competent');assert.ok(competent.nextEvaluationOn);
   assert.deepEqual(await practicalWrite('evaluation',evaluationId,evaluation),{error:'REQUEST_CONFLICT'});
   const improvement=await practicalWrite('evaluation',randomUUID(),{...evaluation,tasks:{...tasks,travel:{status:'needs_improvement',reason:'Unsafe steering; corrective training required'}}});
   assert.equal(improvement.outcome,'needs_reassessment');
   assert.deepEqual(await practicalWrite('evaluation',randomUUID(),evaluation),{error:'FORKLIFT_RETRAINING_REQUIRED'});
   const correctionId=randomUUID();
   await practicalWrite('practical',correctionId,{...training,notes:'Corrective training for steering'});
   assert.equal((await practicalWrite('evaluation',randomUUID(),{...evaluation,practicalId:correctionId})).outcome,'competent');
   const certWrite=async(action,id,data,session=practicalSession)=>(await client.query('SELECT public.forklift_certification_write($1,$2,$3,$4::jsonb) AS result',[session,action,id,JSON.stringify({scopeId,...data})])).rows[0].result;
   const certStatus=async(session=practicalSession)=>(await client.query('SELECT public.forklift_certification_status($1,$2::uuid[]) AS result',[session,[scopeId]])).rows[0].result;
   const state=async()=>(await certStatus())[scopeId];
   const certInput=async()=>{const st=await state();return {practicalId:st.practicalId,evaluationId:st.evaluationId,person:'Employer representative',attested:true};};
   assert.equal((await state()).status,'certification_pending');
   assert.deepEqual(await certStatus(foreignPracticalSession),{});
   assert.deepEqual(await certStatus(studentSession),{error:'UNAUTHENTICATED'});
   assert.deepEqual(await certWrite('certify',randomUUID(),await certInput(),foreignPracticalSession),{error:'FORKLIFT_SCOPE_NOT_FOUND'});
   assert.deepEqual(await certWrite('authorize',randomUUID(),{certificationId:randomUUID(),attested:true}),{error:'REQUEST_CONFLICT'});
   assert.deepEqual(await certWrite('certify',randomUUID(),{...await certInput(),operatorName:'Forged name'}),{error:'INVALID_REQUEST'});
   const certId=randomUUID(),input=await certInput();
   assert.deepEqual(await certWrite('certify',certId,input),{eventId:certId});
   assert.deepEqual(await certWrite('certify',certId,input),{eventId:certId});
   assert.equal((await state()).status,'authorization_pending');
   assert.deepEqual(await certWrite('certify',randomUUID(),input),{error:'REQUEST_CONFLICT'});
   const httpLearnerToken=randomBytes(32).toString('hex');
   assert.equal(await dbCall('SELECT public.issue_student_session($1,$2,$3) AS ok',[studentId,studentReplacement,createHash('sha256').update(httpLearnerToken).digest()]),true);
   const authId=await checkForkliftHttp({connectionString,ownerToken:rawPracticalTokens.get(practicalSession.toString('hex')),foreignToken:rawPracticalTokens.get(foreignPracticalSession.toString('hex')),learnerToken:httpLearnerToken,scopeId,certId,assignment:forkliftInvite.grant,revision:forkliftRelease,dualEmail,dualOwnerPassword,wrongPassword:dualResetPassword});
   assert.deepEqual(await certWrite('authorize',authId,{certificationId:certId,attested:true}),{eventId:authId});
   assert.equal((await state()).status,'authorized');
   await assert.rejects(client.query('SELECT public.forklift_certification_state($1,$2,current_date)',[otherStudentTenant.id,scopeId]),{code:'42501'});
   await client.query('RESET ROLE');
   try{
    const snapshot=(await client.query('SELECT evidence FROM forklift_training_events WHERE id=$1',[certId])).rows[0].evidence.record;
    assert.equal(snapshot.operatorName,'Student Boundary');assert.equal(snapshot.trainingDate,date);assert.equal(snapshot.evaluationDate,date);
    assert.equal(snapshot.trainerName,'Qualified fixture');assert.equal(snapshot.evaluatorName,'Qualified fixture');
    assert.equal(snapshot.certifiedBy,'Employer representative');
    const expired=(await client.query('SELECT public.forklift_certification_state($1,$2,$3::date) AS state',[otherStudentTenant.id,scopeId,snapshot.nextEvaluationOn])).rows[0].state;
    assert.equal(expired.status,'evaluation_due');assert.equal(expired.authorized,false);
   }finally{await client.query('SET ROLE hazmat_runtime');}
   const triggerId=randomUUID();
   assert.deepEqual(await certWrite('refresher',triggerId,{trigger:'accident_near_miss',reason:'Near miss fixture'}),{eventId:triggerId});
   assert.equal((await state()).status,'refresher_required');
   assert.deepEqual(await certWrite('resolve',randomUUID(),{targetId:triggerId,reason:'No corrective proof'}),{error:'REQUEST_CONFLICT'});
   assert.deepEqual(await certWrite('authorize',randomUUID(),{certificationId:certId,attested:true}),{error:'REQUEST_CONFLICT'});
   const refresherPractical=randomUUID();
   assert.equal((await practicalWrite('practical',refresherPractical,{...training,notes:'Refresher training'})).outcome,'complete');
   assert.equal((await practicalWrite('evaluation',randomUUID(),{...evaluation,practicalId:refresherPractical})).outcome,'competent');
   assert.equal((await state()).canResolveRefresher,true);
   assert.ok((await certWrite('resolve',randomUUID(),{targetId:triggerId,reason:'Corrective practice and competent evaluation recorded'})).eventId);
   assert.equal((await state()).status,'certification_pending');
   const newCert=randomUUID(),newAuth=randomUUID();
   assert.ok((await certWrite('certify',newCert,await certInput())).eventId);
   assert.ok((await certWrite('authorize',newAuth,{certificationId:newCert,attested:true})).eventId);
   assert.ok((await certWrite('suspend',randomUUID(),{targetId:newAuth,reason:'Employer hold'})).eventId);
   assert.equal((await state()).authorized,false);
   assert.ok((await certWrite('authorize',randomUUID(),{certificationId:newCert,attested:true})).eventId);
   assert.ok((await certWrite('withdraw',randomUUID(),{targetId:newCert,reason:'Incorrect evidence record'})).eventId);
   assert.equal((await state()).status,'refresher_required');assert.equal((await state()).authorized,false);
   await assert.rejects(client.query("UPDATE forklift_training_events SET kind='certification_recorded'"),{code:'42501'});
   await assert.rejects(client.query("INSERT INTO forklift_training_events(employer_id,id,scope_id,kind,occurred_on,evidence,recorded_by) VALUES(gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'certification_recorded',current_date,'{}',gen_random_uuid())"),{code:'42501'});
   await assert.rejects(client.query('SELECT * FROM forklift_assessment_attempts'),{code:'42501'});
   await assert.rejects(client.query('UPDATE forklift_assessment_attempts SET passed=true'),{code:'42501'});
  }finally{await client.query('RESET ROLE');}
  await client.query('UPDATE course_entitlements SET revoked_at=now() WHERE id=$1',[forkliftInvite.grant]);
  assert.equal((await fkHistory()).active,false);
  assert.equal(await forkliftAccess(studentSession,forkliftInvite.grant),false);
  assert.deepEqual(await fkSubmit(randomUUID(),fkKey),{error:'UNAVAILABLE'});
  assert.equal((await fkHistory()).attempts.length,3);

  await client.query("UPDATE student_sessions SET last_seen_at=now()-interval '16 minutes' WHERE token_hash=$1",[otherStudentSession]);
  assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,true)',[otherStudentSession])).rows,[{authenticated:false,course_key:null}]);
  const studentReset=randomBytes(32);
  assert.equal(await dbCall("SELECT public.issue_account_action($1,'reset_password',$2) AS ok",[studentId,studentReset]),true);
  assert.equal(await dbCall("SELECT public.redeem_employer_password_reset($1,$2) AS ok",[studentReset,studentHash]),false);
  assert.equal(await dbCall("SELECT public.redeem_role_account_action($1,'reset_password',$2,'student') AS ok",[studentReset,studentHash]),true);
  assert.deepEqual((await client.query('SELECT * FROM public.student_course_access($1,false)',[studentSession])).rows,[{authenticated:false,course_key:null}]);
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
   // Independent runtime connections must enforce one shared fixed-window budget.
   const limitKey=randomBytes(32),secondConnection=new Client({connectionString});
   await secondConnection.connect();
   try{
    await secondConnection.query('SET ROLE hazmat_runtime');
    const results=await Promise.all(Array.from({length:8},(_,i)=>(i%2?secondConnection:client).query("SELECT public.claim_auth_attempt('email',$1) AS retry",[limitKey])));
    assert.equal(results.filter(r=>r.rows[0].retry===0).length,5);
    assert.equal(results.filter(r=>r.rows[0].retry>0).length,3);
    assert.equal((await client.query("SELECT public.claim_auth_attempt('email',$1) AS retry",[randomBytes(32)])).rows[0].retry,0);
    assert.equal((await client.query("SELECT public.claim_auth_attempt('login',$1) AS retry",[limitKey])).rows[0].retry,0);
    const workspaceKey=randomBytes(32);
    const writes=await Promise.all(Array.from({length:121},(_,i)=>(i%2?secondConnection:client).query("SELECT public.claim_auth_attempt('workspace',$1) AS retry",[workspaceKey])));
    assert.equal(writes.filter(r=>r.rows[0].retry===0).length,120);
    assert.equal(writes.filter(r=>r.rows[0].retry>0).length,1);
    assert.equal((await client.query("SELECT public.claim_auth_attempt('workspace',$1) AS retry",[randomBytes(32)])).rows[0].retry,0);
   }finally{await secondConnection.end();}
   await assert.rejects(client.query('SELECT * FROM auth_attempt_windows'),{code:'42501'});
   await assert.rejects(client.query('DELETE FROM auth_attempt_windows'),{code:'42501'});
   assert.equal((await client.query("SELECT public.claim_auth_attempt('invalid',$1) AS retry",[limitKey])).rows[0].retry,-1);
   const accountApi=await accountService({query:(...args)=>client.query(...args)});
   await assert.rejects(client.query("INSERT INTO accounts(email,password_hash,verified_at) VALUES('bypass-denied@example.invalid','fixture',now())"),{code:'42501'});
   const legacyLink=await accountApi.issueAction('legacy-owner@example.invalid','verify_email');
   assert.ok(legacyLink);
   assert.equal(await accountApi.verifyEmail(legacyLink.token),false);
   assert.equal(await accountApi.authenticate('legacy-owner@example.invalid','legacy'),null);
   const legacyPassword='a replacement test password';
   assert.equal(await accountApi.verifyEmail(legacyLink.token,legacyPassword),true);
   assert.equal(await accountApi.verifyEmail(legacyLink.token,legacyPassword),false);
   const checked=await accountApi.authenticate('legacy-owner@example.invalid',legacyPassword);
   assert.equal(checked.accountId,legacy.id);
   const legacySessions=sessionService({query:(...args)=>client.query(...args)});
   const existingSession=await legacySessions.issue(legacy.id,checked.credentialHash);
   assert.ok(await legacySessions.validate(existingSession));
   const legacyRecovery=await accountApi.issueAction('legacy-owner@example.invalid','reset_password');
   assert.ok(legacyRecovery);
   const freshPassword='a fresh reset test password';
   assert.equal(await accountApi.resetPassword(legacyRecovery.token,freshPassword,{employerOnly:true}),true);
   assert.equal(await accountApi.resetPassword(legacyRecovery.token,freshPassword,{employerOnly:true}),false);
   assert.equal(await legacySessions.validate(existingSession),null);
   await assert.rejects(legacySessions.issue(legacy.id,checked.credentialHash),{code:'INVALID_CREDENTIALS'});
   assert.equal(await accountApi.authenticate('legacy-owner@example.invalid',legacyPassword),null);
   assert.equal((await accountApi.authenticate('legacy-owner@example.invalid',freshPassword)).accountId,legacy.id);
   await assert.rejects(client.query("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[randomBytes(32),legacy.id]),{code:'42501'});
   const {rows:[newAccount]}=await client.query("INSERT INTO accounts(email,password_hash) VALUES('action-service@example.com','fixture') RETURNING id");
   assert.equal(await accountApi.issueAction('missing@example.com','verify_email'),null);
   const verification=await accountApi.issueAction('action-service@example.com','verify_email');
   assert.equal(verification.email,'action-service@example.com');
   assert.equal(await accountApi.verifyEmail(verification.token),true);
   assert.equal(await accountApi.verifyEmail(verification.token),false);
   const recovery=await accountApi.issueAction('action-service@example.com','reset_password');
   assert.equal(await accountApi.resetPassword(recovery.token,'short'),false);
   assert.equal(await accountApi.resetPassword(recovery.token,'a sufficiently long test password',{employerOnly:true}),false);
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
   const reviewItems=[{first:'Test',last:'Learner',email:'',department:''},{first:'Test',last:'Learner',email:'',department:'New Dept'},{first:'Test',last:'Learner',email:'other@example.com',department:'New Dept'},{first:'New',last:'Person',email:'new@example.com',department:''},{first:'NEW',last:'PERSON',email:'new@example.com',department:''}];
   const preview=await service.previewImport(tokens[0],reviewItems);
   assert.deepEqual(preview.rows,[{kind:'duplicate',newDepartment:false},{kind:'possible_update',newDepartment:false},{kind:'same_name',newDepartment:true},{kind:'new',newDepartment:false},{kind:'batch_duplicate',newDepartment:false}]);
   assert.deepEqual((await service.previewImport(tokens[1],[reviewItems[0]])).rows,[{kind:'new',newDepartment:false}]);
   await assert.rejects(service.previewImport('a'.repeat(64),[reviewItems[0]]),{code:'UNAUTHENTICATED'});
   await assert.rejects(service.previewImport(tokens[0],[{...reviewItems[0],location:'Forbidden'}]),{code:'INVALID_IMPORT'});
   assert.equal((await service.list(tokens[0])).total,1);
   assert.equal((await service.list(tokens[1])).total,0);

   // Phase 4D: a server-issued review binds the exact normalized additions,
   // tenant, actor, matching identities/versions and required approvals.
   assert.match(preview.reviewId,/^[a-f0-9-]{36}$/);
   const additions=[reviewItems[2],reviewItems[3]],approval={allowSameNames:true,allowNewDepartments:true};
   assert.equal((await service.previewImport(tokens[0],[reviewItems[0]])).reviewId,null);
   await assert.rejects(service.importContacts(tokens[0],additions,approval),{code:'INVALID_IMPORT'});
   await assert.rejects(service.importContacts(tokens[1],additions,approval,preview.reviewId),{code:'IMPORT_REVIEW_EXPIRED'});
   await assert.rejects(service.importContacts(tokens[0],additions,{...approval,allowSameNames:false},preview.reviewId),{code:'IMPORT_REVIEW_CONFLICT'});
   await assert.rejects(service.importContacts(tokens[0],[...additions].reverse(),approval,preview.reviewId),{code:'IMPORT_REVIEW_CONFLICT'});
   await assert.rejects(service.importContacts(tokens[0],additions.map(x=>({...x,department:'Changed'})),approval,preview.reviewId),{code:'IMPORT_REVIEW_CONFLICT'});
   await assert.rejects(service.importContacts(tokens[0],[{...additions[0],location:'Forbidden'}],approval,preview.reviewId),{code:'INVALID_IMPORT'});
   // The classification remains same-name, but a newly matching identity
   // invalidates the review. The unrelated proposed addition must not commit.
   const anchor=await service.create(tokens[0],{first:'Test',last:'Learner',email:'new-anchor@example.com'});
   await assert.rejects(service.importContacts(tokens[0],additions,approval,preview.reviewId),{code:'IMPORT_REVIEW_CONFLICT'});
   assert.equal((await service.list(tokens[0],{search:'New Person'})).total,0);
   await service.deleteSelected(tokens[0],[{id:anchor.id,version:String(anchor.version)}]);
   const freshImport=await service.previewImport(tokens[0],reviewItems);
   const expectedReceipt={reviewId:freshImport.reviewId,added:2,duplicates:3};
   // Two independent restricted-role connections race the same review. Only
   // one transaction inserts contacts/audit; the other observes its receipt.
   const concurrentClient=new Client({connectionString});
   await concurrentClient.connect();
   try{
    await concurrentClient.query('SET ROLE hazmat_runtime');
    const concurrentService=contactService({connect:async()=>({query:concurrentClient.query.bind(concurrentClient),release(){}})});
    assert.deepEqual(await Promise.all([service.importContacts(tokens[0],additions,approval,freshImport.reviewId),concurrentService.importContacts(tokens[0],additions,approval,freshImport.reviewId)]),[expectedReceipt,expectedReceipt]);
   }finally{await concurrentClient.end();}
   assert.equal((await service.list(tokens[0])).total,3);
   assert.ok((await service.departments(tokens[0])).departments.includes('New Dept'));
   assert.equal((await service.list(tokens[1])).total,0);
   const importedContacts=(await service.list(tokens[0])).contacts.filter(x=>['other@example.com','new@example.com'].includes(x.email));
   assert.equal(importedContacts.length,2);
   await assert.rejects(service.importContacts(tokens[0],additions,{...approval,allowNewDepartments:false},freshImport.reviewId),{code:'IMPORT_REVIEW_CONFLICT'});
   // Receipt metadata is isolated, immutable after success, and contains no
   // raw contact fields. A runtime cannot delete an unexpired receipt.
   assert.equal((await client.query('SELECT * FROM employee_import_reviews')).rowCount,0);
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   assert.equal((await client.query('SELECT * FROM employee_import_reviews WHERE review_id=$1',[freshImport.reviewId])).rowCount,0);
   assert.equal((await client.query('DELETE FROM employee_import_reviews WHERE review_id=$1',[freshImport.reviewId])).rowCount,0);
   await client.query('COMMIT');
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[a.id]);
   const {rows:[storedReceipt]}=await client.query('SELECT * FROM employee_import_reviews WHERE review_id=$1',[freshImport.reviewId]);
   assert.ok(storedReceipt.committed_at);
   assert.equal(storedReceipt.snapshot_digest,null);
   assert.equal(storedReceipt.payload_digest.length,32);
   assert.equal(storedReceipt.addition_count,2);
   assert.equal(storedReceipt.skipped_count,3);
   assert.ok(!JSON.stringify(storedReceipt).includes('example.com'));
   assert.equal((await client.query('DELETE FROM employee_import_reviews WHERE review_id=$1',[freshImport.reviewId])).rowCount,0);
   await client.query('COMMIT');
   await assert.rejects(client.query('UPDATE employee_import_reviews SET payload_digest=$1',[randomBytes(32)]),{code:'42501'});
   // Replaying after deletion returns the original receipt, not fresh inserts.
   await service.deleteSelected(tokens[0],importedContacts.map(x=>({id:x.id,version:String(x.version)})));
   assert.deepEqual(await service.importContacts(tokens[0],additions,approval,freshImport.reviewId),expectedReceipt);
   assert.equal((await service.list(tokens[0])).total,1);
   const expiredItems=[{first:'Expired',last:'Proposal'}],emptyApproval={allowSameNames:false,allowNewDepartments:false};
   const expired=await service.previewImport(tokens[0],expiredItems);
   await client.query('RESET ROLE');
   assert.equal((await client.query("SELECT count(*)::int AS count FROM employer_audit_events WHERE employer_id=$1 AND event_type='contacts.imported'",[a.id])).rows[0].count,1);
   await client.query("UPDATE employee_import_reviews SET created_at=now()-interval '16 minutes',expires_at=now()-interval '1 minute' WHERE employer_id=$1 AND review_id=$2",[a.id,expired.reviewId]);
   await client.query('SET ROLE hazmat_runtime');
   await assert.rejects(service.importContacts(tokens[0],expiredItems,emptyApproval,expired.reviewId),{code:'IMPORT_REVIEW_EXPIRED'});
   // A department that disappears between preview and save requires review.
   const deptAnchor=await service.create(tokens[0],{first:'Import',last:'Department Anchor',department:'Temporary Import Department'});
   const knownDept=[{first:'Import',last:'Department Candidate',department:'Temporary Import Department'}];
   const deptReview=await service.previewImport(tokens[0],knownDept);
   await service.deleteSelected(tokens[0],[{id:deptAnchor.id,version:String(deptAnchor.version)}]);
   await assert.rejects(service.importContacts(tokens[0],knownDept,emptyApproval,deptReview.reviewId),{code:'IMPORT_REVIEW_CONFLICT'});
   assert.equal((await service.list(tokens[0])).total,1);
   // Force one insert in a reviewed two-row batch to be suppressed by a
   // disposable fixture trigger. The entire write, not merely the failed row,
   // must roll back, and the same uncommitted review can be retried.
   const rollbackItems=[{first:'Import',last:'Atomic One'},{first:'Import',last:'Atomic Two'}];
   const rollbackReview=await service.previewImport(tokens[0],rollbackItems);
   await client.query('RESET ROLE');
   await client.query(`CREATE FUNCTION public.fixture_skip_import_row() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.first_name='Import' AND NEW.last_name='Atomic Two' THEN RETURN NULL; END IF; RETURN NEW; END; $$`);
   await client.query('CREATE TRIGGER fixture_skip_import_row BEFORE INSERT ON employee_contacts FOR EACH ROW EXECUTE FUNCTION public.fixture_skip_import_row()');
   await client.query('SET ROLE hazmat_runtime');
   try{
    await assert.rejects(service.importContacts(tokens[0],rollbackItems,emptyApproval,rollbackReview.reviewId),{code:'IMPORT_REVIEW_CONFLICT'});
    assert.equal((await service.list(tokens[0],{search:'Import Atomic'})).total,0);
   }finally{
    await client.query('RESET ROLE');
    await client.query('DROP TRIGGER fixture_skip_import_row ON employee_contacts');
    await client.query('DROP FUNCTION public.fixture_skip_import_row()');
    await client.query('SET ROLE hazmat_runtime');
   }
   assert.deepEqual(await service.importContacts(tokens[0],rollbackItems,emptyApproval,rollbackReview.reviewId),{reviewId:rollbackReview.reviewId,added:2,duplicates:0});
   const atomicContacts=(await service.list(tokens[0],{search:'Import Atomic'})).contacts;
   assert.equal(atomicContacts.length,2);
   await service.deleteSelected(tokens[0],atomicContacts.map(x=>({id:x.id,version:String(x.version)})));
   // Emergency contact deletion also invalidates outstanding proposals.
   await service.create(tokens[1],{first:'Temporary',last:'Contact'});
   const emergencyItems=[{first:'Never',last:'Restore'}],emergencyReview=await service.previewImport(tokens[1],emergencyItems);
   await client.query('RESET ROLE');
   await client.query('UPDATE sessions SET reauthenticated_at=now() WHERE token_hash=$1',[createHash('sha256').update(tokens[1]).digest()]);
   await client.query('SET ROLE hazmat_runtime');
   assert.deepEqual(await service.deleteAll(tokens[1],'DELETE',1),{deleted:1});
   await assert.rejects(service.importContacts(tokens[1],emergencyItems,emptyApproval,emergencyReview.reviewId),{code:'IMPORT_REVIEW_EXPIRED'});
   assert.equal((await service.list(tokens[1])).total,0);
   await client.query('RESET ROLE');
   await client.query('UPDATE sessions SET reauthenticated_at=NULL WHERE token_hash=$1',[createHash('sha256').update(tokens[1]).digest()]);
   await client.query('SET ROLE hazmat_runtime');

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
   await client.query('COMMIT');
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   await insertRequest(b.id,'OtherTenant','ground');
   await client.query('COMMIT');
   // A trusted, privileged fixture writer supplies evidence. Runtime can never
   // manufacture starts or graded completion records, even for its own tenant.
   await client.query('RESET ROLE');
   await client.query("INSERT INTO course_entitlements(employer_id,request_id,payment_reference) VALUES($1,$2,'fixture-grant')",[a.id,groundRequest]);
   await client.query("INSERT INTO course_entitlements(employer_id,request_id,payment_reference,revoked_at) VALUES($1,$2,'fixture-revoked',now())",[a.id,seaRequest]);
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
   // Phase 6A: a verified passing completion is retrievable; requests,
   // access without evidence, starts and another tenant's evidence are not.
   const recordList=await service.listTrainingRecords(tokens[0]);
   assert.equal(recordList.total,1);
   assert.equal(recordList.records[0].id,groundRequest);
   assert.equal(recordList.records[0].source,'platform');
   assert.deepEqual(await service.listTrainingRecords(tokens[1]),{total:0,records:[]});
   const platformRecord=await service.getTrainingRecord(tokens[0],{source:'platform',id:groundRequest});
   assert.equal(platformRecord.record.first,'Ground');
   assert.equal(platformRecord.record.details.correct,8);
   assert.equal(platformRecord.record.details.total,10);
   assert.equal(platformRecord.record.details.revision,'fixture-revision');
   assert.equal(platformRecord.record.details.evidence,'fixture-evidence');
   assert.ok(!JSON.stringify(platformRecord).includes('fixture-grant'));
   await assert.rejects(service.getTrainingRecord(tokens[0],{source:'platform',id:seaRequest}),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(service.getTrainingRecord(tokens[1],{source:'platform',id:groundRequest}),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(service.listTrainingRecords('a'.repeat(64)),{code:'UNAUTHENTICATED'});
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
   const preWithdrawalSea=await service.getTrainingRecord(tokens[0],{source:'external',id:seaExternal.id});
   const seaVerification={source:'external',recordId:seaExternal.id,reviewId:randomUUID(),evidenceVersion:preWithdrawalSea.evidenceVersion,confirmed:true,
    reviewerName:'Fixture reviewer',scope:'Shore-side responsibilities',provider:'Fixture provider',providerAddress:'Fixture address',
    materials:'Materials reference',assessment:'Assessment evidence',modeBasis:'Employer refresher policy evidence'};
   assert.deepEqual(await service.recordTrainingReview(tokens[0],seaVerification),{id:seaVerification.reviewId,withdrawn:false});
   await service.withdrawExternal(tokens[0],{id:seaExternal.id,confirm:true});
   assert.deepEqual(await service.withdrawExternal(tokens[0],{id:seaExternal.id,confirm:true}),{id:seaExternal.id,withdrawn:true});
   assert.equal((await service.listExternal(tokens[0],{state:'withdrawn'})).records[0].id,seaExternal.id);
   assert.equal((await service.overview(tokens[0])).external.total,2);
   const recordPage=await service.listTrainingRecords(tokens[0],{limit:1,offset:1});
   assert.equal(recordPage.total,3);
   assert.equal(recordPage.records.length,1);
   assert.deepEqual(await service.listTrainingRecords(tokens[0],{limit:1,offset:99}),{total:3,records:[]});
   assert.equal((await service.listTrainingRecords(tokens[0],{source:'external',status:'all'})).total,3);
   assert.equal((await service.listTrainingRecords(tokens[0],{status:'withdrawn'})).records[0].id,seaExternal.id);
   assert.equal((await service.listTrainingRecords(tokens[0],{search:'different@example.com',status:'all'})).records[0].id,seaExternal.id);
   assert.equal((await service.listTrainingRecords(tokens[0],{search:'ground@example.com',source:'platform'})).total,1);
   // Phase 6B: export the full matching evidence set in one read-only snapshot.
   const activeCsv=await service.exportTrainingRecords(tokens[0]);
   assert.equal(activeCsv.count,3);assert.ok(activeCsv.csv.includes('fixture-evidence'));
   assert.ok(activeCsv.csv.includes('"2024-02","Month"'));assert.ok(!activeCsv.csv.includes('Withdrawn — entered in error'));
   assert.ok(!activeCsv.csv.includes('ground@example.com'));assert.ok(!activeCsv.csv.includes('fixture-grant'));
   const allCsv=await service.exportTrainingRecords(tokens[0],{status:'all'});
   assert.equal(allCsv.count,4);assert.ok(allCsv.csv.includes('Withdrawn — entered in error'));
   const filteredCsv=await service.exportTrainingRecords(tokens[0],{course:'sea',source:'external',status:'withdrawn',search:'different@example.com'});
   assert.equal(filteredCsv.count,1);assert.ok(filteredCsv.csv.includes('correction history only'));assert.ok(!filteredCsv.csv.includes('different@example.com'));
   assert.equal((await service.exportTrainingRecords(tokens[1],{status:'all'})).count,0);
   assert.equal((await service.exportTrainingRecords(tokens[0],{course:'air',source:'platform'})).count,0);
   await assert.rejects(service.exportTrainingRecords('a'.repeat(64)),{code:'UNAUTHENTICATED'});
   const monthRecord=await service.getTrainingRecord(tokens[0],{source:'external',id:airExternal.id});
   assert.equal(monthRecord.record.completedOn,'2024-02');
   assert.equal(monthRecord.record.email,null);
   assert.equal(monthRecord.record.details.provider,'Fixture trainer');
   assert.equal(monthRecord.record.details.reviewOn,null);
   assert.equal(monthRecord.record.details.reviewBasis,null);
   const withdrawnRecord=await service.getTrainingRecord(tokens[0],{source:'external',id:seaExternal.id});
   assert.equal(withdrawnRecord.record.withdrawn,true);
   assert.ok(withdrawnRecord.record.details.withdrawnAt);
   const withdrawnSourceReview=await service.listTrainingReviews(tokens[0],{source:'external',recordId:seaExternal.id});
   assert.equal(withdrawnSourceReview.sourceWithdrawn,true);assert.equal(withdrawnSourceReview.current.id,seaVerification.reviewId);
   assert.equal(withdrawnSourceReview.history.length,1);
   await assert.rejects(service.getTrainingRecord(tokens[1],{source:'external',id:external.id}),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(service.getTrainingRecord(tokens[0],{source:'platform',id:external.id}),{code:'TRAINING_RECORD_NOT_FOUND'});
   // Phase 6D: certificates cannot originate from the employer role or an external record.
   assert.equal((await service.listCourseCertificates(tokens[0],{recordId:groundRequest})).total,0);
   await assert.rejects(service.listCourseCertificates(tokens[1],{recordId:groundRequest}),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(service.listCourseCertificates(tokens[0],{recordId:seaRequest}),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(service.listCourseCertificates(tokens[0],{recordId:airExternal.id}),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(service.listCourseCertificates(tokens[0],{recordId:groundRequest,offset:-1}),{code:'INVALID_CERTIFICATE'});
   await assert.rejects(client.query('DELETE FROM course_completion_certificates'),{code:'42501'});
   await assert.rejects(client.query('UPDATE course_completion_certificates SET withdrawn_at=now()'),{code:'42501'});
   await assert.rejects(client.query('INSERT INTO course_completion_certificates DEFAULT VALUES'),{code:'42501'});
   // A disposable administrator fixture, never an employer or production issuer.
   await client.query('RESET ROLE');
   const fixtureScope=async(tenant,work)=>{
    await client.query('BEGIN');
    try{
     await client.query("SELECT set_config('app.employer_id',$1,true)",[tenant]);
     await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1::text,0))',[tenant]);
     const value=await work(client,tenant);await client.query('COMMIT');return value;
    }catch(error){await client.query('ROLLBACK');throw error;}
   };
   const release={course:'ground',revision:platformRecord.record.details.revision,assessmentRevision:'fixture-final-v1',
    title:'Fixture ground course',provider:'Fixture provider',providerAddress:'Fixture business address',materials:'Fixture release materials'};
   const issuer=courseCertificateIssuer(fixtureScope,[release]);
   const certificateInput={recordId:groundRequest,requestId:randomUUID(),evidenceVersion:platformRecord.evidenceVersion,supersedes:null,correctionReason:null};
   await assert.rejects(courseCertificateIssuer(fixtureScope,[]).issue(a.id,certificateInput),{code:'CERTIFICATE_RELEASE_NOT_APPROVED'});
   await assert.rejects(issuer.issue(b.id,certificateInput),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(issuer.issue(a.id,{...certificateInput,recordId:airExternal.id}),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(issuer.issue(a.id,{...certificateInput,recordId:seaRequest}),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(issuer.issue(a.id,{...certificateInput,evidenceVersion:'0'.repeat(64)}),{code:'CERTIFICATE_CONFLICT'});
   const issued=await issuer.issue(a.id,certificateInput);
   assert.equal(issued.withdrawn,false);assert.match(issued.reference,/^[0-9a-f-]{36}$/);
   assert.deepEqual(await issuer.issue(a.id,certificateInput),issued);
   await assert.rejects(issuer.issue(a.id,{...certificateInput,requestId:randomUUID()}),{code:'CERTIFICATE_CONFLICT'});
   await client.query('SET ROLE hazmat_runtime');
   let certificates=await service.listCourseCertificates(tokens[0],{recordId:groundRequest});
   assert.equal(certificates.current.reference,issued.reference);
   assert.equal(certificates.current.matchesEvidence,true);
   assert.equal(certificates.current.employeeName,'Ground Overview');
   assert.equal(certificates.current.assessmentRevision,'fixture-final-v1');
   assert.ok(!JSON.stringify(certificates).includes('ground@example.com'));
   assert.ok(!JSON.stringify(certificates).includes(groundGrant.id));
   assert.equal((await client.query('SELECT * FROM course_completion_certificates')).rowCount,0);
   await client.query('BEGIN');await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   assert.equal((await client.query('SELECT * FROM course_completion_certificates')).rowCount,0);
   await client.query('ROLLBACK');
   await client.query('RESET ROLE');
   const withdrawal={recordId:groundRequest,reference:issued.reference,reason:'Fixture correction'};
   assert.deepEqual(await issuer.withdraw(a.id,withdrawal),{reference:issued.reference,withdrawn:true});
   assert.deepEqual(await issuer.withdraw(a.id,withdrawal),{reference:issued.reference,withdrawn:true});
   assert.deepEqual(await issuer.issue(a.id,certificateInput),{reference:issued.reference,withdrawn:true});
   await assert.rejects(client.query('UPDATE course_completion_certificates SET withdrawn_at=NULL,withdrawal_reason=NULL WHERE reference=$1',[issued.reference]),{code:'23514'});
   await assert.rejects(client.query('DELETE FROM course_completion_certificates WHERE reference=$1',[issued.reference]),{code:'23514'});
   await assert.rejects(issuer.issue(a.id,{...certificateInput,requestId:randomUUID()}),{code:'CERTIFICATE_CONFLICT'});
   const replacement=await issuer.issue(a.id,{...certificateInput,requestId:randomUUID(),supersedes:issued.reference,correctionReason:'Fixture corrected release'});
   assert.notEqual(replacement.reference,issued.reference);
   await client.query('SET ROLE hazmat_runtime');
   certificates=await service.listCourseCertificates(tokens[0],{recordId:groundRequest});
   assert.equal(certificates.total,2);assert.equal(certificates.current.reference,replacement.reference);
   assert.equal(certificates.current.supersedes,issued.reference);
   assert.ok(certificates.history.find(row=>row.reference===issued.reference).withdrawnAt);
   assert.equal((await service.listCourseCertificates(tokens[0],{recordId:groundRequest,offset:10})).history.length,0);
   // Phase 6C: employer review is independent, source-bound, immutable and
   // retrievable after directory deletion. Use only restricted runtime calls.
   const reviewInput={source:'platform',recordId:groundRequest,reviewId:randomUUID(),evidenceVersion:platformRecord.evidenceVersion,confirmed:true,
    reviewerName:'Fixture reviewer',scope:'Function-specific training records reviewed',provider:'Fixture provider',providerAddress:'Business address',
    materials:'Materials revision',assessment:'Testing evidence reference',modeBasis:'Applicable training and testing documentation'};
   assert.equal((await service.listTrainingReviews(tokens[0],{source:'platform',recordId:groundRequest})).total,0);
   await client.query("SET TIME ZONE 'America/New_York'");
   assert.equal((await service.getTrainingRecord(tokens[0],{source:'platform',id:groundRequest})).evidenceVersion,platformRecord.evidenceVersion);
   await client.query('RESET timezone');
   await assert.rejects(service.recordTrainingReview(tokens[1],reviewInput),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(service.recordTrainingReview(tokens[0],{...reviewInput,recordId:seaRequest}),{code:'TRAINING_RECORD_NOT_FOUND'});
   await assert.rejects(service.recordTrainingReview(tokens[0],{...reviewInput,evidenceVersion:'0'.repeat(64)}),{code:'TRAINING_REVIEW_CONFLICT'});
   assert.deepEqual(await service.recordTrainingReview(tokens[0],reviewInput),{id:reviewInput.reviewId,withdrawn:false});
   assert.deepEqual(await service.recordTrainingReview(tokens[0],reviewInput),{id:reviewInput.reviewId,withdrawn:false});
   await assert.rejects(service.recordTrainingReview(tokens[0],{...reviewInput,provider:'Changed'}),{code:'TRAINING_REVIEW_CONFLICT'});
   await assert.rejects(service.recordTrainingReview(tokens[0],{...reviewInput,reviewId:randomUUID()}),{code:'TRAINING_REVIEW_CONFLICT'});
   let reviewHistory=await service.listTrainingReviews(tokens[0],{source:'platform',recordId:groundRequest});
   assert.equal(reviewHistory.total,1);assert.equal(reviewHistory.current.employeeName,'Ground Overview');assert.equal(reviewHistory.current.matchesEvidence,true);
   assert.equal(reviewHistory.current.sourceEvidence,'fixture-evidence');
   assert.ok(!JSON.stringify(reviewHistory).includes('ground@example.com'));assert.ok(!JSON.stringify(reviewHistory).includes(groundGrant.id));
   assert.equal((await service.listTrainingReviews(tokens[0],{source:'platform',recordId:groundRequest,offset:10})).history.length,0);
   await assert.rejects(service.listTrainingReviews(tokens[1],{source:'platform',recordId:groundRequest}),{code:'TRAINING_RECORD_NOT_FOUND'});
   assert.equal((await client.query('SELECT * FROM training_record_reviews')).rowCount,0);
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   assert.equal((await client.query('SELECT * FROM training_record_reviews')).rowCount,0);
   assert.equal((await client.query("UPDATE training_record_reviews SET withdrawn_at=now(),withdrawal_reason='Forbidden',withdrawn_by=$2 WHERE employer_id=$1",[a.id,newAccount.id])).rowCount,0);
   await assert.rejects(client.query(`INSERT INTO training_record_reviews(employer_id,id,platform_entitlement_id,evidence_hash,course_key,employee_name,completion_label,source_evidence_reference,reviewer_name,scope_description,provider_name,provider_address,materials_reference,assessment_reference,mode_basis,recorded_by)
    VALUES($1,$2,$3,decode($4,'hex'),'ground','Fixture employee','2026-12-26','Evidence','Reviewer','Scope','Provider','Address','Materials','Assessment','Basis',$5)`,[a.id,randomUUID(),groundGrant.id,reviewInput.evidenceVersion,newAccount.id]),{code:'42501'});
   await client.query('ROLLBACK');
   // Active uniqueness is enforced below the service layer too.
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[a.id]);
   await assert.rejects(client.query(`INSERT INTO training_record_reviews(employer_id,id,platform_entitlement_id,evidence_hash,course_key,employee_name,completion_label,source_evidence_reference,reviewer_name,scope_description,provider_name,provider_address,materials_reference,assessment_reference,mode_basis,recorded_by)
    SELECT employer_id,$2,platform_entitlement_id,evidence_hash,course_key,employee_name,completion_label,source_evidence_reference,reviewer_name,scope_description,provider_name,provider_address,materials_reference,assessment_reference,mode_basis,recorded_by FROM training_record_reviews WHERE employer_id=$1 AND id=$3`,[a.id,randomUUID(),reviewInput.reviewId]),{code:'23505'});
   await client.query('ROLLBACK');
   await assert.rejects(client.query('UPDATE training_record_reviews SET provider_name=provider_name'),{code:'42501'});
   await assert.rejects(client.query('DELETE FROM training_record_reviews'),{code:'42501'});
   const withdrawInput={source:'platform',recordId:groundRequest,reviewId:reviewInput.reviewId,reason:'Correction fixture',confirmed:true};
   await assert.rejects(service.withdrawTrainingReview(tokens[1],withdrawInput),{code:'TRAINING_RECORD_NOT_FOUND'});
   assert.deepEqual(await service.withdrawTrainingReview(tokens[0],withdrawInput),{id:reviewInput.reviewId,withdrawn:true});
   assert.deepEqual(await service.withdrawTrainingReview(tokens[0],withdrawInput),{id:reviewInput.reviewId,withdrawn:true});
   await assert.rejects(service.withdrawTrainingReview(tokens[0],{...withdrawInput,reason:'Changed reason'}),{code:'TRAINING_REVIEW_CONFLICT'});
   assert.deepEqual(await service.recordTrainingReview(tokens[0],reviewInput),{id:reviewInput.reviewId,withdrawn:true});
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[a.id]);
   await assert.rejects(client.query('UPDATE training_record_reviews SET withdrawn_at=NULL,withdrawn_by=NULL,withdrawal_reason=NULL WHERE id=$1',[reviewInput.reviewId]),{code:'23514'});
   await client.query('ROLLBACK');
   const replacementReview={...reviewInput,reviewId:randomUUID(),provider:'Corrected provider'};
   assert.deepEqual(await service.recordTrainingReview(tokens[0],replacementReview),{id:replacementReview.reviewId,withdrawn:false});
   const externalReview={...reviewInput,source:'external',recordId:airExternal.id,reviewId:randomUUID(),evidenceVersion:monthRecord.evidenceVersion,modeBasis:'Competency assessment evidence for assigned functions'};
   assert.deepEqual(await service.recordTrainingReview(tokens[0],externalReview),{id:externalReview.reviewId,withdrawn:false});
   assert.equal((await service.listTrainingReviews(tokens[0],{source:'external',recordId:airExternal.id})).current.completedOn,'2024-02');
   await assert.rejects(service.recordTrainingReview(tokens[0],{...externalReview,recordId:seaExternal.id,reviewId:randomUUID(),evidenceVersion:withdrawnRecord.evidenceVersion}),{code:'TRAINING_REVIEW_CONFLICT'});
   // A later trusted correction invalidates the current version, not the historical snapshot.
   await client.query('RESET ROLE');
   await client.query("UPDATE platform_training_records SET evidence_reference='corrected-fixture-evidence' WHERE employer_id=$1 AND entitlement_id=$2",[a.id,groundGrant.id]);
   await client.query('SET ROLE hazmat_runtime');
   reviewHistory=await service.listTrainingReviews(tokens[0],{source:'platform',recordId:groundRequest});
   assert.equal(reviewHistory.current.matchesEvidence,false);assert.equal(reviewHistory.current.sourceEvidence,'fixture-evidence');
   assert.equal((await service.listCourseCertificates(tokens[0],{recordId:groundRequest})).current.matchesEvidence,false);
   await client.query('RESET ROLE');
   await client.query("UPDATE platform_training_records SET evidence_reference='fixture-evidence' WHERE employer_id=$1 AND entitlement_id=$2",[a.id,groundGrant.id]);
   await client.query('SET ROLE hazmat_runtime');
   await client.query('RESET ROLE');
   assert.equal((await client.query("SELECT count(*)::int AS count FROM employer_audit_events WHERE employer_id=$1 AND event_type='training.review_recorded'",[a.id])).rows[0].count,4);
   assert.equal((await client.query("SELECT count(*)::int AS count FROM employer_audit_events WHERE employer_id=$1 AND event_type='training.review_withdrawn'",[a.id])).rows[0].count,1);
   await client.query('SET ROLE hazmat_runtime');
   await assert.rejects(client.query('DELETE FROM external_training_withdrawals'),{code:'42501'});
   assert.deepEqual(await service.deleteSelected(tokens[0],[{id:matchedContact.id,version:matchedContact.version}]),{deleted:1});
   const externalPreserved=(await service.listExternal(tokens[0],{contact:matchedContact.id})).records[0];
   assert.equal(externalPreserved.inDirectory,false);
   assert.equal(externalPreserved.email,'ground@example.com');
   assert.equal((await service.getTrainingRecord(tokens[0],{source:'external',id:external.id})).record.email,'ground@example.com');
   assert.equal((await service.getTrainingRecord(tokens[0],{source:'platform',id:groundRequest})).record.email,'ground@example.com');
   assert.equal((await service.exportTrainingRecords(tokens[0],{search:'ground@example.com'})).count,2);
   assert.equal((await service.listTrainingReviews(tokens[0],{source:'platform',recordId:groundRequest})).current.id,replacementReview.reviewId);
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
   const revokedRecord=await service.getTrainingRecord(tokens[0],{source:'platform',id:seaRequest});
   assert.equal(revokedRecord.record.details.access,'revoked');
   assert.equal(revokedRecord.record.details.correct,9);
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
   // Predictive names are literal, case-insensitive prefixes; independent
   // last-name and joint queries stay within the authenticated tenant.
   const foreignSuggestion=await service.create(tokens[1],{first:'Saved',last:'Fixture',email:'other-tenant-suggestion@example.invalid'});
   assert.deepEqual((await service.suggest(tokens[0],' sAv ','')).contacts.map(c=>c.id),[saved.id]);
   assert.deepEqual((await service.suggest(tokens[0],'sav','fiX')).contacts.map(c=>c.id),[saved.id]);
   assert.deepEqual((await service.suggest(tokens[0],'','fixT')).contacts.map(c=>c.id).sort(),[updated.id,saved.id,reusable.id].sort());
   assert.deepEqual((await service.suggest(tokens[0],'av','')).contacts,[]);
   assert.deepEqual((await service.suggest(tokens[0],'sav','other')).contacts,[]);
   assert.deepEqual((await service.suggest(tokens[0],'%','')).contacts,[]);
   assert.deepEqual((await service.suggest(tokens[0],'','')).contacts,[]);
   assert.deepEqual((await service.suggest(tokens[1],'sav','fix')).contacts.map(c=>c.id),[foreignSuggestion.id]);
   await assert.rejects(service.suggest(randomBytes(32).toString('hex'),'',''),{code:'UNAUTHENTICATED'});
   assert.deepEqual(await service.deleteSelected(tokens[1],[{id:foreignSuggestion.id,version:foreignSuggestion.version}]),{deleted:1});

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
   assert.deepEqual((await service.suggest(tokens[0],'updated','fixture')).contacts,[]);
   assert.equal((await service.list(tokens[0])).total,1);
   assert.equal((await client.query('SELECT * FROM employee_contacts')).rowCount,0);
   await assert.rejects(service.list(randomBytes(32).toString('hex')),{code:'UNAUTHENTICATED'});
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
  // Phase 5 audit: independent employer consent, current exact identity,
  // no implicit supersession, tenant scope, retry safety and withdrawal.
  const key=randomBytes(32);
  const {rows:[owner]}=await client.query('SELECT account_id FROM employer_owners WHERE employer_id=$1',[a.id]);
  const today=(await client.query(`SELECT (${renewalTodaySql})::text AS today`)).rows[0].today;
  const contact=async(first,last,email)=>(await client.query('INSERT INTO employee_contacts(employer_id,first_name,last_name,email) VALUES($1,$2,$3,$4) RETURNING id',[a.id,first,last,email])).rows[0].id;
  const external=async(reviewOn,email,first,sourceContact,completed='2020-01-01')=>{
   const id=randomUUID();
   await client.query(`INSERT INTO external_training_records(employer_id,id,source_contact_id,source_contact_version,learner_first,learner_last,learner_email,course_key,course_title,scope_description,provider_name,provider_address,materials_reference,evidence_reference,completed_on,completion_precision,review_on,review_basis,recorded_by)
   VALUES($1,$2,$3,1,$7,'Fixture',$4,'sea','Course','Scope','Provider','Address','Materials','Evidence',$8::date,'day',$5::date,'Policy',$6)`,[a.id,id,sourceContact,email,reviewOn,owner.account_id,first,completed]);return id;
  };
  const current=await contact('Current','Fixture','current@example.com');
  const todayId=await external(today,'current@example.com','Current',current);
  const past=await contact('Notice','Fixture','notice@example.com');
  const dueId=await external('2021-01-01','notice@example.com','Notice',past);
  // Same mode but independent scope: a later completion does not cancel older evidence.
  await external('9999-01-01','notice@example.com','Notice',past,'2024-01-01');
  await external('2021-01-01',null,'No email',randomUUID());
  const wrong=await contact('Wrong','Different','wrong@example.com');
  await external('2021-01-01','wrong@example.com','Wrong',wrong);
  const platform=async(first,email,matched)=>{
   if(matched)await contact(first,'Fixture',email);
   const {rows:[req]}=await client.query("INSERT INTO enrollment_requests(employer_id,request_key,learner_first,learner_last,learner_email,course_key) VALUES($1,$2,$3,'Fixture',$4,'ground') RETURNING id",[a.id,randomUUID(),first,email]);
   const {rows:[grant]}=await client.query("INSERT INTO course_entitlements(employer_id,request_id,payment_reference,claimed_account_id) VALUES($1,$2,$3,$4) RETURNING id",[a.id,req.id,'fixture-'+first,owner.account_id]);
   await client.query("INSERT INTO platform_training_records(employer_id,entitlement_id,learner_account_id,curriculum_revision,evidence_reference,started_at,completed_at,assessment_correct,assessment_total) VALUES($1,$2,$3,'fixture','fixture','2020-01-01','2020-01-02',10,10)",[a.id,grant.id,owner.account_id]);
   return grant.id;
  };
  await platform('Platform','platform-notice@example.com',true);
  await platform('Former','former@example.com',false);
  const status=contactService({connect:async()=>({query:client.query.bind(client),release(){}})});
  const preferences=(enabled,includeOverdue,version='0')=>({enabled,includeOverdue,version});
  const beginScope=async tenant=>{await client.query('BEGIN');await client.query("SELECT set_config('app.employer_id',$1,true)",[tenant]);};
  await client.query('SET ROLE hazmat_runtime');
  try{
   assert.deepEqual(await status.noticePreferences(tokens[0]),{enabled:false,includeOverdue:false,version:'0',verified:false});
   await assert.rejects(status.saveNoticePreferences(tokens[0],preferences(true,true),true),{code:'NOTICE_NOT_AUTHORIZED'});
   await beginScope(a.id);
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:0});
   await client.query('ROLLBACK');
  }finally{await client.query('RESET ROLE');}
  // Simulate the actual email token redemption, not the registration bypass.
  await client.query('UPDATE accounts SET verified_at=NULL WHERE id=$1',[owner.account_id]);
  const proof=randomBytes(32);
  assert.equal(await issue(owner.account_id,'verify_email',proof),true);
  assert.equal(await redeem(proof,'verify_email'),false);
  assert.equal(await redeem(proof,'verify_email',passwordHash),true);
  assert.equal((await client.query('SELECT * FROM sessions WHERE account_id=$1',[owner.account_id])).rowCount,0);
  tokens[0]=randomBytes(32).toString('hex');
  await client.query("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(tokens[0]).digest(),owner.account_id]);
  await client.query('SET ROLE hazmat_runtime');
  try{
   await assert.rejects(status.saveNoticePreferences(tokens[0],preferences(true,false),false),{code:'NOTICE_NOT_AUTHORIZED'});
   const saved=await status.saveNoticePreferences(tokens[0],preferences(true,false),true);
   assert.deepEqual(saved,{enabled:true,includeOverdue:false,version:'1',verified:true});
   assert.deepEqual(await status.saveNoticePreferences(tokens[0],preferences(true,false),true),saved);
   await assert.rejects(status.saveNoticePreferences(tokens[0],preferences(true,true),true),{code:'NOTICE_PREFERENCE_CONFLICT'});
   await beginScope(b.id);
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:0});
   assert.equal((await client.query('SELECT * FROM renewal_notice_preferences')).rowCount,0);
   await client.query('ROLLBACK');
   await beginScope(a.id);
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:1});
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:0});
   const job=await leaseRenewalNotice(client,a.id);
   assert.equal(job.external_record_id,todayId);
   const expected=await validateRenewalLease(client,a.id,job);
   assert.equal(renewalMessage(job,a.id,key,expected).to,'current@example.com');
   assert.throws(()=>renewalMessage(job,a.id,key,{...expected,email:'other@example.com'}),/Invalid notice identity/);
   assert.equal(await leaseRenewalNotice(client,a.id),null);
   for(const change of ["UPDATE employee_contacts SET last_name='Moved' WHERE email='current@example.com'","UPDATE employee_contacts SET email='moved@example.com' WHERE email='current@example.com'","DELETE FROM employee_contacts WHERE email='current@example.com'"]){
    await client.query('SAVEPOINT contact_change');
    assert.equal((await client.query(change)).rowCount,1);
    // An unrelated lease sweep must not retire a currently held lease.
    assert.equal(await leaseRenewalNotice(client,a.id),null);
    assert.equal((await client.query('SELECT failed_at FROM training_notification_outbox WHERE id=$1',[job.id])).rows[0].failed_at,null);
    assert.equal(await validateRenewalLease(client,a.id,job),null);
    const stopped=(await client.query('SELECT stopped_reason,octet_length(encrypted_payload) AS size FROM training_notification_outbox WHERE id=$1',[job.id])).rows[0];
    assert.deepEqual(stopped,{stopped_reason:'contact_changed',size:0});
    assert.equal(await finishRenewalNotice(client,a.id,job,true),false);
    await client.query('ROLLBACK TO SAVEPOINT contact_change');
   }
   await client.query('SAVEPOINT withdrawn');
   await client.query('INSERT INTO external_training_withdrawals(employer_id,record_id,withdrawn_by) VALUES($1,$2,$3)',[a.id,todayId,owner.account_id]);
   assert.equal(await validateRenewalLease(client,a.id,job),null);
   assert.equal((await client.query('SELECT stopped_reason FROM training_notification_outbox WHERE id=$1',[job.id])).rows[0].stopped_reason,'withdrawn');
   await client.query('ROLLBACK TO SAVEPOINT withdrawn');
   await client.query("UPDATE training_notification_outbox SET first_attempt_at=now()-interval '24 hours' WHERE id=$1",[job.id]);
   assert.equal(await validateRenewalLease(client,a.id,job),null);
   assert.equal((await client.query('SELECT stopped_reason FROM training_notification_outbox WHERE id=$1',[job.id])).rows[0].stopped_reason,'retry_window');
   await assert.rejects(client.query('DELETE FROM training_notification_outbox'),{code:'42501'});
   await client.query('ROLLBACK');
   const backlog=await status.saveNoticePreferences(tokens[0],preferences(true,true,'1'),true);
   assert.equal(backlog.version,'2');
   await beginScope(a.id);
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:3});
   await client.query('ROLLBACK');
   // End-to-end worker, real commits under restricted role, fake provider only.
   const sent=[];
   const worker=renewalNoticeWorker({key,pool:{query:(...args)=>client.query(...args),connect:async()=>({query:client.query.bind(client),release(){}})},send:async(message,{idempotencyKey})=>{sent.push([message.to,idempotencyKey]);}});
   for(let i=0;i<3;i++){
    assert.equal((await worker.runOnce()).errors,0);
    const before=sent.length;
    assert.equal((await worker.runOnce()).errors,0);
    assert.equal(sent.length,before); // persistent one-minute throttle
    await beginScope(a.id);
    await client.query("UPDATE renewal_notice_preferences SET last_leased_at=now()-interval '2 minutes'");
    await client.query('COMMIT');
   }
   assert.deepEqual(sent.map(s=>s[0]).sort(),['current@example.com','notice@example.com','platform-notice@example.com']);
   assert.equal(new Set(sent.map(s=>s[1])).size,3);
   const own=await status.listNotices(tokens[0]);
   assert.deepEqual(own.counts,{waiting:0,sent:3,stopped:0});assert.equal(own.total,3);
   assert.equal(own.preferences.enabled,true);
   assert.deepEqual(own.notices.map(n=>n.source).sort(),['external','external','platform']);
   assert.ok(own.notices.every(n=>n.first&&n.sentAt&&!('email' in n)&&!JSON.stringify(n).includes('@')));
   assert.equal((await status.listNotices(tokens[0],{status:'stopped'})).total,0);
   assert.equal((await status.listNotices(tokens[0],{limit:1,offset:1})).notices.length,1);
   assert.equal((await status.listNotices(tokens[1])).total,0);
   await assert.rejects(status.listNotices(tokens[0],{status:'bogus'}),{code:'INVALID_FILTER'});
   await assert.rejects(status.listNotices(randomBytes(32).toString('hex')),{code:'UNAUTHENTICATED'});
   // Opt out clears pending payloads and prevents a previously leased job
   // from starting a provider request.
   await beginScope(a.id);
   const nextId=await external(today,'current@example.com','Current',current);
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:1});
   const pending=await leaseRenewalNotice(client,a.id);
   assert.equal(pending.external_record_id,nextId);
   await client.query('COMMIT');
   assert.equal((await status.saveNoticePreferences(tokens[0],preferences(false,false,'2'),false)).enabled,false);
   await beginScope(a.id);
   assert.equal(await validateRenewalLease(client,a.id,pending),null);
   assert.deepEqual(await queueRenewalNotices(client,a.id,key),{queued:0});
   assert.deepEqual((await client.query('SELECT stopped_reason,octet_length(encrypted_payload) AS size FROM training_notification_outbox WHERE external_record_id=$1',[nextId])).rows[0],{stopped_reason:'not_authorized',size:0});
   await client.query('ROLLBACK');
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
  // Phase 3C: prepare only the explicitly selected, versioned contacts,
  // atomically under the same tenant lock. All data and delivery are fictional.
  const addBulkContact=async(tenant,first,email)=>(await client.query("INSERT INTO employee_contacts(employer_id,first_name,last_name,email) VALUES($1,$2,'Bulk Fixture',$3) RETURNING *",[tenant,first,email])).rows[0];
  const bulkA=await addBulkContact(a.id,'Alpha','alpha-bulk@example.invalid');
  const bulkB=await addBulkContact(a.id,'Beta',null);
  const bulkC=await addBulkContact(a.id,'Charlie',null);
  const bulkD=await addBulkContact(a.id,'Delta',null);
  const bulkForeign=await addBulkContact(b.id,'Foreign','foreign-bulk@example.invalid');
  const bulkAmbiguous=await addBulkContact(a.id,'Ambiguous',null);
  await addBulkContact(a.id,'Ambiguous','ambiguous-bulk@example.invalid');
  const target=(row,email=row.email,saveEmail=false)=>({id:row.id,version:String(row.version),requestKey:randomUUID(),first:row.first_name,last:row.last_name,email,saveEmail});
  const batch=(...targets)=>({course:'ground',targets});
  const batchService=contactService({connect:async()=>({query:client.query.bind(client),release(){}})});
  const original=batch(target(bulkA),target(bulkB,'beta-bulk@example.invalid',true),target(bulkC,'charlie-bulk@example.invalid'));
  const before=(await client.query('SELECT count(*)::int AS n FROM enrollment_requests WHERE employer_id=$1',[a.id])).rows[0].n;
  const grantsBefore=(await client.query('SELECT count(*)::int AS n FROM course_entitlements WHERE employer_id=$1',[a.id])).rows[0].n;
  const paymentsBefore=(await client.query('SELECT count(*)::int AS n FROM payment_orders WHERE employer_id=$1',[a.id])).rows[0].n;
  await client.query('SET ROLE hazmat_runtime');
  try{
   await assert.rejects(batchService.requestBulkEnrollment(randomBytes(32).toString('hex'),original),{code:'UNAUTHENTICATED'});
   await assert.rejects(batchService.requestBulkEnrollment(tokens[0],batch(target(bulkA),target(bulkForeign))),{code:'CONTACT_CONFLICT'});
   await assert.rejects(batchService.requestBulkEnrollment(tokens[1],original),{code:'CONTACT_CONFLICT'});
   await assert.rejects(batchService.requestBulkEnrollment(tokens[0],batch({...target(bulkA),version:'2'},target(bulkB,'beta-bulk@example.invalid',true))),{code:'CONTACT_CONFLICT'});
   await assert.rejects(batchService.requestBulkEnrollment(tokens[0],batch({...target(bulkA),first:'Forged'})),{code:'CONTACT_CONFLICT'});
   await assert.rejects(batchService.requestBulkEnrollment(tokens[0],batch(target(bulkA,'changed-bulk@example.invalid'))),{code:'CONTACT_CONFLICT'});
   await assert.rejects(batchService.requestBulkEnrollment(tokens[0],batch(target(bulkA,bulkA.email,true))),{code:'CONTACT_CONFLICT'});
   await assert.rejects(batchService.requestBulkEnrollment(tokens[0],batch(target(bulkAmbiguous,'ambiguous-bulk@example.invalid'))),{code:'CONTACT_CONFLICT'});
   await beginScope(a.id);
   assert.equal((await client.query('SELECT count(*)::int AS n FROM enrollment_requests')).rows[0].n,before);
   assert.equal((await client.query('SELECT email FROM employee_contacts WHERE id=$1',[bulkB.id])).rows[0].email,null);
   await client.query('ROLLBACK');
   const result=await batchService.requestBulkEnrollment(tokens[0],original);
   assert.equal(result.paymentRequired,true);assert.equal(result.requests.length,3);
   assert.deepEqual(result.requests.map(r=>r.requestKey),original.targets.map(t=>t.requestKey));
   assert.equal(new Set(result.requests.map(r=>r.id)).size,3);
   assert.deepEqual(await batchService.requestBulkEnrollment(tokens[0],original),result);
   await assert.rejects(batchService.requestBulkEnrollment(tokens[0],batch({...original.targets[0],email:'different@example.invalid'},...original.targets.slice(1))),{code:'REQUEST_CONFLICT'});
   await assert.rejects(batchService.requestBulkEnrollment(tokens[0],batch(original.targets[0],target(bulkD,'delta-bulk@example.invalid',true))),{code:'REQUEST_CONFLICT'});
   // Existing identity with a new request key conflicts. Even a valid other
   // row and requested email save must roll back without partial success.
   await assert.rejects(batchService.requestBulkEnrollment(tokens[0],batch(target(bulkD,'delta-bulk@example.invalid',true),target(bulkA))),{code:'ENROLLMENT_CONFLICT'});
   await beginScope(a.id);
   assert.equal((await client.query('SELECT count(*)::int AS n FROM enrollment_requests')).rows[0].n,before+3);
   assert.equal((await client.query('SELECT count(*)::int AS n FROM course_entitlements')).rows[0].n,grantsBefore);
   assert.equal((await client.query('SELECT count(*)::int AS n FROM payment_orders')).rows[0].n,paymentsBefore);
   assert.equal((await client.query('SELECT email FROM employee_contacts WHERE id=$1',[bulkC.id])).rows[0].email,null);
   assert.equal((await client.query('SELECT email FROM employee_contacts WHERE id=$1',[bulkD.id])).rows[0].email,null);
   const saved=(await client.query('SELECT email,version FROM employee_contacts WHERE id=$1',[bulkB.id])).rows[0];
   assert.deepEqual(saved,{email:'beta-bulk@example.invalid',version:'2'});
   await client.query('ROLLBACK');
   await beginScope(b.id);
   assert.equal((await client.query('SELECT count(*)::int AS n FROM enrollment_requests WHERE request_key=ANY($1::uuid[])',[original.targets.map(t=>t.requestKey)])).rows[0].n,0);
   await client.query('ROLLBACK');
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
  // Phase 6E: synthetic payment ledger history. No processor calls or real money.
  const createBillingTenant=async(label)=>{
   const {rows:[tenant]}=await client.query('INSERT INTO employers(name) VALUES($1) RETURNING id',['Billing '+label]);
   const {rows:[actor]}=await client.query("INSERT INTO accounts(email,password_hash,verified_at) VALUES($1,'fixture',now()) RETURNING id",[label+'-billing@example.invalid']);
   await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES($1,$2)',[tenant.id,actor.id]);
   const token=randomBytes(32).toString('hex');
   await client.query("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(token).digest(),actor.id]);
   return {id:tenant.id,token};
  };
  const billA=await createBillingTenant('alpha'),billB=await createBillingTenant('beta');
  const billRequest=async(tenant,name,course)=>(await client.query("INSERT INTO enrollment_requests(employer_id,request_key,learner_first,learner_last,learner_email,course_key) VALUES($1,$2,$3,'Billing',$4,$5) RETURNING id",[tenant.id,randomUUID(),name,name.toLowerCase()+'-private@example.invalid',course])).rows[0].id;
  // Phase 7E: actual restricted PostgreSQL transactions, simulated processor and email only.
  const checkoutTenant=await createBillingTenant('checkout'),checkoutOther=await createBillingTenant('checkout-other');
  const checkoutRequest=await billRequest(checkoutTenant,'Checkout','ground'),checkoutForeign=await billRequest(checkoutOther,'Foreign','ground');
  // Use the actual password-first owner created above without verifying its email.
  const {rows:[openCheckoutOwner]}=await client.query('SELECT o.employer_id,a.verified_at,a.password_login_enabled FROM employer_owners o JOIN accounts a ON a.id=o.account_id WHERE a.id=$1',[openOwner.accountId]);
  assert.equal(openCheckoutOwner.verified_at,null);
  assert.equal(openCheckoutOwner.password_login_enabled,true);
  const passwordFirstToken=randomBytes(32).toString('hex');
  assert.equal((await client.query('SELECT public.issue_auth_session($1,$2,$3) AS ok',[openOwner.accountId,openOwner.credentialHash,createHash('sha256').update(passwordFirstToken).digest()])).rows[0].ok,true);
  const passwordFirstRequest=await billRequest({id:openCheckoutOwner.employer_id},'PasswordFirst','ground');
  await billRequest(checkoutTenant,'Unreleased','air');
  const processorId=randomUUID().replaceAll('-',''),sessionId='cs_test_'+processorId,intentId='pi_'+processorId,chargeId='ch_'+processorId;
  let simulatedSession,createCount=0,emails=[];
  const charge={id:chargeId,livemode:false,payment_intent:intentId,currency:'usd',amount:25000,amount_captured:25000,paid:true,captured:true,status:'succeeded',amount_refunded:0,refunded:false,disputed:false};
  const stripe={checkout:{sessions:{
   create:async(body,options)=>{createCount++;assert.equal(body.line_items[0].price_data.unit_amount,25000);assert.equal(options.idempotencyKey,'hazmat-checkout-'+body.metadata.attempt_id);
    return simulatedSession={id:sessionId,livemode:false,mode:'payment',status:'open',payment_status:'unpaid',client_reference_id:body.client_reference_id,metadata:body.metadata,amount_total:25000,currency:'usd',payment_intent:null,url:'https://checkout.stripe.com/c/pay/'+processorId};},
   retrieve:async(id)=>{assert.equal(id,sessionId);return simulatedSession;}
  }},paymentIntents:{retrieve:async(id)=>{assert.equal(id,intentId);return {id:intentId,livemode:false,status:'succeeded',amount:25000,amount_received:25000,currency:'usd',latest_charge:chargeId,metadata:simulatedSession.metadata};}},
   charges:{retrieve:async(id)=>{assert.equal(id,chargeId);return charge;}},
   disputes:{retrieve:async(id)=>{assert.equal(id,'du_'+processorId);return {id,livemode:false,charge:chargeId,payment_intent:intentId,amount:25000,currency:'usd',status:'needs_response'};}}};
  const paymentOptions={pool:{connect:async()=>({query:client.query.bind(client),release(){}}),query:client.query.bind(client)},stripe,config:{amount:25000,live:false,invitationKey:randomBytes(32)},origin:'https://example.invalid',revision:learningRevision,sendEmail:async(message,options)=>emails.push({message,options})};
  const processor=paymentService(paymentOptions),checkoutEvent={id:'evt_'+processorId,type:'checkout.session.completed',livemode:false,data:{object:{id:sessionId}}};
  const refundEvent={id:'evt_refund_'+processorId,type:'charge.refunded',livemode:false,data:{object:{id:chargeId}}};
  await client.query('SET ROLE hazmat_payments');
  try{
   await assert.rejects(client.query('SELECT questions FROM approved_learning_releases'),{code:'42501'});
   await assert.rejects(client.query('SELECT * FROM platform_training_records'),{code:'42501'});
   await assert.rejects(client.query('SELECT password_hash FROM accounts'),{code:'42501'});
   await assert.rejects(client.query('SELECT email FROM accounts'),{code:'42501'});
   await assert.rejects(client.query('UPDATE accounts SET password_login_enabled=true WHERE false'),{code:'42501'});
   await assert.rejects(processor.list('invalid'),{code:'UNAUTHENTICATED'});
   assert.deepEqual((await processor.list(passwordFirstToken)).requests.map(r=>r.id),[passwordFirstRequest]);
   await assert.rejects(processor.start(passwordFirstToken,{requestId:checkoutForeign,expectedAmount:25000}),{code:'CHECKOUT_NOT_FOUND'});
   assert.deepEqual((await processor.list(checkoutTenant.token)).requests.map(r=>r.id),[checkoutRequest]);
   assert.equal((await paymentService({...paymentOptions,revision:wrongRevision}).list(checkoutTenant.token)).available,false);
   await assert.rejects(processor.start(checkoutTenant.token,{requestId:checkoutForeign,expectedAmount:25000}),{code:'CHECKOUT_NOT_FOUND'});
   await assert.rejects(processor.start(checkoutTenant.token,{requestId:checkoutRequest,expectedAmount:1}),{code:'INVALID_CHECKOUT'});
   await assert.rejects(processor.start(checkoutTenant.token,{requestId:checkoutRequest,expectedAmount:24999}),{code:'CHECKOUT_CONFLICT'});
   const started=await processor.start(checkoutTenant.token,{requestId:checkoutRequest,expectedAmount:25000});
   assert.equal(started.amountMinor,25000);
   assert.deepEqual(await processor.start(checkoutTenant.token,{requestId:checkoutRequest,expectedAmount:25000}),started);
   assert.equal(createCount,1);
   assert.deepEqual(await processor.processEvent(checkoutEvent),{ignored:true});
   simulatedSession={...simulatedSession,status:'complete',payment_status:'paid',payment_intent:intentId};
   assert.deepEqual(await processor.processEvent(checkoutEvent),{fulfilled:true});
   assert.deepEqual(await processor.processEvent(checkoutEvent),{fulfilled:false});
   assert.equal((await processor.list(checkoutTenant.token)).total,0);
   assert.equal(await processor.deliverOnce(),'sent');
   assert.equal(emails.length,1);assert.equal(emails[0].message.to,'checkout-private@example.invalid');
   assert.match(emails[0].message.text,/https:\/\/example\.invalid\/claim#[A-Za-z0-9_-]+/);
   assert.match(emails[0].options.idempotencyKey,/^training-invitation-/);
   assert.equal(await processor.deliverOnce(),'empty');
   const disputeEvent={id:'evt_dispute_'+processorId,type:'charge.dispute.created',livemode:false,data:{object:{id:'du_'+processorId}}};
   assert.deepEqual(await processor.processEvent(disputeEvent),{changed:true,status:'review'});
   assert.deepEqual(await processor.processEvent(disputeEvent),{changed:false});
   assert.deepEqual(await processor.processEvent({...disputeEvent,id:'evt_closed_'+processorId,type:'charge.dispute.closed'}),{changed:true,status:'review'});
   assert.deepEqual(await processor.processEvent(checkoutEvent),{fulfilled:false});
   assert.equal(await processor.deliverOnce(),'empty');
   charge.amount_refunded=25000;charge.refunded=true;
   assert.deepEqual(await processor.processEvent(refundEvent),{changed:true,status:'refunded'});
   assert.deepEqual(await processor.processEvent(refundEvent),{changed:false});
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
  const forkliftBuyer=await createBillingTenant('forklift-checkout');
  const forkliftRequest=await billRequest(forkliftBuyer,'ForkliftOperator','forklift');
  const fkProcessorId=randomUUID().replaceAll('-',''),fkSession='cs_test_'+fkProcessorId,fkIntent='pi_'+fkProcessorId,fkCharge='ch_'+fkProcessorId;
  let fkSessionData,fkCreates=0;const fkEmails=[];
  const fkChargeData={id:fkCharge,livemode:false,payment_intent:fkIntent,currency:'usd',amount:2900,amount_captured:2900,paid:true,captured:true,status:'succeeded',amount_refunded:0,refunded:false,disputed:false};
  const fkStripe={checkout:{sessions:{
   create:async body=>{fkCreates++;assert.equal(body.line_items[0].price_data.unit_amount,2900);assert.equal(body.line_items[0].price_data.product_data.name,'Forklift operator theory');return fkSessionData={id:fkSession,livemode:false,mode:'payment',status:'open',payment_status:'unpaid',client_reference_id:body.client_reference_id,metadata:body.metadata,amount_total:2900,currency:'usd',payment_intent:null,url:'https://checkout.stripe.com/c/pay/'+fkProcessorId};},
   retrieve:async()=>fkSessionData}},paymentIntents:{retrieve:async()=>({id:fkIntent,livemode:false,status:'succeeded',amount:2900,amount_received:2900,currency:'usd',latest_charge:fkCharge,metadata:fkSessionData.metadata})},charges:{retrieve:async()=>fkChargeData}};
  const forkliftPaymentOptions={...paymentOptions,stripe:fkStripe,config:{...paymentOptions.config,forkliftAmount:2900},forkliftRevision:forkliftRelease,sendEmail:async message=>fkEmails.push(message)};
  const forkliftProcessor=paymentService(forkliftPaymentOptions);
  await client.query('SET ROLE hazmat_payments');
  try{
   assert.equal((await processor.list(forkliftBuyer.token)).total,0);
   const stale=paymentService({...forkliftPaymentOptions,forkliftRevision:'e'.repeat(16)});
   assert.equal((await stale.list(forkliftBuyer.token)).total,0);
   await assert.rejects(stale.start(forkliftBuyer.token,{requestId:forkliftRequest,expectedAmount:2900}),{code:'CHECKOUT_UNAVAILABLE'});
   const list=await forkliftProcessor.list(forkliftBuyer.token);
   assert.equal(list.requests[0].course_key,'forklift');assert.equal(list.requests[0].amount,2900);
   await assert.rejects(forkliftProcessor.start(forkliftBuyer.token,{requestId:forkliftRequest,expectedAmount:25000}),{code:'CHECKOUT_CONFLICT'});
   const started=await forkliftProcessor.start(forkliftBuyer.token,{requestId:forkliftRequest,expectedAmount:2900});
   assert.equal(started.amountMinor,2900);assert.equal(fkCreates,1);
   const fkEvent={id:'evt_'+fkProcessorId,type:'checkout.session.completed',livemode:false,data:{object:{id:fkSession}}};
   assert.deepEqual(await forkliftProcessor.processEvent(fkEvent),{ignored:true});
   fkSessionData={...fkSessionData,status:'complete',payment_status:'paid',payment_intent:fkIntent};
   assert.deepEqual(await forkliftProcessor.processEvent(fkEvent),{fulfilled:true});
   assert.deepEqual(await forkliftProcessor.processEvent(fkEvent),{fulfilled:false});
   assert.equal(await forkliftProcessor.deliverOnce(),'sent');assert.equal(fkEmails.length,1);
   assert.match(fkEmails[0].text,/https:\/\/example\.invalid\/claim#/);
   fkChargeData.amount_refunded=2900;fkChargeData.refunded=true;
   assert.deepEqual(await forkliftProcessor.processEvent({id:'evt_refund_'+fkProcessorId,type:'charge.refunded',livemode:false,data:{object:{id:fkCharge}}}),{changed:true,status:'refunded'});
  }finally{await client.query('RESET ROLE');}
  const {rows:[fkEvidence]}=await client.query("SELECT p.status,e.revoked_at,p.checkout_revision FROM payment_orders p JOIN course_entitlements e USING(employer_id,request_id) WHERE p.request_id=$1",[forkliftRequest]);
  assert.equal(fkEvidence.status,'refunded');assert.ok(fkEvidence.revoked_at);assert.equal(fkEvidence.checkout_revision,forkliftRelease);
  const checkoutEvidence=(await client.query("SELECT p.status,e.revoked_at,d.sent_at,octet_length(d.encrypted_payload) AS payload_bytes FROM payment_orders p JOIN course_entitlements e USING(employer_id,request_id) JOIN delivery_outbox d ON d.employer_id=e.employer_id AND d.entitlement_id=e.id WHERE p.request_id=$1",[checkoutRequest])).rows;
  assert.equal(checkoutEvidence.length,1);assert.equal(checkoutEvidence[0].status,'refunded');assert.ok(checkoutEvidence[0].revoked_at);assert.ok(checkoutEvidence[0].sent_at);assert.equal(checkoutEvidence[0].payload_bytes,0);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM payment_events WHERE employer_id=$1',[checkoutTenant.id])).rows[0].n,4);
  const billOrder=async(tenant,name,course,status,hasPaidEvent,hasRefundEvent)=>{
   const requestId=await billRequest(tenant,name,course),paid=status!=='pending',key=randomUUID();
   const {rows:[order]}=await client.query(`INSERT INTO payment_orders(employer_id,request_id,amount_minor,currency,status,created_at,paid_at,stripe_session_id,stripe_payment_intent_id)
    VALUES($1,$2,25000,'usd',$3,now()-interval '3 hours',CASE WHEN $4::boolean THEN now()-interval '2 hours' END,$5,$6) RETURNING id,paid_at`,
    [tenant.id,requestId,status,paid,'cs_test_'+key,paid?'pi_'+key:null]);
   if(hasPaidEvent)await client.query("INSERT INTO payment_events(employer_id,event_id,order_id,event_type,processed_at) VALUES($1,$2,$3,'checkout.session.completed',$4::timestamptz-interval '1 minute')",[tenant.id,'evt_'+randomUUID(),order.id,order.paid_at]);
   if(hasRefundEvent)await client.query("INSERT INTO payment_events(employer_id,event_id,order_id,event_type,processed_at) VALUES($1,$2,$3,'charge.refunded',now()-interval '1 hour')",[tenant.id,'evt_'+randomUUID(),order.id]);
   return order.id;
  };
  const pendingOrder=await billOrder(billA,'Pending','ground','pending',false,false);
  const paidOrder=await billOrder(billA,'Confirmed','ground','paid',true,false);
  const refundOrder=await billOrder(billA,'Refunded','air','refunded',true,true);
  const reviewOrder=await billOrder(billA,'Partial','sea','review',true,true);
  const unconfirmedOrder=await billOrder(billA,'Unverified','forklift','paid',false,false);
  const requestOnly=await billRequest(billA,'RequestOnly','ground');
  const otherOrder=await billOrder(billB,'Other','ground','paid',true,false);
  await client.query('SET ROLE hazmat_runtime');
  try{
   const billing=contactService({connect:async()=>({query:client.query.bind(client),release(){}})});
   const all=await billing.listPurchases(billA.token);
   assert.equal(all.total,5);
   assert.deepEqual(Object.fromEntries(all.orders.map(o=>[o.id,o.status])),{[pendingOrder]:'pending',[paidOrder]:'paid',[refundOrder]:'refunded',[reviewOrder]:'review',[unconfirmedOrder]:'review'});
   assert.ok(!JSON.stringify(all).includes('private@example.invalid'));assert.ok(!JSON.stringify(all).includes('cs_test_'));assert.ok(!JSON.stringify(all).includes('pi_'));assert.ok(!JSON.stringify(all).includes('evt_'));
   assert.equal(all.orders.find(o=>o.id===unconfirmedOrder).paidAt,null);
   assert.equal(all.orders.find(o=>o.id===reviewOrder).refundRecordedAt,null);
   assert.equal(all.orders.find(o=>o.id===pendingOrder).paidAt,null);
   assert.equal((await billing.listPurchases(billA.token,{status:'review'})).total,2);
   assert.equal((await billing.listPurchases(billA.token,{course:'air',status:'refunded'})).orders[0].id,refundOrder);
   assert.equal((await billing.listPurchases(billA.token,{search:' Confirmed '})).orders[0].id,paidOrder);
   assert.equal((await billing.listPurchases(billA.token,{search:pendingOrder})).orders[0].id,pendingOrder);
   assert.equal((await billing.listPurchases(billA.token,{search:'RequestOnly'})).total,0);
   assert.equal((await billing.listPurchases(billA.token,{limit:1,offset:10})).orders.length,0);
   assert.equal((await billing.listPurchases(billB.token)).orders[0].id,otherOrder);
   const receipt=(await billing.getPurchaseOrder(billA.token,{id:paidOrder})).order;
   assert.equal(receipt.company,'Billing alpha');assert.equal(receipt.amountMinor,25000);assert.ok(receipt.paidAt);
   assert.ok((await billing.getPurchaseOrder(billA.token,{id:refundOrder})).order.refundRecordedAt);
   await assert.rejects(billing.getPurchaseOrder(billA.token,{id:otherOrder}),{code:'PURCHASE_ORDER_NOT_FOUND'});
   await assert.rejects(billing.getPurchaseOrder(billA.token,{id:requestOnly}),{code:'PURCHASE_ORDER_NOT_FOUND'});
   await assert.rejects(billing.listPurchases(billA.token,{tenant:billB.id}),{code:'INVALID_PURCHASE_FILTER'});
   assert.equal((await client.query('SELECT * FROM payment_orders')).rowCount,0);
   await client.query('BEGIN');await client.query("SELECT set_config('app.employer_id',$1,true)",[billB.id]);
   assert.equal((await client.query('SELECT * FROM payment_orders WHERE id=$1',[paidOrder])).rowCount,0);
   assert.equal((await client.query('SELECT * FROM payment_events WHERE order_id=$1',[paidOrder])).rowCount,0);
   await client.query('ROLLBACK');
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
  // Phase 6F/G closeout — versioned company display name and scoped permanent contact deletion.
  const settingsTenant=async(label)=>{
   const {rows:[e]}=await client.query('INSERT INTO employers(name) VALUES($1) RETURNING id',['Settings '+label]);
   const {rows:[actor]}=await client.query("INSERT INTO accounts(email,password_hash,verified_at) VALUES($1,'fixture',now()) RETURNING id",['settings-'+label.toLowerCase()+'@example.invalid']);
   await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES($1,$2)',[e.id,actor.id]);
   const token=randomBytes(32).toString('hex');
   const digest=createHash('sha256').update(token).digest();
   await client.query("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[digest,actor.id]);
   return {id:e.id,actor:actor.id,token,digest};
  };
  const settingsA=await settingsTenant('Alpha'),settingsB=await settingsTenant('Beta');
  await client.query("INSERT INTO employee_contacts(employer_id,first_name,last_name) VALUES($1,'One','Fixture'),($1,'Two','Fixture'),($2,'Other','Fixture')",[settingsA.id,settingsB.id]);
  const {rows:[settingsRequest]}=await client.query("INSERT INTO enrollment_requests(employer_id,request_key,learner_first,learner_last,learner_email,course_key) VALUES($1,$2,'One','Fixture','learner@example.invalid','ground') RETURNING id",[settingsA.id,randomUUID()]);
  await client.query("INSERT INTO payment_orders(employer_id,request_id,amount_minor,currency) VALUES($1,$2,25000,'usd')",[settingsA.id,settingsRequest.id]);
  await client.query("INSERT INTO training_enrollments(employer_id,learner_name,course_key) VALUES($1,'One Fixture','ground')",[settingsA.id]);
  const {rows:[settingsContact]}=await client.query("SELECT id FROM employee_contacts WHERE employer_id=$1 AND first_name='One'",[settingsA.id]);
  const externalId=randomUUID();
  await client.query(`INSERT INTO external_training_records(employer_id,id,source_contact_id,source_contact_version,learner_first,learner_last,course_key,course_title,scope_description,provider_name,provider_address,materials_reference,evidence_reference,completed_on,completion_precision,recorded_by)
   VALUES($1,$2,$3,1,'One','Fixture','ground','Fixture course','Fixture scope','Provider','Address','Materials','Evidence','2026-01-01','day',$4)`,[settingsA.id,externalId,settingsContact.id,settingsA.actor]);
  await client.query('SET ROLE hazmat_runtime');
  try{
   const settings=contactService({connect:async()=>({query:client.query.bind(client),release(){}})});
   assert.deepEqual(await settings.getCompanyProfile(settingsA.token),{company:'Settings Alpha',version:'1',email:'settings-alpha@example.invalid'});
   // emails were derived from the stored account, not a caller-supplied profile.
   assert.equal((await settings.getCompanyProfile(settingsB.token)).company,'Settings Beta');
   assert.equal((await settings.contactDeletionPreview(settingsA.token)).count,2);
   assert.equal((await settings.contactDeletionPreview(settingsB.token)).count,1);
   await assert.rejects(client.query("UPDATE employers SET name='Forbidden' WHERE id=$1",[settingsB.id]),{code:'42501'});
   await assert.rejects(settings.deleteAll(settingsA.token,'DELETE',2),{code:'REAUTH_REQUIRED'});
   await assert.rejects(settings.updateCompanyProfile(settingsA.token,{company:'Renamed',version:'1'}),{code:'REAUTH_REQUIRED'});
   const noSession=await client.query('SELECT outcome FROM public.update_employer_company_profile($1,1,$2)',[randomBytes(32),'Forbidden']);
   assert.equal(noSession.rows[0].outcome,'UNAUTHENTICATED');
   const noRecent=await client.query('SELECT outcome FROM public.update_employer_company_profile($1,1,$2)',[settingsB.digest,'Forbidden']);
   assert.equal(noRecent.rows[0].outcome,'REAUTH_REQUIRED');
   await client.query('UPDATE sessions SET reauthenticated_at=now() WHERE token_hash=$1',[settingsA.digest]);
   assert.deepEqual(await settings.updateCompanyProfile(settingsA.token,{company:'Settings Alpha',version:'1'}),{company:'Settings Alpha',version:'1'});
   assert.deepEqual(await settings.updateCompanyProfile(settingsA.token,{company:'  Renamed   Alpha  ',version:'1'}),{company:'Renamed Alpha',version:'2'});
   await assert.rejects(settings.updateCompanyProfile(settingsA.token,{company:'Never overwritten',version:'1'}),{code:'PROFILE_CONFLICT'});
   assert.equal((await settings.getCompanyProfile(settingsB.token)).company,'Settings Beta');
   assert.deepEqual(await settings.getCompanyProfile(settingsA.token),{company:'Renamed Alpha',version:'2',email:'settings-alpha@example.invalid'});
   await assert.rejects(settings.deleteAll(settingsA.token,'DELETE',1),{code:'CONTACT_CONFLICT'});
   assert.equal((await settings.contactDeletionPreview(settingsA.token)).count,2);
   assert.deepEqual(await settings.deleteAll(settingsA.token,'DELETE',2),{deleted:2});
   assert.equal((await settings.contactDeletionPreview(settingsA.token)).count,0);
   assert.equal((await settings.contactDeletionPreview(settingsB.token)).count,1);
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[settingsA.id]);
   assert.equal((await client.query('SELECT * FROM enrollment_requests WHERE id=$1',[settingsRequest.id])).rowCount,1);
   assert.equal((await client.query('SELECT * FROM payment_orders WHERE request_id=$1',[settingsRequest.id])).rowCount,1);
   assert.equal((await client.query('SELECT * FROM training_enrollments WHERE employer_id=$1',[settingsA.id])).rowCount,1);
   assert.equal((await client.query('SELECT * FROM external_training_records WHERE id=$1',[externalId])).rowCount,1);
   await client.query('ROLLBACK');
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
  const settingsAudit=(await client.query("SELECT event_type,affected_count,actor_id FROM employer_audit_events WHERE employer_id=$1 ORDER BY occurred_at,id",[settingsA.id])).rows;
  assert.deepEqual(settingsAudit.sort((x,y)=>x.event_type.localeCompare(y.event_type)),[
   {event_type:'company.profile_changed',affected_count:1,actor_id:settingsA.actor},
   {event_type:'contacts.deleted_all',affected_count:2,actor_id:settingsA.actor}]);
  assert.equal((await client.query('SELECT * FROM account_email_outbox WHERE sent_at IS NOT NULL AND encrypted_payload=decode(repeat(\'00\',30),\'hex\')')).rowCount,1);
  // Phase 8D: authenticate as each actual restricted login. SET ROLE on
  // an administrator's session is not acceptable production evidence.
  const preflightPool={connect:async()=>({query:client.query.bind(client),release(){}})};
  await client.query('SET ROLE hazmat_runtime');
  try{await assert.rejects(verifyReleaseDatabase(preflightPool,'hazmat_runtime',learningRevision,{requireTls:false}),/preflight failed/);}
  finally{await client.query('RESET ROLE');}
  for(const role of ['hazmat_runtime','hazmat_payments']){
   const password=randomBytes(32).toString('hex');
   // Role and password are fixed allowlisted names and generated hex values
   // in this disposable database only.
   await client.query("ALTER ROLE "+role+" LOGIN PASSWORD '"+password+"'");
   const url=new URL(connectionString);url.username=role;url.password=password;
   const restricted=new Client({connectionString:url.href,ssl:false});
   await restricted.connect();
   try{
    const restrictedPool={connect:async()=>({query:restricted.query.bind(restricted),release(){}})};
    const verify=()=>verifyReleaseDatabase(restrictedPool,role,learningRevision,{requireTls:false});
    assert.equal(await verify(),true);
    await assert.rejects(verifyReleaseDatabase(restrictedPool,role,learningRevision),/preflight failed/); // CI DB has no TLS
    async function rejectDrift(change,undo){
     await client.query(change);
     try{await assert.rejects(verify(),/preflight failed/,change);}
     finally{await client.query(undo);}
     assert.equal(await verify(),true);
    }
    if(role==='hazmat_runtime'){
     await rejectDrift('GRANT UPDATE ON public.platform_training_records TO hazmat_runtime','REVOKE UPDATE ON public.platform_training_records FROM hazmat_runtime');
     await rejectDrift('GRANT SELECT ON public.student_final_attempts TO hazmat_runtime','REVOKE SELECT ON public.student_final_attempts FROM hazmat_runtime');
     await rejectDrift('GRANT TRUNCATE ON public.employee_contacts TO hazmat_runtime','REVOKE TRUNCATE ON public.employee_contacts FROM hazmat_runtime');
     await rejectDrift('ALTER TABLE public.forklift_training_scopes NO FORCE ROW LEVEL SECURITY','ALTER TABLE public.forklift_training_scopes FORCE ROW LEVEL SECURITY');
     await rejectDrift('CREATE POLICY accidental_allow_all ON public.forklift_training_scopes USING (true)','DROP POLICY accidental_allow_all ON public.forklift_training_scopes');
     await rejectDrift('ALTER POLICY contact_tenant ON public.employee_contacts USING (true)',"ALTER POLICY contact_tenant ON public.employee_contacts USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)");
     await rejectDrift('GRANT EXECUTE ON FUNCTION public.student_certificate_snapshot(uuid,uuid) TO hazmat_runtime','REVOKE EXECUTE ON FUNCTION public.student_certificate_snapshot(uuid,uuid) FROM hazmat_runtime');
     await rejectDrift('GRANT EXECUTE ON FUNCTION public.lookup_checkout_attempt(uuid) TO PUBLIC','REVOKE EXECUTE ON FUNCTION public.lookup_checkout_attempt(uuid) FROM PUBLIC');
    }else{
     await assert.rejects(verifyReleaseDatabase(restrictedPool,role,wrongRevision,{requireTls:false}),/preflight failed/);
     await assert.rejects(restricted.query("SELECT public.purge_expired_operational_data()"),{code:'42501'});
     await rejectDrift('REVOKE SELECT(password_login_enabled) ON public.accounts FROM hazmat_payments','GRANT SELECT(password_login_enabled) ON public.accounts TO hazmat_payments');
     await rejectDrift('GRANT SELECT(password_hash) ON public.accounts TO hazmat_payments','REVOKE SELECT(password_hash) ON public.accounts FROM hazmat_payments');
     await rejectDrift('GRANT DELETE ON public.payment_orders TO hazmat_payments','REVOKE DELETE ON public.payment_orders FROM hazmat_payments');
     await rejectDrift('GRANT SELECT ON public.account_email_outbox TO hazmat_payments','REVOKE SELECT ON public.account_email_outbox FROM hazmat_payments');
    }
   }finally{await restricted.end();}
  }
  const expiredEmployer=randomBytes(32),activeEmployer=randomBytes(32),expiredStudent=randomBytes(32),activeStudent=randomBytes(32),expiredAction=randomBytes(32),activeAction=randomBytes(32);
  await client.query("INSERT INTO sessions(token_hash,account_id,created_at,last_seen_at,expires_at) VALUES($1,$3,now()-interval '20 minutes',now()-interval '16 minutes',now()+interval '1 hour'),($2,$3,now(),now(),now()+interval '1 hour')",[expiredEmployer,activeEmployer,settingsA.actor]);
  await client.query("INSERT INTO student_sessions(token_hash,account_id,last_seen_at,expires_at) VALUES($1,$3,now()-interval '16 minutes',now()+interval '1 hour'),($2,$3,now(),now()+interval '1 hour')",[expiredStudent,activeStudent,studentId]);
  await client.query("INSERT INTO account_action_tokens(token_hash,account_id,purpose,created_at,expires_at) VALUES($1,$3,'reset_password',now()-interval '2 hours',now()-interval '1 hour'),($2,$3,'reset_password',now(),now()+interval '1 hour')",[expiredAction,activeAction,settingsA.actor]);
  await client.query("INSERT INTO account_email_outbox(token_hash,encrypted_payload) VALUES($1,$3),($2,$3)",[expiredAction,activeAction,randomBytes(40)]);
  const expiredReview=randomUUID(),activeReview=randomUUID();
  await client.query("INSERT INTO employee_import_reviews(employer_id,review_id,actor_id,payload_digest,snapshot_digest,addition_count,skipped_count,require_same_name,require_new_department,created_at,expires_at) VALUES($1,$2,$4,$5,$6,1,0,false,false,now()-interval '1 hour',now()-interval '1 minute'),($1,$3,$4,$5,$6,1,0,false,false,now(),now()+interval '10 minutes')",[settingsA.id,expiredReview,activeReview,settingsA.actor,randomBytes(32),randomBytes(32)]);
  const inactiveJob=(await client.query("INSERT INTO delivery_outbox(employer_id,entitlement_id,kind,encrypted_payload) VALUES($1,$2,'course_invitation',$3) RETURNING id",[studentTenant.id,expiredInvite.grant,randomBytes(40)])).rows[0].id;
  const beforeCounts=(await client.query("SELECT (SELECT count(*) FROM course_entitlements)::int AS grants,(SELECT count(*) FROM payment_orders)::int AS orders,(SELECT count(*) FROM platform_training_records)::int AS progress,(SELECT count(*) FROM course_completion_certificates)::int AS certificates,(SELECT count(*) FROM employee_contacts)::int AS contacts")).rows[0];
  await client.query('SET ROLE hazmat_runtime');
  try{
   const counts=(await client.query('SELECT public.purge_expired_operational_data() AS counts')).rows[0].counts;
   for(const key of ['employerSessions','studentSessions','accountActions','importReviews','invitationTokens','invitationsCleared'])assert.ok(counts[key]>=1,key);
   assert.deepEqual((await client.query('SELECT public.purge_expired_operational_data() AS counts')).rows[0].counts,{employerSessions:0,studentSessions:0,accountActions:0,importReviews:0,invitationTokens:0,invitationsCleared:0});
  }finally{await client.query('RESET ROLE');}
  for(const [table,expired,active] of [['sessions',expiredEmployer,activeEmployer],['student_sessions',expiredStudent,activeStudent],['account_action_tokens',expiredAction,activeAction],['account_email_outbox',expiredAction,activeAction]]){
   const rows=(await client.query('SELECT token_hash FROM '+table+' WHERE token_hash IN ($1,$2)',[expired,active])).rows;
   assert.equal(rows.length,1);assert.deepEqual(rows[0].token_hash,active);
  }
  assert.deepEqual((await client.query('SELECT review_id FROM employee_import_reviews WHERE review_id IN ($1,$2)',[expiredReview,activeReview])).rows,[{review_id:activeReview}]);
  assert.equal((await client.query('SELECT token_hash FROM course_access_tokens WHERE token_hash=$1',[expiredInvite.token])).rowCount,0);
  assert.equal((await client.query('SELECT token_hash FROM course_access_tokens WHERE token_hash=$1',[foreignInvite.token])).rowCount,1);
  const cleared=(await client.query('SELECT failed_at,octet_length(encrypted_payload) AS bytes FROM delivery_outbox WHERE id=$1',[inactiveJob])).rows[0];
  assert.ok(cleared.failed_at);assert.equal(cleared.bytes,0);
  assert.deepEqual((await client.query("SELECT (SELECT count(*) FROM course_entitlements)::int AS grants,(SELECT count(*) FROM payment_orders)::int AS orders,(SELECT count(*) FROM platform_training_records)::int AS progress,(SELECT count(*) FROM course_completion_certificates)::int AS certificates,(SELECT count(*) FROM employee_contacts)::int AS contacts")).rows[0],beforeCounts);

 }finally{await client.end();}
});



