import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createAccountToken} from '../src/auth/account-tokens.mjs';
import {sealAccountEmail,openAccountEmail,accountEmailQueue} from '../src/auth/account-email-queue.mjs';
test('account email encryption authenticates payload and token context',()=>{
 const key=randomBytes(32),action={...createAccountToken('verify_email'),email:'learner@example.com'};
 const payload=sealAccountEmail(action,key,action.digest);
 assert.deepEqual(openAccountEmail(payload,key,action.digest),{email:action.email,token:action.token,purpose:action.purpose});
 assert.equal(payload.includes(Buffer.from(action.token)),false);
 assert.notDeepEqual(payload,sealAccountEmail(action,key,action.digest));
 assert.throws(()=>openAccountEmail(payload,randomBytes(32),action.digest));
 assert.throws(()=>openAccountEmail(payload,key,randomBytes(32)));
 const tampered=Buffer.from(payload);tampered[tampered.length-1]^=1;
 assert.throws(()=>openAccountEmail(tampered,key,action.digest));
});
test('queue uses stored recipient and returns no token',async()=>{
 const key=randomBytes(32);let queued;
 const pool={async query(sql,args){
  if(sql.startsWith('SELECT id,email'))return {rows:args[0]==='learner@example.com'?[{id:'fixture',email:'learner@example.com'}]:[]};
  queued=args;return {rows:[{ok:true}]};
 }};
 const queue=accountEmailQueue(pool,key);
 assert.equal(await queue.enqueue('missing@example.com','reset_password'),false);
 assert.equal(await queue.enqueue('Learner@example.com','reset_password'),true);
 assert.equal(queued[0],'fixture');
 assert.equal(openAccountEmail(queued[3],key,queued[2]).email,'learner@example.com');
});
