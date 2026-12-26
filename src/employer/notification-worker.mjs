import {queueRenewalNotices,leaseRenewalNotice,renewalMessage,finishRenewalNotice} from './notifications.mjs';

// Sends at most one notice per employer per run. The lease is committed before
// the provider call, so a crash retries with the same idempotency key.
export function renewalNoticeWorker({pool,key,send}){
 if(!Buffer.isBuffer(key)||key.length!==32||typeof send!=='function')throw new TypeError('Invalid delivery configuration');
 const secret=Buffer.from(key);
 let busy=false;
 async function scoped(employerId,work){
  const client=await pool.connect();let broken=false;
  try{
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[employerId]);
   // Same tenant lock as contact and evidence writes.
   await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1::text,0))',[employerId]);
   const result=await work(client);
   await client.query('COMMIT');return result;
  }catch(error){try{await client.query('ROLLBACK')}catch{broken=true}throw error;}
  finally{client.release(broken);}
 }
 return Object.freeze({async runOnce(){
  if(busy)return 'busy';
  busy=true;
  try{
   const totals={sent:0,failed:0,errors:0};
   const {rows}=await pool.query('SELECT id FROM employers ORDER BY id');
   for(const {id} of rows){
    try{
     const job=await scoped(id,async client=>{await queueRenewalNotices(client,id,secret);return leaseRenewalNotice(client,id);});
     if(!job)continue;
     let accepted=false;
     try{
      const message=renewalMessage(job,id,secret);
      await send(message,{idempotencyKey:'renewal-notice-'+job.id,signal:AbortSignal.timeout(30000)});
      accepted=true;
     }catch{
      // Never log provider errors, recipient or payload.
     }
     await scoped(id,client=>finishRenewalNotice(client,id,job,accepted));
     totals[accepted?'sent':'failed']++;
    }catch{totals.errors++;}
   }
   return totals;
  }finally{busy=false;}
 }});
}
