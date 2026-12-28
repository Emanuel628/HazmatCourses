import test from 'node:test';
import assert from 'node:assert/strict';
import {contactInput,contactService} from '../src/employer/contacts.mjs';
import {externalTrainingInput} from '../src/employer/external-training.mjs';
import {employerApi} from '../src/employer/api.mjs';
import {isCalendarDate} from '../src/employer/renewal-planning.mjs';
// HTTP contract fixtures supply the same shared limiter dependency as production.
// Only the database result is simulated; the real claim logic remains active.
const fixtureRateEnv={AUTH_RATE_LIMIT_KEY:'a'.repeat(64)};
function fixtureEmployerApi(pool,origin){
 return employerApi({...pool,async query(sql,params){
  if(sql==='SELECT public.claim_auth_attempt($1,$2) AS retry_after'){
   assert.equal(params[0],'workspace');assert.equal(params[1].length,32);
   return {rows:[{retry_after:0}]};
  }
  return pool.query(sql,params);
 }},origin,null,fixtureRateEnv);
}
test('contact allowlist and normalization',()=>{
 assert.deepEqual(contactInput({first:' María ',last:'de la Cruz',email:'TEST@example.com'}),['María','de la Cruz','test@example.com',null,null]);
 for(const input of [{first:'A',last:'B',salary:100},{first:'',last:'B'},{first:'A',last:'B',email:'bad'},{first:'A\nB',last:'C'}])assert.throws(()=>contactInput(input),/INVALID_CONTACT/);
});
test('scope is derived from session and stale updates roll back',async()=>{
 const calls=[];let authenticated=true;
 const client={async query(sql,params){calls.push([sql,params]);if(sql.includes('FROM sessions'))return authenticated?{rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]}:{rowCount:0,rows:[]};if(sql.startsWith('INSERT INTO employee_contacts'))return {rowCount:1,rows:[{id:'fixture'}]};if(sql.startsWith('UPDATE employee_contacts'))return {rowCount:0,rows:[]};return {rows:[]}},release(broken){calls.push(['release',broken])}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64);
 assert.deepEqual(await service.create(token,{first:'A',last:'B'}),{id:'fixture'});
 assert.equal(calls[1][1][0].length,32);
 assert.deepEqual(calls[2][1],['tenant']);
 assert.equal(calls[4][1][0],'tenant');
 assert.deepEqual(calls[5][1],['tenant','actor','contacts.created',1]);
 await assert.rejects(service.update(token,'00000000-0000-4000-8000-000000000001','1',{first:'A',last:'B'}),/CONTACT_CONFLICT/);
 assert.equal(calls.at(-2)[0],'ROLLBACK');
 authenticated=false;
 await assert.rejects(service.create(token,{first:'A',last:'B'}),/UNAUTHENTICATED/);
 assert.equal(calls.at(-2)[0],'ROLLBACK');
});

test('bulk deletion rolls back partial matches and requires recent authentication',async()=>{
 const calls=[];let recent=false;
 const client={async query(sql,params){calls.push([sql,params]);if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor',recent_auth:recent}]};if(sql.startsWith('DELETE FROM employee_contacts'))return {rowCount:1,rows:[]};return {rows:[],rowCount:0}},release(){}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64);
 await assert.rejects(service.deleteSelected(token,[{id:'00000000-0000-4000-8000-000000000001',version:'1'},{id:'00000000-0000-4000-8000-000000000002',version:'1'}]),/CONTACT_CONFLICT/);
 assert.equal(calls.at(-1)[0],'ROLLBACK');
 await assert.rejects(service.deleteAll(token,'DELETE',1),/REAUTH_REQUIRED/);
 recent=true;
 assert.deepEqual(await service.deleteAll(token,'DELETE',1),{deleted:1});
 assert.equal(calls.at(-1)[0],'COMMIT');
 await assert.rejects(service.importContacts(token,[{first:'A',last:'B',location:'Forbidden'}]),/INVALID_IMPORT/);
});

test('enrollment request never grants paid access and retries reuse the request',async()=>{
 let saved;const calls=[];
 const client={async query(sql,params){calls.push(sql);if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};if(sql.startsWith('SELECT id,learner_first'))return {rowCount:saved?1:0,rows:saved?[saved]:[]};if(sql.startsWith('INSERT INTO enrollment_requests')){saved={id:'request',learner_first:params[2],learner_last:params[3],learner_email:params[4],course_key:params[5]};return {rowCount:1,rows:[saved]}}return {rows:[]}},release(){}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64),input={first:'A',last:'B',email:'a@example.com',course:'ground',requestKey:'00000000-0000-4000-8000-000000000001',resolution:{action:'skip'}};
 assert.deepEqual(await service.requestEnrollment(token,input),{id:'request',paymentRequired:true});
 assert.deepEqual(await service.requestEnrollment(token,input),{id:'request',paymentRequired:true});
 await assert.rejects(service.requestEnrollment(token,{...input,first:'C'}),/REQUEST_CONFLICT/);
 assert.equal(calls.filter(s=>s.startsWith('INSERT INTO enrollment_requests')).length,1);
 assert.equal(calls.some(s=>s.includes('INSERT INTO training_enrollments')),false);
 assert.equal(calls.some(s=>/^(INSERT INTO|UPDATE) employee_contacts/.test(s)),false);
});

test('enrollment contact decisions are explicit, scoped and safe to retry',async()=>{
 const calls=[];let saved=null,duplicate=false,matched=true;
 const id='00000000-0000-4000-8000-000000000001',contact={id,version:'3',first_name:'Alex',last_name:'Sample',email:'old@example.com',department:'Safety',location:'Site A'};
 const client={async query(sql,params){calls.push([sql,params]);
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.startsWith('SELECT id,first_name'))return {rows:[contact]};
  if(sql.startsWith('SELECT id,learner_first'))return {rowCount:saved?1:0,rows:saved?[saved]:[]};
  if(sql.startsWith('SELECT 1 FROM employee_contacts'))return {rowCount:sql.includes('AND id=$2')?(matched?1:0):(duplicate?1:0)};
  if(sql.startsWith('UPDATE employee_contacts'))return {rowCount:matched?1:0};
  if(sql.startsWith('INSERT INTO enrollment_requests')){saved={id:'request',learner_first:params[2],learner_last:params[3],learner_email:params[4],course_key:params[5]};return {rowCount:1,rows:[saved]};}
  return {rows:[]};
 },release(){}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64),input={first:' Alex ',last:'Sample',email:'NEW@example.com',department:'Warehouse',course:'ground',requestKey:id};
 assert.deepEqual(await service.enrollmentMatch(token,{first:' Alex ',last:'Sample',email:'old@example.com'}),{exact:contact,matches:[]});
 assert.deepEqual(await service.enrollmentMatch(token,{first:'Alex',last:'Sample',email:'new@example.com'}),{exact:null,matches:[contact]});
 assert.deepEqual(calls.find(([sql])=>sql.startsWith('SELECT id,first_name'))[1],['tenant','Alex','Sample','old@example.com']);
 await assert.rejects(service.requestEnrollment(token,input),/INVALID_ENROLLMENT/);
 await assert.rejects(service.requestEnrollment(token,{...input,resolution:{action:'save',id}}),/INVALID_ENROLLMENT/);
 duplicate=true;
 await assert.rejects(service.requestEnrollment(token,{...input,resolution:{action:'save'}}),/CONTACT_CONFLICT/);
 duplicate=false;matched=false;
 await assert.rejects(service.requestEnrollment(token,{...input,resolution:{action:'update',id,version:'3'}}),/CONTACT_CONFLICT/);
 assert.equal(calls.at(-1)[0],'ROLLBACK');
 matched=true;
 const update={...input,resolution:{action:'update',id,version:'3'}};
 await service.requestEnrollment(token,update);
 await service.requestEnrollment(token,update);
 const updates=calls.filter(([sql])=>sql.startsWith('UPDATE employee_contacts'));
 assert.equal(updates.length,2); // one rejected, one successful, no repeated mutation
 assert.match(updates.at(-1)[0],/WHERE employer_id=\$1 AND id=\$2 AND version=\$3 AND lower\(first_name\)/);
 assert.deepEqual(updates.at(-1)[1],['tenant',id,'3','Alex','Sample','new@example.com','Warehouse']);
 assert.equal(calls.filter(([sql])=>sql.startsWith('INSERT INTO enrollment_requests')).length,1);
});

