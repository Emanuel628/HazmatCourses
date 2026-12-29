// Read-only local release-candidate smoke and bounded load test.
// Never run the load profile against production or a shared environment.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
const base=new URL(process.env.COURSE_URL||'http://127.0.0.1:3000');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname),'Release load test is loopback-only');
const root=new URL('../courses/forklift/',import.meta.url);
const prefix='/courses/forklift/learn';
const routes=readdirSync(root).filter(n=>/^module-0[1-7]$/.test(n)).sort().flatMap(module=>
 readdirSync(new URL(module+'/',root)).filter(n=>/^\d+\.\d+-\d+\.html$/.test(n))
 .sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(n=>prefix+'/'+n.slice(0,-5)));
assert.equal(new Set(routes).size,routes.length);
assert.equal(routes.length,209);
const sampleId='00000000-0000-4000-8000-000000000002';
async function get(path,expected=200){
 const res=await fetch(new URL(path,base),{redirect:'manual',signal:AbortSignal.timeout(15000)});
 assert.equal(res.status,expected,path);
 const body=await res.text();
 return {body,headers:res.headers};
}
const health=await get('/health');assert.equal(health.body,'ok');
for(const [index,path] of routes.entries()){
 const {body,headers}=await get(path);
 assert.match(headers.get('cache-control')||'',/private, no-store/);
 assert.ok(body.includes('id="forkliftCourse"'),path);
 const nav=body.match(/<nav aria-label="Lesson pages">([\s\S]*?)<\/nav>/)?.[1];
 assert.ok(nav,path+' missing page navigation');
 const links=[...nav.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(links,[routes[index-1]||prefix,routes[index+1]||prefix],path+' incorrect page navigation');
 const current=body.match(/<a href="([^"]+)" aria-current="page">Page /g);
 assert.equal(current?.length,1,path+' current page indicator');
 assert.ok(current[0].includes('href="'+path+'"'),path);
}
for(const path of ['/courses/forklift',prefix,'/app'])await get(path);
for(const path of [routes[0],routes[50],routes.at(-1)]){
 await get(path+'?assignment='+sampleId,401);
 await get(path+'?assignment=bad',400);
 await get(path+'?assignment='+sampleId+'&assignment='+sampleId,400);
}
await get(prefix+'/not-a-lesson',404);
console.log(JSON.stringify({check:'forklift smoke',lessons:routes.length,assignmentRejectionCases:9}));

// 1000 distinct synthetic anonymous learners; each independently requests
// catalog, two lesson pages and a forged-assignment denial. 50 workers bound
// simultaneous requests; no accounts, database writes, or payment attempts.
const count=1000,concurrency=50,latencies=[],errors=[];
let next=0,completed=0;
const started=performance.now();
async function worker(){
 while(true){
  const i=next++;
  if(i>=count)return;
  const begin=performance.now();
  try{
   await get('/courses/forklift');
   await get(routes[i%routes.length]);
   await get(routes[(i+1)%routes.length]);
   await get(routes[(i+2)%routes.length]+'?assignment='+sampleId,401);
   completed++;
  }catch(err){errors.push({user:i,message:err.message});}
  latencies.push(performance.now()-begin);
 }
}
await Promise.all(Array.from({length:concurrency},worker));
latencies.sort((a,b)=>a-b);
const percentile=p=>Math.round(latencies[Math.ceil(latencies.length*p)-1]);
console.log(JSON.stringify({check:'local anonymous learner load',users:count,completed,concurrency,requestsPerUser:4,failures:errors.length,elapsedMs:Math.round(performance.now()-started),journeyP50Ms:percentile(.5),journeyP95Ms:percentile(.95),journeyP99Ms:percentile(.99),sampleErrors:errors.slice(0,5)}));
assert.equal(errors.length,0);
assert.equal(completed,count);
