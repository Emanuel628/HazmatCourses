// Real HTTP handlers with the disposable migration database and effective
// restricted runtime role. No production accounts, email, Stripe or network
// dependencies. Called from the migration suite after fixture certification.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomBytes,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {employerApi} from '../src/employer/api.mjs';
import {studentApi} from '../src/student/api.mjs';
import {COOKIE_NAME} from '../src/auth/sessions.mjs';
import {STUDENT_COOKIE} from '../src/student/api.mjs';

export async function checkForkliftHttp({connectionString,ownerToken,foreignToken,learnerToken,scopeId,certId,assignment,revision,dualEmail,dualOwnerPassword,wrongPassword}){
 assert.equal(new URL(connectionString).pathname,'/hazmat_migration_test');
 const pool=new Pool({connectionString,options:'-c role=hazmat_runtime',max:3});
 let server;
 try{
  assert.equal((await pool.query('SELECT current_user AS role')).rows[0].role,'hazmat_runtime');
  const origin='https://fixture.invalid';
  const env={AUTH_RATE_LIMIT_KEY:randomBytes(32).toString('hex'),FORKLIFT_EMPLOYER_READ_ENABLED:'true',FORKLIFT_EMPLOYER_PRACTICAL_ENABLED:'true',FORKLIFT_EMPLOYER_CERTIFICATION_ENABLED:'true'};
  const employer=await employerApi(pool,origin,null,env),student=await studentApi(pool,origin,env,null,{forkliftRevision:revision});
  server=createServer((req,res)=>req.url.startsWith('/api/student/')?student(req,res):employer(req,res));
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const base='http://127.0.0.1:'+server.address().port;
  const ownerCookie=COOKIE_NAME+'='+ownerToken,foreignCookie=COOKIE_NAME+'='+foreignToken,learnerCookie=STUDENT_COOKIE+'='+learnerToken;
  async function call(path,status,{cookie=ownerCookie,body,requestOrigin=origin}={}){
   const headers={};if(cookie)headers.Cookie=cookie;
   if(body!==undefined){headers.Origin=requestOrigin;headers['Content-Type']='application/json';}
   const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
   const result=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(result));
   assert.match(r.headers.get('cache-control')||'',/no-store/);
   return {result,cookie:r.headers.get('set-cookie')?.split(';')[0]};
  }
  // Real password authentication and shared rate-limit function, not API stubs.
  const ownerLogin=await call('/api/employer/login',200,{cookie:'',body:{email:dualEmail,password:dualOwnerPassword}});
  const learnerLogin=await call('/api/student/login',200,{cookie:'',body:{email:dualEmail,password:dualOwnerPassword}});
  assert.ok(ownerLogin.cookie.startsWith(COOKIE_NAME+'='));
  assert.ok(learnerLogin.cookie.startsWith(STUDENT_COOKIE+'='));
  await call('/api/employer/login',401,{cookie:'',body:{email:dualEmail,password:wrongPassword}});
  await call('/api/student/login',401,{cookie:'',body:{email:dualEmail,password:wrongPassword}});
  await call('/api/employer/session',401,{cookie:learnerLogin.cookie});
  await call('/api/student/courses',401,{cookie:ownerLogin.cookie});
  await call('/api/employer/session',200);
  await call('/api/employer/forklift-scopes',401,{cookie:''});
  assert.equal((await call('/api/employer/forklift-scopes',200,{cookie:foreignCookie})).result.records.length,0);
  const scopes=(await call('/api/employer/forklift-scopes',200)).result;
  assert.equal(scopes.certificationEnabled,true);
  assert.equal(scopes.records.find(r=>r.id===scopeId).certificationState.status,'authorization_pending');
  const historyPath='/api/employer/forklift-history?id='+scopeId;
  await call(historyPath,404,{cookie:foreignCookie});
  const history=(await call(historyPath,200)).result.records;
  assert.equal(history.find(r=>r.id===certId).evidence.record.certifiedBy,'Employer representative');
  const authorize='/api/employer/forklift-certification/authorize',auth={scopeId,certificationId:certId,attested:true,requestId:randomUUID()};
  await call(authorize,403,{body:auth,requestOrigin:'https://other.invalid'});
  await call(authorize,401,{cookie:learnerCookie,body:auth});
  await call(authorize,404,{cookie:foreignCookie,body:auth});
  env.FORKLIFT_EMPLOYER_CERTIFICATION_ENABLED='false';
  await call(authorize,503,{body:auth});
  env.FORKLIFT_EMPLOYER_CERTIFICATION_ENABLED='true';
  const saved=(await call(authorize,200,{body:auth})).result;
  assert.deepEqual(saved,{eventId:auth.requestId});
  assert.deepEqual((await call(authorize,200,{body:auth})).result,saved);
  assert.equal((await call('/api/employer/forklift-scopes',200)).result.records.find(r=>r.id===scopeId).certificationState.authorized,true);
  const final='/api/student/forklift-final-open',open={assignment,retry:false};
  await call(final,401,{body:open});
  const passed=(await call(final,200,{cookie:learnerCookie,body:open})).result;
  assert.equal(passed.state,'passed');assert.equal(passed.correct,40);
  const assessmentHistory=(await call('/api/student/forklift-assessment-history',200,{cookie:learnerCookie,body:{assignment}})).result;
  assert.equal(assessmentHistory.active,true);
  assert.equal(assessmentHistory.attempts.length,3);
  return auth.requestId;
 }finally{
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  await pool.end();
 }
}