test('directory filter choices are scoped to the authenticated employer',async()=>{
 const calls=[];const client={async query(sql,params){if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};if(sql.startsWith('SELECT DISTINCT')){calls.push([sql,params]);return {rows:sql.includes('DISTINCT department')?[{department:'Safety'}]:[{location:'Site A'}]};}return {rows:[]};},release(){}};
 const service=contactService({connect:async()=>client});
 assert.deepEqual(await service.departments('a'.repeat(64)),{departments:['Safety'],locations:['Site A']});
 assert.equal(calls.length,2);for(const [sql,params] of calls){assert.match(sql,/WHERE employer_id=\$1/);assert.deepEqual(params,['tenant']);}
});

test('overview is an employer-scoped snapshot of requests and actual access grants',async()=>{
 const renewals={asOf:'2026-12-25',past:0,today:0,future:1,review:0,next:[{employee:'Example Learner',course:'ground',dueOn:'2026-12-26',state:'future',daysRemaining:1}]};
 const external={total:2,past:0,today:1,future:0,review:1};
 const calls=[],recent=[{employee:'Example Learner',course:'ground',requestedAt:'2026-12-25T12:00:00Z',access:'granted'}];
 const client={async query(sql,params){calls.push([sql,params]);
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.startsWith('WITH request_access'))return {rows:[{contacts:'4',courses:[{course:'ground',requests:3,granted:1,unissued:1,revoked:1}],training:{started:1,completed:1,unknown:1},renewals,external,recent}]};
  return {rows:[]};
 },release(){}};
 const service=contactService({connect:async()=>client});
 const result=await service.overview('a'.repeat(64));
 assert.deepEqual(result,{contacts:4,totals:{requests:3,granted:1,unissued:1,revoked:1},courses:[
  {course:'ground',requests:3,granted:1,unissued:1,revoked:1},
  {course:'air',requests:0,granted:0,unissued:0,revoked:0},
  {course:'sea',requests:0,granted:0,unissued:0,revoked:0}
 ],training:{started:1,completed:1,unknown:1},renewals,external,recent});
 const [sql,params]=calls.find(([s])=>s.startsWith('WITH request_access'));
 assert.deepEqual(params,['tenant']);
 assert.match(sql,/a\.employer_id=r\.employer_id AND a\.request_id=r\.id/);
 assert.match(sql,/WHERE r\.employer_id=\$1/);
 assert.match(sql,/employee_contacts WHERE employer_id=\$1/);
 assert.match(sql,/LIMIT 5/);
 assert.doesNotMatch(sql,/learner_email|payment_reference|token_hash/);
 assert.equal(calls.some(([s])=>s.includes('pg_advisory_xact_lock')),false);
 assert.equal(calls.at(-1)[0],'COMMIT');
 await assert.rejects(service.overview('invalid'),/UNAUTHENTICATED/);
});

test('training matrix uses bounded tenant-derived snapshot matching and validates filters',async()=>{
 const calls=[],employees=[{first:'Alex',last:'Sample',email:'alex@example.com',department:'Safety',location:'Site A',inDirectory:true,courses:{ground:{access:'granted',requestedAt:'2026-12-25T12:00:00Z',progress:null,renewal:null}},otherRequests:0}];
 const client={async query(sql,params){calls.push([sql,params]);
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.startsWith('WITH request_rows'))return {rows:[{total:'1',employees}]};
  return {rows:[]};
 },release(){}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64);
 assert.deepEqual(await service.trainingMatrix(token,{search:' Alex ',department:'Safety',location:'Site A',course:'ground',access:'granted',limit:25,offset:0}),{total:1,employees});
 const [sql,params]=calls.find(([s])=>s.startsWith('WITH request_rows'));
 assert.deepEqual(params,['tenant','Alex','Safety','Site A','ground','granted',25,0,'','','']);
 assert.match(sql,/a\.employer_id=r\.employer_id AND a\.request_id=r\.id/);
 assert.match(sql,/FROM employee_contacts WHERE employer_id=\$1/);
 assert.match(sql,/c\.first_key=s\.first_key AND c\.last_key=s\.last_key AND c\.email_key=s\.email_key/);
 assert.match(sql,/r\.first_key=p\.first_key AND r\.last_key=p\.last_key AND r\.email_key=p\.email_key/);
 assert.match(sql,/LIMIT \$7 OFFSET \$8/);
 assert.match(sql,/t\.employer_id=a\.employer_id AND t\.entitlement_id=a\.id/);
 await service.trainingMatrix(token,{course:'ground',learning:'completed'});
 assert.deepEqual(calls.filter(([s])=>s.startsWith('WITH request_rows')).at(-1)[1],['tenant','',null,null,'ground','',25,0,'completed','','']);
 await service.trainingMatrix(token,{course:'ground',renewal:'future',through:'2027-02-28'});
 assert.deepEqual(calls.filter(([s])=>s.startsWith('WITH request_rows')).at(-1)[1],['tenant','',null,null,'ground','',25,0,'','future','2027-02-28']);
 assert.match(sql,/r\.due_on<=nullif\(\$11,''\)::date/);
 assert.doesNotMatch(sql,/payment_reference|token_hash/);
 assert.equal(calls.some(([s])=>s.includes('pg_advisory_xact_lock')),false);
 for(const input of [{course:'invalid'},{access:'completed'},{learning:'invalid'},{renewal:'invalid'},{through:'2027-02-29'},{through:'2026-12-25 OR 1=1'},{limit:51},{offset:-1},{search:'a\nb'}])await assert.rejects(service.trainingMatrix(token,input),/INVALID_FILTER|INVALID_CONTACT/);
 await assert.rejects(service.trainingMatrix('invalid'),/UNAUTHENTICATED/);
});

test('manual contact writes reject exact name and email duplicates without merging people',async()=>{
 const calls=[];let duplicate=true;
 const client={async query(sql,params){calls.push([sql,params]);if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};if(sql.startsWith('SELECT 1 FROM employee_contacts'))return {rowCount:duplicate?1:0,rows:[]};if(sql.startsWith('INSERT INTO employee_contacts')||sql.startsWith('UPDATE employee_contacts'))return {rowCount:1,rows:[{id:'fixture'}]};return {rows:[]};},release(){}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64),input={first:'Alex',last:'Sample',email:'A@example.com'},id='00000000-0000-4000-8000-000000000001';
 await assert.rejects(service.create(token,input),/CONTACT_CONFLICT/);
 assert.equal(calls.at(-1)[0],'ROLLBACK');
 assert.equal(calls.some(([sql])=>sql.startsWith('INSERT INTO employee_contacts')),false);
 await assert.rejects(service.update(token,id,'1',input),/CONTACT_CONFLICT/);
 assert.deepEqual(calls.filter(([sql])=>sql.startsWith('SELECT 1 FROM employee_contacts')).at(-1)[1],['tenant','Alex','Sample','a@example.com',id]);
 duplicate=false;
 assert.deepEqual(await service.update(token,id,'1',input),{id:'fixture'});
 duplicate=true;
 assert.deepEqual(await service.create(token,{first:'Alex',last:'Sample'}),{id:'fixture'});
});




test('renewal through date validation rejects impossible and ambiguous dates',()=>{
 for(const valid of ['2024-02-29','2026-12-26','2027-01-01','9999-12-31'])assert.equal(isCalendarDate(valid),true);
 for(const invalid of ['0000-01-01','2025-02-29','2026-04-31','2026-13-01','26/12/2026','2026-1-1','2026-12-26T00:00:00Z',null,42])assert.equal(isCalendarDate(invalid),false);
});


const externalFixture={id:'00000000-0000-4000-8000-000000000101',contactId:'00000000-0000-4000-8000-000000000102',contactVersion:'1',
 course:'air',title:'Air training',scope:'Documented function assessment',provider:'External provider',providerAddress:'Provider business address',materials:'Materials version 1',
 evidence:'Evidence reference 123',completedOn:'2024-02',reviewOn:'2026-02-28',reviewBasis:'Documented employer review policy',reviewed:true};
