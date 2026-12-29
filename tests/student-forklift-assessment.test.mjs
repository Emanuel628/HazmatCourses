import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {studentForkliftAssessment,validForkliftAnswers} from '../src/student/forklift-assessment.mjs';
import {scoreForkliftAssessment} from '../src/employer/forklift-assessment.mjs';
const migration=readFileSync(new URL('../db/migrations/027_forklift_assessment_persistence.sql',import.meta.url),'utf8');
test('all seven persisted scoring definitions match the delivered course',()=>{
 const root=new URL('../courses/forklift/',import.meta.url);
 let count=0;
 for(const dir of readdirSync(root).filter(d=>/^module-\d+$/.test(d))){
  const folder=new URL(dir+'/',root);
  for(const file of readdirSync(folder).filter(f=>f.endsWith('.html'))){
   const html=readFileSync(new URL(file,folder),'utf8');
   const form=html.match(/<form\b[^>]*data-(?:module-assessment="([1-6])"|final-assessment="true")[^>]*>[\s\S]*?<\/form>/);
   if(!form)continue;
   const version=form[1]?'forklift-module-'+form[1]+'-v1':'forklift-final-v1';
   const fields=[...form[0].matchAll(/<fieldset\b[^>]*data-answer="([A-D])"([^>]*)>/g)];
   const key=fields.map(f=>f[1]).join('');
   const critical=fields.flatMap((f,i)=>{const match=f[2].match(/data-critical="(SC\d+)"/);return match?[[i+1,match[1]]]:[];});
   const line=migration.split('\n').find(l=>l.includes("WHEN '"+version+"'"));
   assert.ok(line,version);
   assert.ok(line.includes("answer_key:='"+key+"'"),version);
   assert.ok(line.includes('critical_positions:=ARRAY['+critical.map(c=>c[0]).join(',')+']'),version);
   assert.ok(line.includes('critical_ids:=ARRAY['+critical.map(c=>"'"+c[1]+"'").join(',')+']'),version);
   assert.equal(validForkliftAnswers(version,[...key]),true);
   if(!form[1])assert.deepEqual(scoreForkliftAssessment([...key]),{correct:40,total:40,passed:true,criticalMissed:[]});
   count++;
  }
 }
 assert.equal(count,7);
});
test('learner assessment service accepts only complete valid answers and passes hashed session to narrow SQL functions',async()=>{
 const calls=[],token='a'.repeat(64),id=randomUUID(),request=randomUUID(),answers=Array(10).fill('A');
 const service=studentForkliftAssessment({query:async(sql,args)=>{calls.push({sql,args});return {rows:[{result:{ok:true}}]};}});
 for(const bad of [[],Array(9).fill('A'),Array(10).fill('E'),Array(10),Array(10).fill(null)])assert.equal(validForkliftAnswers('forklift-module-1-v1',bad),false);
 assert.equal(validForkliftAnswers('forklift-module-7-v1',answers),false);
 assert.deepEqual(await service.submit(token,id,request,'invalid',answers),{error:'INVALID_ANSWERS'});
 assert.equal(await service.history('bad',id),null);
 assert.equal(calls.length,0);
 assert.deepEqual(await service.submit(token,id,request,'forklift-module-1-v1',answers),{ok:true});
 assert.deepEqual(calls[0].args,[createHash('sha256').update(token).digest(),id,request,'forklift-module-1-v1',JSON.stringify(answers)]);
 assert.match(calls[0].sql,/public\.submit_forklift_assessment/);
 assert.deepEqual(await service.history(token,id),{ok:true});
 assert.match(calls[1].sql,/public\.forklift_assessment_history/);
});

test('forklift learner API rejects missing session, cross-site requests and client scores',async()=>{
 const {studentApi}=await import('../src/student/api.mjs');
 let submits=0;
 const pool={async query(sql){
  if(sql.includes('claim_auth_attempt'))return {rows:[{retry_after:0}]};
  if(sql.includes('submit_forklift_assessment')){submits++;return {rows:[{result:{correct:10,total:10,passed:true,criticalMissed:[]}}]};}
  return {rows:[]};
 }};
 const handler=await studentApi(pool,'https://example.com',{AUTH_RATE_LIMIT_KEY:'a'.repeat(64)});
 const request=(input,cookie,origin='https://example.com')=>new Promise((resolve,reject)=>{
  const req={url:'/api/student/forklift-assessment-submit',method:'POST',socket:{remoteAddress:'192.0.2.1'},headers:{origin,'content-type':'application/json',cookie},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(input));}};
  let status;const res={setHeader(){},writeHead(s){status=s;return this;},end(raw){resolve({status,body:JSON.parse(raw)});}};
  handler(req,res).catch(reject);
 });
 const payload={assignment:randomUUID(),requestId:randomUUID(),version:'forklift-module-1-v1',answers:Array(10).fill('A')};
 const cookie='__Host-hazmat_student='+'a'.repeat(64);
 assert.equal((await request(payload)).status,401);
 assert.equal((await request(payload,'__Host-hazmat_employer='+'a'.repeat(64))).status,401);
 assert.equal((await request(payload,cookie,'https://other.example')).status,403);
 assert.equal((await request({...payload,score:100},cookie)).status,400);
 assert.equal(submits,0);
 assert.equal((await request(payload,cookie)).status,200);
 assert.equal(submits,1);
});
test('generated forklift assessment script parses and assigned flow saves before practice scoring',async()=>{
 const {forkliftPages}=await import('../src/forklift-pages.mjs');
 const sample='<html><head><title>Forklift</title></head><body><main id="app" tabindex="-1"></main></body></html>';
 const html=forkliftPages(sample).get('/courses/forklift/learn/7.2-01');
 const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 assert.doesNotThrow(()=>new Function(script));
 assert.ok(script.indexOf("if(assigned&&version)")<script.indexOf('let score=0'));
 assert.match(script,/Practice only; not saved to a training record/);
 assert.match(script,/\/api\/student\/forklift-assessment-submit/);
});

test('commercial learner access binds verified student token, assignment and exact forklift revision',async()=>{
 const {studentAccess}=await import('../src/student/api.mjs');
 const {forkliftRevision}=await import('../src/student/forklift-release.mjs');
 const revision=forkliftRevision(),token='a'.repeat(64),assignment=randomUUID(),calls=[];
 assert.match(revision,/^[a-f0-9]{16}$/);
 assert.equal(forkliftRevision(),revision);
 const service=studentAccess({query:async(sql,args)=>{calls.push({sql,args});return {rows:[{ok:true}]};}});
 assert.equal(await service.forklift('bad',assignment,revision),false);
 assert.equal(await service.forklift(token,'bad',revision),false);
 assert.equal(await service.forklift(token,assignment,'bad'),false);
 assert.equal(calls.length,0);
 assert.equal(await service.forklift(token,assignment,revision),true);
 assert.deepEqual(calls[0].args,[createHash('sha256').update(token).digest(),assignment,revision]);
 assert.match(calls[0].sql,/public\.forklift_course_access/);
});
