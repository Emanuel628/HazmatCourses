// Actual server + restricted PostgreSQL, isolated CI loopback only.
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {mkdirSync,writeFileSync} from 'node:fs';
if(process.env.EMPLOYER_AUDIT_ONLY!=='yes')throw Error('Audit only');
const base='http://127.0.0.1:3000/api/employer/';
const origin='https://127.0.0.1:3443';
const hash=s=>createHash('sha256').update(s).digest('hex');
const percentile=(a,p)=>a.length?Math.round([...a].sort((x,y)=>x-y)[Math.ceil(a.length*p)-1]):null;
const summary=a=>({count:a.length,p50:percentile(a,.5),p95:percentile(a,.95),p99:percentile(a,.99),max:a.length?Math.round(Math.max(...a)):null});
const reports=[];
async function scenario(name,concurrency,writeContacts){
 const routes=new Map(),errors=new Map(),journeys=[];let completed=0,leaks=0,peak=0,active=0,created=0,deleted=0;
 const start=performance.now();
 const error=(key)=>errors.set(key,(errors.get(key)||0)+1);
 async function runUser(i){
  active++;peak=Math.max(peak,active);
  const begin=performance.now(),cookie='__Host-hazmat_session='+hash('audit-session:'+i);
  let failed=false;
  async function call(key,path,check,body){
   const started=performance.now(),stat=routes.get(key)||{times:[],ok:0,status:{}};
   routes.set(key,stat);
   let code='network';
   try{
    const response=await fetch(base+path,{signal:AbortSignal.timeout(45000),headers:{cookie,origin,...(body?{'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});
    code=String(response.status);stat.status[code]=(stat.status[code]||0)+1;
    const result=await response.json();
    if(!response.ok){error(key+':'+code+':'+(typeof result.error==='string'?result.error:'unknown'));failed=true;return null;}
    if(check&&!check(result)){error(key+':unexpected-payload');failed=true;if(key==='session'||key==='contacts'||key==='search')leaks++;return null;}
    stat.ok++;return result;
   }catch(e){error(key+':'+(e.name||'network'));failed=true;if(code==='network')stat.status.network=(stat.status.network||0)+1;return null;}
   finally{stat.times.push(performance.now()-started);}
  }
  await call('session','session',r=>r.authenticated===true&&r.company==='Audit Company '+i);
  await Promise.all([
   call('overview','overview',r=>r.contacts===12&&r.totals.requests===3),
   (async()=>{await call('departments','contacts/departments',r=>r.departments.includes('Warehouse'));
    await call('contacts','contacts?limit=50',r=>r.total===12&&r.contacts.every(c=>c.last_name==='Tenant '+i));})()
  ]);
  await Promise.all([
   call('search','contacts?search=Worker%201&limit=50',r=>r.contacts.length>0&&r.contacts.every(c=>c.last_name==='Tenant '+i)),
   call('count','contacts?limit=1',r=>r.total===12)
  ]);
  await call('matrix','training-matrix?limit=25',r=>r.total===12&&r.employees.every(c=>c.last==='Tenant '+i));
  await call('records','training-records?limit=25',r=>r.total===0);
  await call('external','external-records?limit=25',r=>r.total===0);
  await call('purchases','purchases?limit=25',r=>r.total===0);
  await call('profile','profile',r=>r.company==='Audit Company '+i||r.name==='Audit Company '+i);
  if(writeContacts&&i%10===0){
   const label='Temporary '+name+' '+i;
   const contact={first:label,last:'Tenant '+i,email:'temporary.'+label.replaceAll(' ','-')+'@example.invalid',department:'Safety',location:'North'};
   const saved=await call('add','contacts',r=>Boolean(r),contact);
   if(saved){
    created++;
    const found=await call('find-added','contacts?limit=50&search='+encodeURIComponent(label),r=>r.contacts.length===1&&r.contacts[0].last_name==='Tenant '+i);
    if(found){
     const c=found.contacts[0];
     if(await call('delete','contacts/delete',r=>r.deleted===1||r.ok===true||r.count===1,{targets:[{id:c.id,version:c.version}]}))deleted++;
    }
   }
  }
  if(!failed)completed++;
  journeys.push(performance.now()-begin);active--;
 }
 let next=1;
 await Promise.all(Array.from({length:concurrency},async()=>{while(next<=1000){const i=next++;await runUser(i);}}));
 const elapsed=(performance.now()-start)/1000,totalRequests=[...routes.values()].reduce((n,r)=>n+r.times.length,0);
 const report={name,users:1000,peakActiveUsers:peak,completedUsers:completed,failedUsers:1000-completed,tenantIdentityMismatches:leaks,elapsedSeconds:+elapsed.toFixed(2),
  requests:totalRequests,requestsPerSecond:+(totalRequests/elapsed).toFixed(1),journeyMs:summary(journeys),created,deleted,
  routes:Object.fromEntries([...routes].map(([k,r])=>[k,{...summary(r.times),ok:r.ok,status:r.status}])),errors:Object.fromEntries(errors)};
 console.log('AUDIT_STRESS '+JSON.stringify(report));reports.push(report);
}
await scenario('controlled-1000',50,false);
await scenario('burst-1000',1000,true);
mkdirSync('audit-results',{recursive:true});
writeFileSync('audit-results/stress.json',JSON.stringify(reports,null,2));
if(reports.some(r=>r.failedUsers||r.tenantIdentityMismatches))process.exitCode=1;