test('external record validates date precision, provenance, mode, and review attestation',()=>{
 assert.equal(externalTrainingInput(externalFixture).completedOn,'2024-02');
 assert.equal(externalTrainingInput({...externalFixture,course:'ground',completedOn:'2024-02-29'}).completedOn,'2024-02-29');
 assert.equal(externalTrainingInput({...externalFixture,reviewOn:'',reviewBasis:''}).reviewOn,null);
 for(const patch of [{reviewed:false},{course:'sea'},{completedOn:'2024-13'},{completedOn:'2025-02-29'},{completedOn:'0000-02'},{reviewOn:'2024-01-31'},{reviewBasis:''},{providerAddress:''},{evidence:' '},{scope:'x'.repeat(501)},{contactVersion:1},{employerId:'forbidden'},{certificate:'fake'}])assert.throws(()=>externalTrainingInput({...externalFixture,...patch}),{code:'INVALID_EXTERNAL_RECORD'});
});
test('external write binds exact version and actor, and retries do not duplicate',async()=>{
 let stored=null;const calls=[];
 const client={async query(sql,params){calls.push([sql,params]);if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.startsWith('SELECT r.id,'))return {rowCount:stored?1:0,rows:stored?[stored]:[]};
  if(sql.startsWith('SELECT (CURRENT_TIMESTAMP'))return {rows:[{today:'2026-12-26'}]};
  if(sql.startsWith('SELECT 1 FROM employee_contacts'))return {rowCount:1,rows:[{}]};
  if(sql.startsWith('INSERT INTO external_training_records')){stored=externalTrainingInput(externalFixture);return {rowCount:1,rows:[{id:stored.id}]};}
  return {rows:[]};
 },release(){}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64);
 assert.deepEqual(await service.createExternal(token,externalFixture),{id:externalFixture.id});
 assert.deepEqual(await service.createExternal(token,externalFixture),{id:externalFixture.id});
 await assert.rejects(service.createExternal(token,{...externalFixture,title:'Conflicting title'}),{code:'EXTERNAL_RECORD_CONFLICT'});
 const inserts=calls.filter(([sql])=>sql.startsWith('INSERT INTO external_training_records'));
 assert.equal(inserts.length,1);assert.equal(inserts[0][1][0],'tenant');assert.equal(inserts[0][1].at(-1),'actor');assert.equal(inserts[0][1][11],'2024-02-01');assert.equal(inserts[0][1][12],'month');
 assert.match(inserts[0][0],/WHERE employer_id=\$1 AND id=\$3 AND version=\$4/);
 assert.equal(calls.at(-1)[0],'ROLLBACK');
 assert.equal(calls.some(([sql])=>sql.startsWith('INSERT INTO platform_training_records')),false);
 await assert.rejects(service.listExternal(token,{contact:'not-a-uuid'}),{code:'INVALID_FILTER'});
 await assert.rejects(service.withdrawExternal(token,{id:externalFixture.id,confirm:false}),{code:'INVALID_EXTERNAL_RECORD'});
});

import {noticePreferenceInput,renewalDeliveryConfigured} from '../src/employer/notice-preferences.mjs';
test('renewal notice authorization is explicit and deployment availability is not consent',()=>{
 const env={EMPLOYER_BACKEND_ENABLED:'true',RENEWAL_NOTICES_ENABLED:'true',ACCOUNT_EMAIL_KEY:'a'.repeat(64),RESEND_API_KEY:'fixture',ACCOUNT_EMAIL_FROM:'fixture'};
 assert.equal(renewalDeliveryConfigured(env),true);
 for(const patch of [{RENEWAL_NOTICES_ENABLED:'false'},{EMPLOYER_BACKEND_ENABLED:'false'},{EMPLOYER_EMAIL_VERIFICATION_REQUIRED:'false'},{ACCOUNT_EMAIL_KEY:'invalid'},{RESEND_API_KEY:''},{ACCOUNT_EMAIL_FROM:''}])
  assert.equal(renewalDeliveryConfigured({...env,...patch}),false);
 const input={enabled:true,includeOverdue:false,version:'0'};
 assert.deepEqual(noticePreferenceInput(input),input);
 for(const bad of [{...input,employerId:'another'},{...input,enabled:'true'},{...input,includeOverdue:undefined},{...input,version:0},{...input,version:'01'},{...input,enabled:false,includeOverdue:true}])
  assert.throws(()=>noticePreferenceInput(bad),/INVALID_NOTICE_PREFERENCE/);
});

import {bulkEnrollmentInput} from '../src/employer/bulk-enrollment.mjs';
test('bulk enrollment validates an explicit bounded and unique selection',()=>{
 const row={id:'00000000-0000-4000-8000-000000000001',version:'1',requestKey:'00000000-0000-4000-8000-000000000002',first:' Ada ',last:'Sample',email:'ADA@example.invalid',saveEmail:false};
 const other={...row,id:'00000000-0000-4000-8000-000000000003',requestKey:'00000000-0000-4000-8000-000000000004',email:'other@example.invalid'};
 const input={course:'ground',targets:[row,other]};
 assert.equal(bulkEnrollmentInput(input,contactInput).targets[0].first,'Ada');
 assert.equal(bulkEnrollmentInput(input,contactInput).targets[0].email,'ada@example.invalid');
 for(const bad of [{...input,employerId:'forged'},{...input,course:'sea'},{...input,targets:[]},{...input,targets:Array(51).fill(row)},
  {...input,targets:[row,{...other,id:row.id}]},{...input,targets:[row,{...other,requestKey:row.requestKey}]},{...input,targets:[row,{...other,email:row.email}]},
  {...input,targets:[{...row,version:'0'}]},{...input,targets:[{...row,saveEmail:'yes'}]},{...input,targets:[{...row,email:''}]},{...input,targets:[{...row,paymentRequired:false}]}])
  assert.throws(()=>bulkEnrollmentInput(bad,contactInput),/INVALID_BULK_ENROLLMENT|INVALID_CONTACT/);
});

test('predictive contacts use bounded literal normalized prefixes and authenticate empty searches',async()=>{
 const calls=[];
 const client={async query(sql,params){
  calls.push([sql,params]);
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.includes('FROM employee_contacts'))return {rows:[{id:'matching-contact'}]};
  return {rows:[]};
 },release(){}};
 const service=contactService({connect:async()=>client}),token='a'.repeat(64);
 assert.deepEqual(await service.suggest(token,'  María  ','  de  la  '),{contacts:[{id:'matching-contact'}]});
 const query=calls.find(([sql])=>sql.includes('FROM employee_contacts'));
 assert.deepEqual(query[1],['tenant','María','de la']);
 assert.match(query[0],/employer_id=\$1 AND strpos\(lower\(first_name\),lower\(\$2\)\)=1 AND strpos\(lower\(last_name\),lower\(\$3\)\)=1/);
 assert.match(query[0],/LIMIT 12/);
 calls.length=0;
 assert.deepEqual(await service.suggest(token,'',''),{contacts:[]});
 assert.ok(calls.some(([sql])=>sql.includes('FROM sessions')));
 assert.ok(!calls.some(([sql])=>sql.includes('FROM employee_contacts')));
 await assert.rejects(service.suggest('invalid','',''),{code:'UNAUTHENTICATED'});
 await assert.rejects(service.suggest(token,'A'.repeat(81),''),{code:'INVALID_CONTACT'});
});

