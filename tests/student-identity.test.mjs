import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {studentAccess,studentApi,STUDENT_COOKIE,studentCookie,readStudentCookie} from '../src/student/api.mjs';
import {studentAccountPage} from '../src/student/account-page.mjs';
import {studentVerificationPage,studentPasswordResetPage} from '../src/auth/employer-verification-page.mjs';
import {createAccountToken} from '../src/auth/account-tokens.mjs';
import {accountActionMessage} from '../src/auth/account-email.mjs';
import {sealAccountEmail,openAccountEmail} from '../src/auth/account-email-queue.mjs';
test('student cookie is secure, separate, and rejects ambiguity',()=>{
 const token=randomBytes(32).toString('hex');
 assert.equal(readStudentCookie('__Host-hazmat_session='+token),null);
 assert.equal(readStudentCookie(STUDENT_COOKIE+'='+token),token);
 assert.equal(readStudentCookie(STUDENT_COOKIE+'='+token+'; '+STUDENT_COOKIE+'='+token),null);
 assert.match(studentCookie(token),/Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=43200/);
 assert.match(studentCookie(''),/Max-Age=0/);
});
test('student access uses digests and only returns known course keys',async()=>{
 let statements=[];
 const service=studentAccess({async query(sql,args){statements.push([sql,args]);return {rows:sql.includes('student_course_access')?[{authenticated:true,course_key:null},{authenticated:true,course_key:'ground'},{authenticated:true,course_key:'ground'},{authenticated:true,course_key:'unexpected'}]:[{ok:true}]};}});
 assert.equal(await service.courses(null),null);
 const token=await service.issue({accountId:'student',credentialHash:'verified'});
 assert.match(token,/^[a-f0-9]{64}$/);
 assert.deepEqual(statements[0][1][2],createHash('sha256').update(token).digest());
 assert.deepEqual(await service.courses(token),['ground']);
 const invite=randomBytes(32).toString('hex');
 assert.equal(await service.claim(token,invite),true);
 assert.deepEqual(statements.at(-1)[1][1],createHash('sha256').update(invite).digest());
 await service.revoke(token);
 assert.equal(statements.some(([,args])=>args.includes(token)||args.includes(invite)),false);
});
test('student email role is encrypted and only links to student activation',()=>{
 const key=randomBytes(32);
 for(const purpose of ['verify_email','reset_password']){
  const action={...createAccountToken(purpose),email:'student@example.com',role:'student'};
  const recovered=openAccountEmail(sealAccountEmail(action,key,action.digest),key,action.digest);
  assert.equal(recovered.role,'student');
  const link=new URL(accountActionMessage(recovered,'https://example.com').text.split('\n').find(line=>line.startsWith('https://')));
  assert.equal(link.pathname,purpose==='verify_email'?'/student/verify-email':'/student/reset-password');
  assert.equal(link.hash,'#token='+action.token);
 }
 assert.match(studentVerificationPage,/\/api\/student\/verify-email/);
 assert.doesNotMatch(studentVerificationPage,/type="password"/);
 assert.match(studentPasswordResetPage,/type="password"/);
 assert.match(studentPasswordResetPage,/\/api\/student\/reset-password/);
 assert.match(studentAccountPage,/history.replaceState/);
});
function request(handler,path,input,{method='POST',origin='https://example.com',cookie}={}){
 return new Promise((resolve,reject)=>{
  const req={socket:{remoteAddress:'192.0.2.1'},url:'/api/student/'+path,method,headers:{origin,'content-type':'application/json',cookie},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(input??{}));}};
  let status;const headers={};
  const res={setHeader(k,v){headers[k]=v;},writeHead(code,h){status=code;Object.assign(headers,h);return this;},end(raw){resolve({status,headers,body:JSON.parse(raw)});}};
  handler(req,res).catch(reject);
 });
}
test('student API requires CSRF and rate budget but not mail delivery for registration',async()=>{
 let statements=[],deny=false;
 const pool={async query(sql,args){statements.push([sql,args]);if(sql.includes('claim_auth_attempt'))return {rows:[{retry_after:deny?30:0}]};if(sql.includes('register_student_open'))return {rows:[{id:'student-account'}]};if(sql.includes('issue_student_session'))return {rows:[{ok:true}]};if(sql.includes('student_course_access'))return {rows:[{authenticated:false,course_key:null}]};return {rows:[]};}};
 const handler=await studentApi(pool,'https://example.com',{AUTH_RATE_LIMIT_KEY:'a'.repeat(64)});
 assert.equal((await request(handler,'courses',undefined,{method:'GET',cookie:'__Host-hazmat_session='+'a'.repeat(64)})).status,401);
 assert.equal(statements.length,0);
 assert.equal((await request(handler,'register',{email:'student@example.com'},{origin:'https://evil.example'})).status,403);
 assert.equal((await request(handler,'register',{email:'student@example.com'})).status,400);
 const registered=await request(handler,'register',{email:'student@example.com',password:'Fixture student password!',first:'Fixture',last:'Student'});
 assert.equal(registered.status,201);
 assert.deepEqual(registered.body,{authenticated:true});
 assert.match(registered.headers['Set-Cookie'],/^__Host-hazmat_student=[a-f0-9]{64};/);
 assert.ok(statements.some(([sql])=>sql.includes('issue_student_session')));
 assert.equal((await request(handler,'claim',{token:'a'.repeat(64)})).status,401);
 deny=true;
 assert.equal((await request(handler,'login',{email:'student@example.com',password:'fixture'})).status,429);
 assert.equal((await request(handler,'login',{email:'student@example.com',password:'fixture'})).headers['Retry-After'],'30');
});
