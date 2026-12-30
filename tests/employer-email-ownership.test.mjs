import test from 'node:test';
import assert from 'node:assert/strict';
import {registrationProofCookie,readRegistrationProof} from '../src/auth/employer-registration-proof.mjs';
import {employerApi} from '../src/employer/api.mjs';
const origin='https://example.com';
function request(handler,path,input,cookie){
 return new Promise((resolve,reject)=>{
  const req={socket:{remoteAddress:'192.0.2.1'},url:'/api/employer/'+path,method:'POST',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{})},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(input));}};
  const headers={};let status;
  const res={setHeader(k,v){headers[k]=v;},writeHead(code,h){status=code;Object.assign(headers,h);return this;},end(raw){resolve({status,headers,body:JSON.parse(raw)});}};
  handler(req,res).catch(reject);
 });
}
test('employer verification routes fail closed and registration never signs the user in',async()=>{
 const config={AUTH_RATE_LIMIT_KEY:'b'.repeat(64),EMPLOYER_TRUSTED_PROXY_IPS:'',ACCOUNT_EMAIL_KEY:'a'.repeat(64),RESEND_API_KEY:'fixture',ACCOUNT_EMAIL_FROM:'fixture@example.com',EMPLOYER_EMAIL_VERIFICATION_REQUIRED:'false'};
 const previous=Object.fromEntries(Object.keys(config).map(k=>[k,process.env[k]]));
 const statements=[];let deny=false,reset=true,outcome=null;const id='11111111-1111-4111-8111-111111111111';
 const client={async query(sql,params){statements.push([sql,params]);return {rows:[{id:sql.includes('employers')?'company':id}],rowCount:1};},release(){}};
 const pool={connect:async()=>client,async query(sql,params){statements.push([sql,params]);if(sql.includes('claim_auth_attempt'))return {rows:[{retry_after:deny?30:0}]};if(sql.includes('verify_employer_email_session'))return {rows:[{outcome}]};if(sql.includes('redeem_employer_password_reset'))return {rows:[{ok:reset}]};if(sql.startsWith('SELECT id,email FROM accounts'))return {rows:params[0]==='owner@example.com'?[{id:'owner',email:params[0]}]:[]};if(sql.includes('queue_account_email'))return {rows:[{ok:true}]};return {rows:[]};}};
 const registration={email:'owner@example.com',company:'Fixture company',password:'a fixture registration password'};
 try{
  Object.assign(process.env,config);delete process.env.RESEND_API_KEY;
  const unavailable=await employerApi(pool,origin);
  assert.equal((await request(unavailable,'register',registration)).status,503);
  assert.equal((await request(unavailable,'resend-verification',{email:registration.email})).status,503);
  assert.equal(statements.length,0);
  process.env.RESEND_API_KEY=config.RESEND_API_KEY;
  const handler=await employerApi(pool,origin);
  const created=await request(handler,'register',registration);
  assert.equal(created.status,202);
  assert.deepEqual(created.body,{verificationRequired:true});
  assert.match(created.headers['Set-Cookie'],/^__Host-hazmat_employer_registration=/);
  assert.doesNotMatch(created.headers['Set-Cookie'],/__Host-hazmat_session=/);
  const registrationCookie=created.headers['Set-Cookie'].split(';')[0];
  assert.equal(statements.some(([sql])=>sql.includes('INSERT INTO sessions')),false);
  assert.equal(statements.some(([sql])=>sql.includes('INSERT INTO accounts')&&sql.includes('verified_at')),false);
  const known=await request(handler,'resend-verification',{email:registration.email});
  const unknown=await request(handler,'resend-verification',{email:'unknown@example.com'});
  assert.deepEqual(known,unknown);
  assert.equal(known.status,202);
  assert.equal(statements.filter(([sql])=>sql.includes('queue_account_email')).length,2);
  assert.ok(statements.filter(([sql])=>sql.startsWith('SELECT id,email FROM accounts')).every(([sql])=>sql.includes('employer_owners')));
  const verificationPayload={token:'a'.repeat(64)};
  assert.equal((await request(handler,'verify-email',verificationPayload)).status,400);
  assert.equal((await request(handler,'verify-email',{...verificationPayload,password:registration.password})).status,400);
  outcome='verified';
  const verified=await request(handler,'verify-email',verificationPayload,registrationCookie);
  assert.deepEqual(verified.body,{verified:true,authenticated:true});
  assert.match(verified.headers['Set-Cookie'][0],/^__Host-hazmat_session=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax/);
  assert.match(verified.headers['Set-Cookie'][1],/Max-Age=0/);
  assert.equal(statements.filter(([sql])=>sql.includes('verify_employer_email_session')).at(-1)[1][2],id);
  outcome='password_setup_required';
  const crossDevice=await request(handler,'verify-email',verificationPayload);
  assert.equal(crossDevice.body.authenticated,true);
  assert.equal(statements.filter(([sql])=>sql.includes('verify_employer_email_session')).at(-1)[1][2],null);
  outcome=null;
  assert.equal((await request(handler,'verify-email',verificationPayload)).status,400);
  assert.equal((await request(handler,'resend-verification',{email:registration.email,other:'x'})).status,400);
  const knownReset=await request(handler,'request-password-reset',{email:registration.email});
  const unknownReset=await request(handler,'request-password-reset',{email:'unknown@example.com'});
  assert.deepEqual(knownReset,unknownReset);assert.deepEqual(knownReset.body,{requested:true});
  assert.equal((await request(handler,'request-password-reset',{email:registration.email,other:'x'})).status,400);
  const payload={token:'a'.repeat(64),password:'a new fixture password'};
  assert.equal((await request(handler,'reset-password',{...payload,other:'x'})).status,400);
  const completed=await request(handler,'reset-password',payload);
  assert.deepEqual(completed.body,{reset:true});assert.match(completed.headers['Set-Cookie'],/Max-Age=0/);
  reset=false;assert.equal((await request(handler,'reset-password',payload)).status,400);
  deny=true;const limited=await request(handler,'request-password-reset',{email:registration.email});
  assert.equal(limited.status,429);assert.equal(limited.headers['Retry-After'],'30');
  assert.ok(statements.filter(([sql])=>sql.includes('claim_auth_attempt')).every(([,params])=>params[1].length===32));
 }finally{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

test('registration proof is authenticated, expiring, nonduplicative and not an auth session',()=>{
 const key='a'.repeat(64),id='11111111-1111-4111-8111-111111111111',now=Date.now();
 const cookie=registrationProofCookie(id,key,now).split(';')[0];
 assert.equal(readRegistrationProof(cookie,key,now),id);
 assert.equal(readRegistrationProof(cookie,'b'.repeat(64),now),null);
 assert.equal(readRegistrationProof(cookie,key,now+86400000),null);
 assert.equal(readRegistrationProof(cookie+'; '+cookie,key,now),null);
 assert.equal(readRegistrationProof(cookie.replace(id,'22222222-2222-4222-8222-222222222222'),key,now),null);
 assert.notEqual(readRegistrationProof(registrationProofCookie(undefined,key,now).split(';')[0],key,now),id);
});