test('employee import review binds exact snapshot and retries only its confirmed receipt',async()=>{
 const calls=[],records=new Map();let matchDigest='empty',insertCount=0,partial=false;
 const token='a'.repeat(64),otherToken='b'.repeat(64);
 const client={async query(sql,params){
  calls.push([sql,params]);
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:currentToken===token?'tenant':'other',account_id:currentToken===token?'actor':'other-actor'}]};
  if(sql.startsWith('WITH incoming AS')){
   const values=JSON.parse(params[1]);return {rows:values.map(({idx})=>({idx,match_digest:matchDigest,duplicate:false,possible_update:false,batch_duplicate:false,same_name:false,new_department:false}))};
  }
  if(sql.startsWith('SELECT count(*) AS total FROM employee_import_reviews'))return {rows:[{total:records.size}]};
  if(sql.startsWith('INSERT INTO employee_import_reviews')){
   const [tenant,id,actor,payload_digest,snapshot_digest,addition_count,skipped_count,require_same_name,require_new_department]=params;
   records.set(id,{tenant,actor,payload_digest,snapshot_digest,addition_count,skipped_count,require_same_name,require_new_department,committed_at:null});return {rowCount:1};
  }
  if(sql.startsWith('SELECT payload_digest')){
   const row=records.get(params[2]);return row&&row.tenant===params[0]&&row.actor===params[1]?{rowCount:1,rows:[row]}:{rowCount:0,rows:[]};
  }
  if(sql.startsWith('INSERT INTO employee_contacts')){insertCount++;return {rowCount:partial?0:JSON.parse(params[1]).length};}
  if(sql.startsWith('UPDATE employee_import_reviews')){records.get(params[2]).committed_at=new Date();return {rowCount:1};}
  return {rows:[],rowCount:0};
 },release(){}};
 let currentToken=token;
 const service=contactService({connect:async()=>client});
 const items=[{first:' Åda ',last:'Example',email:'ADA@example.com',department:''},{first:'Second',last:'Example'}],approval={allowSameNames:false,allowNewDepartments:false};
 const preview=await service.previewImport(token,items);
 assert.deepEqual(preview.rows,[{kind:'new',newDepartment:false},{kind:'new',newDepartment:false}]);assert.equal(insertCount,0);
 assert.equal(calls.some(([sql])=>sql.includes('INSERT INTO employer_audit_events')),false);
 assert.ok(!JSON.stringify(records.get(preview.reviewId)).includes('ADA@example.com'));
 await assert.rejects(service.importContacts(token,items,approval),/INVALID_IMPORT/);
 await assert.rejects(service.importContacts(token,[...items].reverse(),approval,preview.reviewId),/IMPORT_REVIEW_CONFLICT/);
 await assert.rejects(service.importContacts(token,items,{...approval,allowSameNames:true},preview.reviewId),/IMPORT_REVIEW_CONFLICT/);
 currentToken=otherToken;await assert.rejects(service.importContacts(otherToken,items,approval,preview.reviewId),/IMPORT_REVIEW_EXPIRED/);currentToken=token;
 matchDigest='changed';await assert.rejects(service.importContacts(token,items,approval,preview.reviewId),/IMPORT_REVIEW_CONFLICT/);
 assert.equal(insertCount,0);
 matchDigest='empty';partial=true;await assert.rejects(service.importContacts(token,items,approval,preview.reviewId),/IMPORT_REVIEW_CONFLICT/);
 assert.equal(calls.at(-1)[0],'ROLLBACK');assert.equal(records.get(preview.reviewId).committed_at,null);
 partial=false;
 const receipt={reviewId:preview.reviewId,added:2,duplicates:0};
 assert.deepEqual(await service.importContacts(token,items,approval,preview.reviewId),receipt);
 matchDigest='changed';assert.deepEqual(await service.importContacts(token,items,approval,preview.reviewId),receipt);
 assert.equal(insertCount,2);
 assert.equal(calls.filter(([sql])=>sql.includes('INSERT INTO employer_audit_events')).length,1);
 const inserts=calls.filter(([sql])=>sql.startsWith('INSERT INTO employee_contacts'));
 assert.deepEqual(JSON.parse(inserts.at(-1)[1][1]),[{first:'Åda',last:'Example',email:'ada@example.com',department:null},{first:'Second',last:'Example',email:null,department:null}]);
});

test('import preview and commit reject uncorrected controls, oversized fields and extra data before database access',async()=>{
 let connects=0;
 const service=contactService({connect:async()=>{connects++;throw Error('Unexpected database access');}});
 const token='a'.repeat(64),reviewId='00000000-0000-4000-8000-000000000001';
 const base={first:'Anne',last:'Sample',email:'anne@example.invalid',department:'Safety'};
 const approval={allowSameNames:false,allowNewDepartments:false};
 for(const invalid of [
  {...base,first:'Anne\nMarie'},
  {...base,last:'Sample\tName'},
  {...base,email:'anne@example.invalid\t'},
  {...base,department:'\tSafety'},
  {...base,first:'X'.repeat(81)},
  {...base,department:'X'.repeat(81)},
  {...base,location:'PRIVATE-LOCATION'},
  {...base,employeeId:'PRIVATE-ID'},
  {...base,originalName:'PRIVATE-NAME'}
 ]){
  const code=Object.keys(invalid).some(key=>!Object.hasOwn(base,key))?'INVALID_IMPORT':'INVALID_CONTACT';
  await assert.rejects(service.previewImport(token,[invalid]),{code});
  await assert.rejects(service.importContacts(token,[invalid],approval,reviewId),{code});
 }
 assert.equal(connects,0);
});

test('training record retrieval uses only scoped completed or employer-reviewed evidence and validates filters',async()=>{
 const calls=[],recordId='00000000-0000-4000-8000-000000000501',token='a'.repeat(64);
 const summary={id:recordId,first:'Alex',last:'Fixture',email:'alex@example.invalid',source:'platform',course:'ground',completedOn:'2026-12-26',withdrawn:false};
 const client={async query(sql,params){
  calls.push([sql,params]);
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.startsWith('WITH record_rows'))return {rows:[{total:'1',records:[summary]}]};
  if(sql.startsWith('WITH selected'))return params[1]===recordId?{rowCount:1,rows:[{record:{...summary,details:{revision:'fixture',evidence:'ref'}},retrievedAt:new Date('2026-12-27T00:00:00Z')}]}:{rowCount:0,rows:[]};
  return {rows:[],rowCount:0};
 },release(){}};
 const service=contactService({connect:async()=>client});
 assert.deepEqual(await service.listTrainingRecords(token,{search:' Alex ',course:'ground',source:'platform',status:'active'}),{total:1,records:[summary]});
 const [sql,params]=calls.find(([q])=>q.startsWith('WITH record_rows'));
 assert.deepEqual(params,['tenant','Alex','ground','platform','active',25,0]);
 assert.match(sql,/t\.completed_at IS NOT NULL/);
 assert.match(sql,/external_training_withdrawals/);
 assert.match(sql,/WHERE t\.employer_id=\$1/);
 assert.match(sql,/WHERE r\.employer_id=\$1/);
 assert.doesNotMatch(sql,/payment_reference|learner_account_id|employee_contacts/);
 assert.equal((await service.getTrainingRecord(token,{source:'platform',id:recordId})).record.id,recordId);
 const [detail,detailParams]=calls.find(([q])=>q.startsWith('WITH selected'));
 assert.deepEqual(detailParams,['tenant',recordId]);
 assert.match(detail,/t\.completed_at IS NOT NULL/);
 assert.match(detail,/r\.id=\$2::uuid/);
 await assert.rejects(service.getTrainingRecord(token,{source:'platform',id:'00000000-0000-4000-8000-000000000502'}),{code:'TRAINING_RECORD_NOT_FOUND'});
 const before=calls.length;
 for(const filter of [{search:'A\nB'},{course:'other'},{source:'certificate'},{status:'invalid'},{limit:51},{offset:-1}])await assert.rejects(service.listTrainingRecords(token,filter),{code:'INVALID_FILTER'});
 await assert.rejects(service.getTrainingRecord(token,{source:'certificate',id:recordId}),{code:'INVALID_FILTER'});
 await assert.rejects(service.getTrainingRecord(token,{source:'external',id:'invalid'}),{code:'INVALID_FILTER'});
 assert.equal(calls.length,before);
 assert.ok(!calls.some(([q])=>/pg_advisory_xact_lock|INSERT INTO|UPDATE |DELETE FROM/.test(q)));
});

test('filtered evidence CSV uses one bounded scoped snapshot, excludes private routing data and neutralizes formulas',async()=>{
 const token='a'.repeat(64),at='2026-12-27T12:00:00Z',calls=[];
 const platform={first:'=1+1',last:'Doe, "Jr"',source:'platform',course:'ground',completedOn:'2026-12-26',withdrawn:false,details:{revision:'fixture-revision',evidence:'  \t@SUM(1,2)',startedAt:'2026-12-26T01:00:00Z',completedAt:'2026-12-26T02:00:00Z',recordedAt:'2026-12-26T03:00:00Z',correct:8,total:10,access:'revoked'}};
 const external={first:'Alex',last:'Sample',source:'external',course:'air',completedOn:'2024-02',withdrawn:true,details:{title:'Air training',scope:'Scope',provider:'＋1',providerAddress:'Example address',materials:'Materials reference',evidence:'ref, "quoted"',reviewOn:null,reviewBasis:null,recordedAt:'2026-12-26T01:00:00Z',withdrawnAt:'2026-12-26T03:00:00Z'}};
 let records=[platform,external],authorized=true;
 const client={async query(sql,params){calls.push([sql,params]);if(sql.includes('FROM sessions'))return authorized?{rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]}:{rowCount:0,rows:[]};if(sql.startsWith('WITH record_rows'))return {rows:[{records,retrievedAt:at}]};return {rows:[],rowCount:0};},release(){}};
 const service=contactService({connect:async()=>client});
 const result=await service.exportTrainingRecords(token,{search:' Alex ',course:'air',source:'external',status:'all'});
 assert.equal(result.count,2);assert.equal(result.retrievedAt,'2026-12-27T12:00:00.000Z');
 const [sql,params]=calls.find(([q])=>q.startsWith('WITH record_rows'));
 assert.deepEqual(params,['tenant','Alex','air','external','all',1001]);
 assert.match(sql,/t\.completed_at IS NOT NULL/);assert.match(sql,/WHERE t\.employer_id=\$1/);assert.match(sql,/WHERE r\.employer_id=\$1/);
 assert.match(sql,/ORDER BY sort_date DESC,source,id LIMIT \$6/);assert.match(sql,/external_training_withdrawals/);
 assert.doesNotMatch(sql,/payment_reference|learner_account_id|employee_contacts|'email',email|'id',id/);
 assert.ok(result.csv.startsWith('\ufeff"Employee first name","Employee last name",'));
 assert.ok(result.csv.includes('"\'=1+1","Doe, ""Jr"""'));
 assert.ok(result.csv.includes('"\'  \t@SUM(1,2)"'));assert.ok(result.csv.includes('"\'＋1"'));
 assert.ok(result.csv.includes('"ref, ""quoted"""'));assert.ok(result.csv.includes('"2024-02","Month"'));
 assert.ok(result.csv.includes('"Revoked — evidence retained"'));assert.ok(result.csv.includes('"Withdrawn — entered in error"'));
 assert.ok(result.csv.includes('correction history only'));assert.ok(result.csv.includes('employer certification and function-specific competency are not established'));
 assert.ok(result.csv.endsWith('\r\n'));assert.equal(result.csv.split('\r\n').length,4);
 assert.ok(!calls.some(([q])=>/pg_advisory_xact_lock|INSERT INTO|UPDATE |DELETE FROM/.test(q)));
 records=[];const empty=await service.exportTrainingRecords(token);assert.equal(empty.count,0);assert.equal(empty.csv.split('\r\n').length,2);
 records=Array(1000).fill(platform);assert.equal((await service.exportTrainingRecords(token)).count,1000);
 records=Array(1001).fill(platform);await assert.rejects(service.exportTrainingRecords(token),{code:'TRAINING_EXPORT_LIMIT'});assert.equal(calls.at(-1)[0],'ROLLBACK');
 const before=calls.length;
 for(const filter of [{offset:1},{limit:1},{tenant:'other'},{search:'A\nB'},{status:'other'},{source:'certificate'},{course:'other'}])await assert.rejects(service.exportTrainingRecords(token,filter),{code:'INVALID_FILTER'});
 assert.equal(calls.length,before);authorized=false;await assert.rejects(service.exportTrainingRecords(token),{code:'UNAUTHENTICATED'});
});


