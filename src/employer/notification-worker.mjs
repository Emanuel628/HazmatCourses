import {queueRenewalNotices,leaseRenewalNotice,validateRenewalLease,renewalMessage,finishRenewalNotice} from './notifications.mjs';

// Bounded scans and one persisted lease per employer/minute. Lease before the
// provider call; recheck under the contact/evidence mutation lock before send.
// Resend keys last 24 hours; the DB stops retries at 23 hours from first lease.
export function renewalNoticeWorker({pool,key,send}){
 if(!Buffer.isBuffer(key)||key.length!==32||typeof send!=='function')throw new TypeError('Invalid delivery configuration');
 const secret=Buffer.from(key);
 let busy=false,cursor=null;
 async function scoped(employerId,work){
  const client=await pool.connect();let broken=false;
  try{
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[employerId]);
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
   const {rows}=await pool.query('SELECT id FROM employers WHERE ($1::uuid IS NULL OR id>$1) ORDER BY id LIMIT 25',[cursor]);
   for(const {id} of rows){
    cursor=id;
    try{
     const job=await scoped(id,async client=>{await queueRenewalNotices(client,id,secret);return leaseRenewalNotice(client,id);});
     if(!job)continue;
     const outcome=await scoped(id,async client=>{
      const expected=await validateRenewalLease(client,id,job);
      if(!expected)return 'withheld';
      let accepted=false;
      try{
       const message=renewalMessage(job,id,secret,expected);
       await send(message,{idempotencyKey:'renewal-notice-'+job.id,signal:AbortSignal.timeout(30000)});
       accepted=true;
      }catch{
       // Never log provider errors, recipient or payload.
      }
      if(!await finishRenewalNotice(client,id,job,accepted))return 'errors';
      return accepted?'sent':'failed';
     });
     if(outcome!=='withheld')totals[outcome]++;
    }catch{totals.errors++;}
   }
   if(rows.length<25)cursor=null;
   return totals;
  }finally{busy=false;}
 }});
}
