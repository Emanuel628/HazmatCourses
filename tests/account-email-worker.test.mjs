import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createAccountToken} from '../src/auth/account-tokens.mjs';
import {sealAccountEmail} from '../src/auth/account-email-queue.mjs';
import {accountEmailWorker} from '../src/auth/account-email-worker.mjs';
test('delivery worker uses stable idempotency and reports provider failure without exposing secrets',async()=>{
 const key=randomBytes(32),action={...createAccountToken('reset_password'),email:'test@example.com'};
 const job={id:randomUUID(),lease_id:randomUUID(),token_hash:action.digest,encrypted_payload:sealAccountEmail(action,key,action.digest)};
 let finish,fail=true,keys=[];
 const pool={async query(sql,args){
  if(sql.includes('lease_account_email'))return {rows:[job]};
  finish=args;return {rows:[{ok:true}]};
 }};
 const worker=accountEmailWorker({pool,key,origin:'https://training.example.com',send:async(message,options)=>{
  assert.equal(message.to,action.email);
  assert.ok(options.signal instanceof AbortSignal);
  keys.push(options.idempotencyKey);
  if(fail)throw Error('provider failure');
 }});
 assert.equal(await worker.runOnce(),'retry-or-failed');
 assert.deepEqual(finish,[job.id,job.lease_id,false]);
 fail=false;
 assert.equal(await worker.runOnce(),'sent');
 assert.deepEqual(finish,[job.id,job.lease_id,true]);
 assert.equal(keys[0],keys[1]);
});