test('training evidence export HTTP contract requires authentication, exact filters and no-store',async()=>{
 const token='a'.repeat(64),cookie='__Host-hazmat_session='+token;let records=[],queries=0,authenticated=true;
 const client={async query(sql,params){
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.startsWith('WITH record_rows')){queries++;assert.deepEqual(params,['tenant','Alex','ground','platform','active',1001]);return {rows:[{records,retrievedAt:'2026-12-27T12:00:00Z'}]};}
  return {rows:[],rowCount:0};
 },release(){}};
 const pool={connect:async()=>client,query:async sql=>sql.startsWith('UPDATE sessions')?{rowCount:authenticated?1:0,rows:authenticated?[{account_id:'actor'}]:[]}:{rowCount:1,rows:[{name:'Fixture employer'}]}};
 const handle=await fixtureEmployerApi(pool,'https://example.invalid');
 async function get(query,headers={cookie}){
  let status,json,responseHeaders;
  await handle({url:'/api/employer/training-records/export'+query,method:'GET',headers},{writeHead(code,h){status=code;responseHeaders=h;return this;},end(body){json=JSON.parse(body);}});
  return {status,json,headers:responseHeaders};
 }
 assert.equal((await get('',{})).status,401);
 for(const q of ['?limit=25','?offset=1','?search=x&search=y','?employer_id=other','?status=','?course=invalid'])assert.equal((await get(q)).status,400);
 assert.equal(queries,0);
 const q='?search=Alex&course=ground&source=platform&status=active',ok=await get(q);
 assert.equal(ok.status,200);assert.equal(ok.json.count,0);assert.equal(ok.headers['Cache-Control'],'no-store');assert.match(ok.headers['Content-Type'],/^application\/json/);
 records=Array(1001).fill({});const tooLarge=await get(q);assert.deepEqual(tooLarge.json,{error:'TRAINING_EXPORT_LIMIT'});assert.equal(tooLarge.status,422);
 authenticated=false;assert.equal((await get(q)).status,401);assert.equal(queries,2);
});

test('employer verification binds source version, identity, tenant and immutable correction history',async()=>{
 const {trainingReviewInput,trainingVerificationService}=await import('../src/employer/training-verification.mjs');
 const {trainingEvidenceVersion}=await import('../src/employer/training-records.mjs');
 const recordId='00000000-0000-4000-8000-000000000601',evidenceId='00000000-0000-4000-8000-000000000602',reviewId='00000000-0000-4000-8000-000000000603';
 const record={id:recordId,source:'platform',first:'Fixture',last:'Employee',email:'fixture@example.invalid',course:'ground',completedOn:'2026-12-26',withdrawn:false,
  details:{revision:'rev',evidence:'source reference',recordedAt:'2026-12-26T12:01:00Z',startedAt:'2026-12-26T11:00:00Z',completedAt:'2026-12-26T12:00:00Z',correct:8,total:10,access:'revoked'}};
 const evidenceVersion=trainingEvidenceVersion(record),input={source:'platform',recordId,reviewId,evidenceVersion,confirmed:true,reviewerName:'  Fixture Reviewer  ',
  scope:'Job functions\n reviewed',provider:'Fixture trainer',providerAddress:'Fixture address',materials:'Materials reference',assessment:'Testing reference',modeBasis:'Function-specific evidence'};
 const normalized=trainingReviewInput(input);
 assert.equal(normalized.reviewerName,'Fixture Reviewer');assert.equal(normalized.scope,'Job functions reviewed');
 assert.equal(trainingEvidenceVersion({...record,details:{...record.details,access:'granted'}}),evidenceVersion);
 assert.notEqual(trainingEvidenceVersion({...record,details:{...record.details,evidence:'different'}}),evidenceVersion);
 for(const invalid of [{confirmed:false},{provider:''},{scope:'x'.repeat(601)},{assessment:'bad\u0000ref'},{source:['platform']},{tenant:'other'},{evidenceVersion:'wrong'},{reviewId:'bad'}])
  assert.throws(()=>trainingReviewInput({...input,...invalid}),{code:'INVALID_TRAINING_REVIEW'});
 let saved=null,sourceWithdrawn=false,authenticated=true,found=true;
 const queries=[],audits=[],scopes=[];
 const client={async query(sql,params){queries.push([sql,params]);
  if(sql.startsWith('WITH selected'))return found?{rowCount:1,rows:[{record:{...record,withdrawn:sourceWithdrawn},evidenceId}]}:{rowCount:0,rows:[]};
  if(sql.startsWith('WITH review_rows'))return {rows:[{total:saved?1:0,current:saved?.withdrawnAt===null?saved:null,history:saved?[saved]:[],retrievedAt:'2026-12-27T00:00:00Z'}]};
  if(sql.startsWith('SELECT id,platform_entitlement_id'))return saved?{rowCount:1,rows:[saved]}:{rowCount:0,rows:[]};
  if(sql.startsWith('SELECT 1 FROM training_record_reviews'))return {rowCount:saved?.withdrawnAt===null?1:0,rows:[]};
  if(sql.startsWith('INSERT INTO training_record_reviews')){
   assert.deepEqual(params,['tenant',reviewId,evidenceId,evidenceVersion,'ground','Fixture Employee','2026-12-26','source reference',normalized.reviewerName,normalized.scope,input.provider,input.providerAddress,input.materials,input.assessment,input.modeBasis,'actor']);
   saved={...normalized,id:reviewId,platformId:evidenceId,externalId:null,recordedBy:'actor',withdrawnBy:null,withdrawnAt:null,withdrawalReason:null};return {rowCount:1,rows:[saved]};
  }
  if(sql.startsWith('UPDATE training_record_reviews')){saved.withdrawnAt='2026-12-27T00:00:00Z';saved.withdrawalReason=params[4];saved.withdrawnBy=params[3];return {rowCount:1,rows:[saved]};}
  throw Error(sql);
 }};
 const service=trainingVerificationService(async(token,work,mutation=true)=>{scopes.push(mutation);if(!authenticated)throw Object.assign(Error('UNAUTHENTICATED'),{code:'UNAUTHENTICATED'});return work(client,'tenant',async(...args)=>audits.push(args),false,'actor');});
 assert.equal((await service.listTrainingReviews('token',{source:'platform',recordId})).total,0);assert.equal(scopes[0],false);
 await assert.rejects(service.recordTrainingReview('token',{...input,evidenceVersion:'0'.repeat(64)}),{code:'TRAINING_REVIEW_CONFLICT'});
 sourceWithdrawn=true;await assert.rejects(service.recordTrainingReview('token',input),{code:'TRAINING_REVIEW_CONFLICT'});sourceWithdrawn=false;
 assert.deepEqual(await service.recordTrainingReview('token',input),{id:reviewId,withdrawn:false});
 assert.deepEqual(await service.recordTrainingReview('token',input),{id:reviewId,withdrawn:false});
 await assert.rejects(service.recordTrainingReview('token',{...input,provider:'different'}),{code:'TRAINING_REVIEW_CONFLICT'});
 const withdraw={source:'platform',recordId,reviewId,reason:'Correcting documentation',confirmed:true};
 assert.deepEqual(await service.withdrawTrainingReview('token',withdraw),{id:reviewId,withdrawn:true});
 assert.deepEqual(await service.withdrawTrainingReview('token',withdraw),{id:reviewId,withdrawn:true});
 await assert.rejects(service.withdrawTrainingReview('token',{...withdraw,reason:'Changed'}),{code:'TRAINING_REVIEW_CONFLICT'});
 assert.deepEqual(await service.recordTrainingReview('token',input),{id:reviewId,withdrawn:true});
 assert.deepEqual(audits,[['training.review_recorded',1],['training.review_withdrawn',1]]);
 assert.equal(queries.filter(([sql])=>sql.startsWith('INSERT INTO training_record_reviews')).length,1);
 assert.equal(queries.filter(([sql])=>sql.startsWith('UPDATE training_record_reviews')).length,1);
 assert.ok(queries.filter(([sql])=>sql.includes('training_record_reviews')).every(([sql])=>sql.includes('employer_id')));
 assert.ok(!queries.some(([sql])=>/UPDATE platform_training_records|UPDATE external_training_records|DELETE FROM/.test(sql)));
 found=false;await assert.rejects(service.recordTrainingReview('token',input),{code:'TRAINING_RECORD_NOT_FOUND'});
 authenticated=false;await assert.rejects(service.listTrainingReviews('token',{source:'platform',recordId}),{code:'UNAUTHENTICATED'});
});

