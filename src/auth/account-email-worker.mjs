import {openAccountEmail} from './account-email-queue.mjs';
import {accountActionMessage} from './account-email.mjs';

// Provider must enforce the supplied idempotency key and honor AbortSignal.
export function accountEmailWorker({pool,key,origin,send}){
 if(!Buffer.isBuffer(key)||key.length!==32||typeof send!=='function'||new URL(origin).origin!==origin||!origin.startsWith('https://'))throw new TypeError('Invalid delivery configuration');
 const secret=Buffer.from(key);
 let busy=false;
 return Object.freeze({async runOnce(){
  if(busy)return 'busy';
  busy=true;
  try{
   const {rows:[job]}=await pool.query('SELECT * FROM public.lease_account_email()');
   if(!job)return 'empty';
   let sent=false;
   try{
    const action=openAccountEmail(job.encrypted_payload,secret,job.token_hash);
    const message=accountActionMessage(action,origin);
    await send(message,{idempotencyKey:'account-email-'+job.id,signal:AbortSignal.timeout(30000)});
    sent=true;
   }catch{
    // Never log provider errors, recipient, payload or token.
   }
   const {rows:[result]}=await pool.query('SELECT public.finish_account_email($1,$2,$3) AS ok',[job.id,job.lease_id,sent]);
   return result.ok?(sent?'sent':'retry-or-failed'):'lease-lost';
  }finally{busy=false;}
 }});
}