test('employer training review HTTP endpoint denies anonymous, cross-origin and unexpected fields',async()=>{
 const {trainingEvidenceVersion}=await import('../src/employer/training-records.mjs');
 const token='a'.repeat(64),cookie='__Host-hazmat_session='+token,origin='https://example.invalid';
 const id='00000000-0000-4000-8000-000000000701',reviewId='00000000-0000-4000-8000-000000000702',evidenceId='00000000-0000-4000-8000-000000000703';
 const record={id,source:'external',first:'Fixture',last:'Employee',email:null,course:'air',completedOn:'2024-02',withdrawn:false,
  details:{title:'Air fixture',scope:'Functions',provider:'Trainer',providerAddress:'Address',materials:'Materials',evidence:'Evidence',reviewOn:null,reviewBasis:null,recordedAt:'2026-12-26T12:00:00Z',withdrawnAt:null}};
 const evidenceVersion=trainingEvidenceVersion(record);let accesses=0,writes=0;
 const client={async query(sql,params){
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.startsWith('WITH selected')){accesses++;return {rowCount:1,rows:[{record,evidenceId}]};}
  if(sql.startsWith('WITH review_rows'))return {rows:[{total:0,current:null,history:[],retrievedAt:'2026-12-27T12:00:00Z'}]};
  if(sql.startsWith('SELECT id,platform_entitlement_id')||sql.startsWith('SELECT 1 FROM training_record_reviews'))return {rowCount:0,rows:[]};
  if(sql.startsWith('INSERT INTO training_record_reviews')){writes++;assert.equal(params[0],'tenant');assert.equal(params[2],evidenceId);assert.equal(params.at(-1),'actor');return {rowCount:1,rows:[{id:reviewId,withdrawnAt:null}]};}
  return {rowCount:0,rows:[]};
 },release(){}};
 const pool={connect:async()=>client,query:async sql=>sql.startsWith('UPDATE sessions')?{rowCount:1,rows:[{account_id:'actor'}]}:{rowCount:1,rows:[{name:'Fixture employer'}]}};
 const handle=await fixtureEmployerApi(pool,origin);
 async function call(method,path,headers,input){
  let code,json,responseHeaders;await handle({url:'/api/employer/training-reviews'+path,method,headers,async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(input));}},{writeHead(status,h){code=status;responseHeaders=h;return this;},end(body){json=JSON.parse(body);}});
  return {code,json,responseHeaders};
 }
 const query='?source=external&recordId='+id;
 assert.equal((await call('GET',query,{})).code,401);
 assert.equal((await call('GET',query+'&tenant=other',{cookie})).code,400);
 assert.equal((await call('GET',query+'&source=platform',{cookie})).code,400);
 assert.equal(accesses,0);
 const result=await call('GET',query,{cookie});assert.equal(result.code,200);assert.equal(result.json.evidenceVersion,evidenceVersion);assert.equal(result.responseHeaders['Cache-Control'],'no-store');
 const body={source:'external',recordId:id,reviewId,evidenceVersion,confirmed:true,reviewerName:'Reviewer',scope:'Function',provider:'Trainer',providerAddress:'Address',materials:'Materials',assessment:'Evidence',modeBasis:'Competency record'};
 const headers={cookie,origin,'content-type':'application/json'};
 assert.equal((await call('POST','',{...headers,origin:'https://other.invalid'},body)).code,403);
 assert.equal((await call('POST','',headers,{...body,employerId:'other'})).code,400);
 assert.equal(writes,0);
 assert.deepEqual((await call('POST','',headers,body)).json,{id:reviewId,withdrawn:false});
 assert.equal(writes,1);
});

test('course certificate read endpoint is authenticated, source-bound and has no employer issuance route',async()=>{
 const {trainingEvidenceVersion}=await import('../src/employer/training-records.mjs');
 const token='a'.repeat(64),cookie='__Host-hazmat_session='+token,origin='https://example.invalid';
 const recordId='00000000-0000-4000-8000-000000000801',evidenceId='00000000-0000-4000-8000-000000000802';
 const record={id:recordId,source:'platform',first:'Fixture',last:'Learner',email:'private@example.invalid',course:'ground',completedOn:'2026-12-25',withdrawn:false,
  details:{revision:'verified-revision',evidence:'fixture-evidence',startedAt:'2026-12-25T11:00:00Z',completedAt:'2026-12-25T12:00:00Z',recordedAt:'2026-12-25T12:01:00Z',correct:8,total:10,access:'revoked'}};
 const version=trainingEvidenceVersion(record);let queries=0,found=true;
 const client={async query(sql,params){
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.startsWith('WITH selected')){assert.deepEqual(params,['tenant',recordId]);assert.match(sql,/t\.completed_at IS NOT NULL/);return found?{rowCount:1,rows:[{record,evidenceId}]}:{rowCount:0,rows:[]};}
  if(sql.startsWith('WITH history')){queries++;assert.deepEqual(params,['tenant',evidenceId,version,0]);assert.match(sql,/WHERE employer_id=\$1 AND entitlement_id=\$2/);return {rows:[{total:0,current:null,history:[],retrievedAt:'2026-12-27T12:00:00Z'}]};}
  assert.doesNotMatch(sql,/pg_advisory_xact_lock|INSERT INTO course_completion_certificates|UPDATE course_completion_certificates|DELETE FROM course_completion_certificates/);
  return {rows:[],rowCount:0};
 },release(){}};
 const pool={connect:async()=>client,query:async sql=>sql.startsWith('UPDATE sessions')?{rowCount:1,rows:[{account_id:'actor'}]}:{rowCount:1,rows:[{name:'Fixture employer'}]}};
 const handle=await fixtureEmployerApi(pool,origin);
 async function call(method,path,headers,input={}){
  let status,json,responseHeaders;await handle({url:'/api/employer/training-certificates'+path,method,headers,async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(input));}},{writeHead(code,h){status=code;responseHeaders=h;return this;},end(body){json=JSON.parse(body);}});
  return {status,json,responseHeaders};
 }
 const q='?recordId='+recordId;
 assert.equal((await call('GET',q,{})).status,401);
 for(const query of ['',q+'&tenant=other',q+'&source=external',q+'&offset=-1',q+'&recordId='+recordId])assert.equal((await call('GET',query,{cookie})).status,400);
 assert.equal(queries,0);
 const ok=await call('GET',q,{cookie});
 assert.equal(ok.status,200);assert.equal(ok.responseHeaders['Cache-Control'],'no-store');assert.equal(ok.json.evidenceVersion,version);assert.equal(ok.json.total,0);
 assert.ok(!JSON.stringify(ok.json).includes('private@example.invalid'));assert.ok(!JSON.stringify(ok.json).includes(evidenceId));
 found=false;assert.equal((await call('GET',q,{cookie})).status,404);
 for(const path of ['', '/issue','/withdraw'])assert.equal((await call('POST',path,{cookie,origin,'content-type':'application/json'},{recordId})).status,404);
 assert.equal(queries,1);
});

test('trusted certificate contract requires approved releases and never accepts a caller-supplied learner or score',async()=>{
 const {courseCertificateIssuer}=await import('../src/employer/course-certificates.mjs');
 const {trainingEvidenceVersion}=await import('../src/employer/training-records.mjs');
 const recordId='00000000-0000-4000-8000-000000000811',evidenceId='00000000-0000-4000-8000-000000000812',requestId='00000000-0000-4000-8000-000000000813';
 const record={id:recordId,source:'platform',first:'Fixture',last:'Learner',email:null,course:'ground',completedOn:'2026-12-25',withdrawn:false,
  details:{revision:'approved-revision',evidence:'fixture-evidence',startedAt:'2026-12-25T11:00:00Z',completedAt:'2026-12-25T12:00:00Z',recordedAt:'2026-12-25T12:01:00Z',correct:8,total:10,access:'revoked'}};
 const input={recordId,requestId,evidenceVersion:trainingEvidenceVersion(record),supersedes:null,correctionReason:null};
 let existing=null,writes=0;
 const client={async query(sql,params){
  if(sql.startsWith('WITH selected'))return {rowCount:1,rows:[{record,evidenceId}]};
  if(sql.startsWith('SELECT reference,entitlement_id'))return {rows:existing?[existing]:[]};
  if(sql.startsWith('SELECT reference,withdrawn_at FROM'))return {rows:[]};
  if(sql.startsWith('INSERT INTO course_completion_certificates')){
   writes++;assert.equal(params[0],'tenant');assert.equal(params[1],evidenceId);
   assert.equal(params[4],input.evidenceVersion);assert.equal(params[6],'Fixture Learner');assert.equal(params[10],'Approved materials');
   assert.equal(params[11],'approved-revision');assert.equal(params[12],'approved-final');assert.deepEqual(params.slice(15,17),[8,10]);
   existing={reference:params[2],entitlement_id:evidenceId,version:params[4],supersedes:null,reason:null,withdrawnAt:null};
   return {rows:[{reference:existing.reference,withdrawnAt:null}]};
  }
  throw Error('Unexpected query '+sql);
 }};
 const scope=async(authority,work)=>{assert.equal(authority,'trusted-fixture');return work(client,'tenant');};
 await assert.rejects(courseCertificateIssuer(scope,[]).issue('trusted-fixture',input),{code:'CERTIFICATE_RELEASE_NOT_APPROVED'});
 const issuer=courseCertificateIssuer(scope,[{course:'ground',revision:'approved-revision',assessmentRevision:'approved-final',title:'Fixture course',provider:'Provider',providerAddress:'Address',materials:'Approved materials'}]);
 await assert.rejects(issuer.issue('trusted-fixture',{...input,employeeName:'Imposter'}),{code:'INVALID_CERTIFICATE'});
 await assert.rejects(issuer.issue('trusted-fixture',{...input,correct:10}),{code:'INVALID_CERTIFICATE'});
 await assert.rejects(issuer.issue('trusted-fixture',{...input,evidenceVersion:'0'.repeat(64)}),{code:'CERTIFICATE_CONFLICT'});
 const result=await issuer.issue('trusted-fixture',input);assert.equal(result.withdrawn,false);assert.equal(writes,1);
 assert.deepEqual(await issuer.issue('trusted-fixture',input),result);assert.equal(writes,1);
 await assert.rejects(issuer.issue('trusted-fixture',{...input,evidenceVersion:'0'.repeat(64)}),{code:'CERTIFICATE_CONFLICT'});
});
test('purchase history uses tenant-owned order/event evidence, bounded filters and no private processor identifiers',async()=>{
 const id='00000000-0000-4000-8000-000000001001',token='a'.repeat(64),at='2026-12-27T12:00:00Z';
 const order={id,employeeName:'Fixture Learner',course:'ground',amountMinor:25000,currency:'usd',status:'paid',createdAt:'2026-12-26T10:00:00Z',paidAt:'2026-12-26T11:00:00Z',refundRecordedAt:null};
 let found=true,queries=[],auth=true,rows=[order];
 const client={async query(sql,params){
  if(sql.includes('FROM sessions'))return auth?{rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]}:{rowCount:0,rows:[]};
  if(sql.startsWith('WITH event_proof')){
   queries.push([sql,params]);assert.match(sql,/FROM payment_events WHERE employer_id=\$1/);assert.match(sql,/WHERE p\.employer_id=\$1/);assert.match(sql,/r\.employer_id=p\.employer_id/);
   assert.match(sql,/checkout\.session\.completed/);assert.match(sql,/charge\.refunded/);assert.match(sql,/ELSE 'review'/);assert.doesNotMatch(sql,/'stripe_session_id'|'stripe_payment_intent_id'|'learner_email'|'request_id'/);
   if(sql.includes('matched AS'))return {rows:[{total:rows.length,orders:rows.slice(params[5],params[5]+params[4]),retrievedAt:at}]};
   return found?{rowCount:1,rows:[{order:{...order,company:'Employer'},retrievedAt:at}]}:{rowCount:0,rows:[]};
  }
  assert.doesNotMatch(sql,/pg_advisory_xact_lock|INSERT INTO|UPDATE |DELETE FROM/);
  return {rows:[],rowCount:0};
 },release(){}};
 const service=contactService({connect:async()=>client});
 assert.deepEqual(await service.listPurchases(token,{search:' Fixture ',course:'ground',status:'paid',limit:10,offset:0}),{total:1,orders:[order],retrievedAt:at});
 assert.deepEqual(queries[0][1],['tenant','Fixture','ground','paid',10,0]);
 assert.deepEqual((await service.getPurchaseOrder(token,{id})).order,{...order,company:'Employer'});
 assert.deepEqual(queries[1][1],['tenant',id]);
 assert.deepEqual(await service.listPurchases(token,{offset:99}),{total:1,orders:[],retrievedAt:at});
 const before=queries.length;
 for(const input of [{status:'complete'},{course:'unknown'},{search:'a\nb'},{offset:-1},{limit:101},{employerId:'other'}])await assert.rejects(service.listPurchases(token,input),{code:'INVALID_PURCHASE_FILTER'});
 for(const input of [{id:'invalid'},{id,employerId:'other'}])await assert.rejects(service.getPurchaseOrder(token,input),{code:'INVALID_PURCHASE_FILTER'});
 assert.equal(queries.length,before);
 found=false;await assert.rejects(service.getPurchaseOrder(token,{id}),{code:'PURCHASE_ORDER_NOT_FOUND'});
 auth=false;await assert.rejects(service.listPurchases(token),{code:'UNAUTHENTICATED'});
});

test('purchase history HTTP endpoints are authenticated, read-only, no-store and reject unrecognized filters',async()=>{
 const token='a'.repeat(64),cookie='__Host-hazmat_session='+token,origin='https://example.invalid',id='00000000-0000-4000-8000-000000001002';
 let count=0;
 const client={async query(sql,params){
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor'}]};
  if(sql.startsWith('WITH event_proof')){
   count++;if(sql.includes('matched AS')){assert.deepEqual(params,['tenant','','','',25,0]);return {rows:[{total:0,orders:[],retrievedAt:'2026-12-27T12:00:00Z'}]};}
   assert.deepEqual(params,['tenant',id]);return {rowCount:0,rows:[]};
  }
  return {rowCount:0,rows:[]};
 },release(){}};
 const pool={connect:async()=>client,query:async sql=>sql.startsWith('UPDATE sessions')?{rowCount:1,rows:[{account_id:'actor'}]}:{rowCount:1,rows:[{name:'Fixture employer'}]}};
 const handle=await fixtureEmployerApi(pool,origin);
 async function call(method,path,headers={cookie},input={}){
  let status,json,responseHeaders;
  await handle({method,url:'/api/employer/'+path,headers,async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(input));}},
   {writeHead(code,h){status=code;responseHeaders=h;return this;},end(body){json=JSON.parse(body);}});
  return {status,json,responseHeaders};
 }
 assert.equal((await call('GET','purchases',{})).status,401);
 assert.equal((await call('GET','purchase-order?id='+id,{})).status,401);
 for(const q of ['?tenant=other','?status=paid&status=review','?offset=-1','?limit=0','?course=invalid'])assert.equal((await call('GET','purchases'+q)).status,400);
 assert.equal((await call('GET','purchase-order?id='+id+'&id='+id)).status,400);
 assert.equal(count,0);
 const result=await call('GET','purchases');assert.equal(result.status,200);assert.equal(result.responseHeaders['Cache-Control'],'no-store');assert.equal(result.json.total,0);
 assert.equal((await call('GET','purchase-order?id='+id)).status,404);
 assert.equal((await call('POST','purchases',{cookie,origin,'content-type':'application/json'})).status,404);
 assert.equal((await call('POST','purchase-order',{cookie,origin,'content-type':'application/json'},{id})).status,404);
 assert.equal(count,2);
});

test('company profile reads exact authenticated owner, validates input and uses a recently reauthenticated versioned mutation',async()=>{
 const {companyProfileInput}=await import('../src/employer/company-profile.mjs');
 const token='a'.repeat(64),calls=[];let recent=false,auth=true,outcome='ok';
 const client={async query(sql,params){
  calls.push([sql,params]);
  if(sql.includes('FROM sessions'))return auth?{rowCount:1,rows:[{employer_id:'tenant',account_id:'actor',recent_auth:recent}]}:{rowCount:0,rows:[]};
  if(sql.startsWith('SELECT e.name AS company')){assert.deepEqual(params,['tenant','actor']);return {rowCount:1,rows:[{company:'Fixture Company',version:'1',email:'owner@example.invalid'}]};}
  if(sql.startsWith('SELECT outcome,company,version')){assert.equal(params[0].length,32);assert.equal(params[1],'1');assert.equal(params[2],'Updated Company');return {rowCount:1,rows:[{outcome,company:'Updated Company',version:'2'}]};}
  if(sql.startsWith('SELECT count(*) AS count')){assert.deepEqual(params,['tenant']);return {rows:[{count:'3'}]};}
  return {rows:[],rowCount:0};
 },release(){}};
 const service=contactService({connect:async()=>client});
 assert.deepEqual(companyProfileInput({company:'  Updated  Company ',version:'1'}),{company:'Updated Company',version:'1'});
 for(const input of [{company:'',version:'1'},{company:'a\nb',version:'1'},{company:'a'.repeat(121),version:'1'},{company:'A',version:'0'},{company:'A',version:1},{company:'A',version:'1',email:'other@example.invalid'},{company:'A',version:'1',employerId:'other'}])assert.throws(()=>companyProfileInput(input),/INVALID_PROFILE/);
 assert.deepEqual(await service.getCompanyProfile(token),{company:'Fixture Company',version:'1',email:'owner@example.invalid'});
 assert.deepEqual(await service.contactDeletionPreview(token),{count:3});
 assert.ok(!calls.some(([sql])=>sql.includes('pg_advisory_xact_lock')));
 const input={company:'Updated Company',version:'1'};
 await assert.rejects(service.updateCompanyProfile(token,input),{code:'REAUTH_REQUIRED'});
 assert.ok(!calls.some(([sql])=>sql.startsWith('SELECT outcome')));
 recent=true;assert.deepEqual(await service.updateCompanyProfile(token,input),{company:'Updated Company',version:'2'});
 outcome='PROFILE_CONFLICT';await assert.rejects(service.updateCompanyProfile(token,input),{code:'PROFILE_CONFLICT'});
 const count=calls.length;await assert.rejects(service.updateCompanyProfile(token,{...input,tenant:'other'}),{code:'INVALID_PROFILE'});assert.equal(calls.length,count);
 assert.ok(!calls.some(([sql])=>sql.startsWith('UPDATE employers')||sql.startsWith('UPDATE accounts')));
 auth=false;await assert.rejects(service.getCompanyProfile(token),{code:'UNAUTHENTICATED'});
});

test('settings HTTP contracts deny anonymous and foreign-origin requests, reject extra fields and remain no-store',async()=>{
 const token='a'.repeat(64),cookie='__Host-hazmat_session='+token,origin='https://example.invalid';let profileReads=0,profileWrites=0,previewReads=0,deleted=0;
 const client={async query(sql,params){
  if(sql.includes('FROM sessions'))return {rowCount:1,rows:[{employer_id:'tenant',account_id:'actor',recent_auth:true}]};
  if(sql.startsWith('SELECT e.name AS company')){profileReads++;return {rowCount:1,rows:[{company:'Fixture',version:'1',email:'owner@example.invalid'}]};}
  if(sql.startsWith('SELECT outcome,company,version')){profileWrites++;return {rowCount:1,rows:[{outcome:'ok',company:params[2],version:'2'}]};}
  if(sql.startsWith('SELECT count(*) AS count')){previewReads++;return {rows:[{count:'2'}]};}
  if(sql.startsWith('DELETE FROM employee_contacts')){deleted++;return {rowCount:2};}
  return {rowCount:0,rows:[]};
 },release(){}};
 const pool={connect:async()=>client,query:async sql=>sql.startsWith('UPDATE sessions')?{rowCount:1,rows:[{account_id:'actor'}]}:{rowCount:1,rows:[{name:'Fixture'}]}};
 const handle=await fixtureEmployerApi(pool,origin),headers={cookie,origin,'content-type':'application/json'};
 async function call(method,path,h=headers,input={}){
  let status,json,responseHeaders;
  await handle({method,url:'/api/employer/'+path,headers:h,async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(input));}},
   {writeHead(code,v){status=code;responseHeaders=v;return this;},end(body){json=JSON.parse(body);}});
  return {status,json,responseHeaders};
 }
 assert.equal((await call('GET','profile',{})).status,401);
 assert.equal((await call('GET','contact-deletion-preview',{})).status,401);
 assert.equal((await call('GET','profile?employerId=other')).status,400);
 assert.equal((await call('GET','contact-deletion-preview?tenant=other')).status,400);
 assert.equal((await call('POST','profile',{...headers,origin:'https://different.invalid'},{company:'Changed',version:'1'})).status,403);
 assert.equal((await call('POST','profile',headers,{company:'Changed',version:'1',email:'attacker@example.invalid'})).status,400);
 assert.equal((await call('POST','contacts/delete-all',headers,{confirmation:'DELETE',expectedCount:2,tenant:'other'})).status,400);
 assert.equal(profileReads+profileWrites+previewReads+deleted,0);
 const profile=await call('GET','profile');assert.equal(profile.status,200);assert.equal(profile.responseHeaders['Cache-Control'],'no-store');assert.deepEqual(profile.json,{company:'Fixture',version:'1',email:'owner@example.invalid'});
 assert.deepEqual((await call('POST','profile',headers,{company:'Changed',version:'1'})).json,{company:'Changed',version:'2'});
 assert.deepEqual((await call('GET','contact-deletion-preview')).json,{count:2});
 assert.deepEqual((await call('POST','contacts/delete-all',headers,{confirmation:'DELETE',expectedCount:2})).json,{deleted:2});
 assert.deepEqual([profileReads,profileWrites,previewReads,deleted],[1,1,1,1]);
});

test('authenticated employer mutations fail closed or return Retry-After when shared protection is unavailable or exhausted',async()=>{
 const origin='https://example.invalid',cookie='__Host-hazmat_session='+'a'.repeat(64);
 let bodyReads=0,claims=0,retry=37;
 const pool={async query(sql,params){
  if(sql.startsWith('UPDATE sessions'))return {rowCount:1,rows:[{account_id:'actor'}]};
  if(sql.includes('FROM sessions s JOIN accounts'))return {rowCount:1,rows:[{name:'Fixture'}]};
  if(sql==='SELECT public.claim_auth_attempt($1,$2) AS retry_after'){
   claims++;assert.equal(params[0],'workspace');assert.equal(params[1].length,32);
   if(retry===null)throw Error('Database unavailable');
   return {rows:[{retry_after:retry}]};
  }
  throw Error('Unexpected query');
 },async connect(){throw Error('Mutation must not start');}};
 async function post(handler){
  let status,json;const headers={};
  await handler({method:'POST',url:'/api/employer/profile',headers:{cookie,origin,'content-type':'application/json'},async *[Symbol.asyncIterator](){bodyReads++;yield Buffer.from('{}');}},
   {setHeader(k,v){headers[k]=v;},writeHead(code,h){status=code;Object.assign(headers,h);return this;},end(body){json=JSON.parse(body);}});
  return {status,json,headers};
 }
 const unconfigured=await employerApi(pool,origin,null,{});
 assert.equal((await post(unconfigured)).status,503);assert.equal(claims,0);
 const configured=await employerApi(pool,origin,null,fixtureRateEnv);
 const blocked=await post(configured);assert.equal(blocked.status,429);assert.equal(blocked.headers['Retry-After'],'37');assert.equal(blocked.json.error,'TRY_LATER');
 retry=null;assert.equal((await post(configured)).status,503);
 assert.equal(claims,2);assert.equal(bodyReads,0);
});
