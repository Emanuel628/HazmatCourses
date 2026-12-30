import test from 'node:test';
import assert from 'node:assert/strict';
import {hashPassword,verifyPassword,validNewPassword} from '../src/auth/passwords.mjs';
import {accountService,normalizeEmail} from '../src/auth/accounts.mjs';

test('password hashes use random salts and reject invalid credentials',async()=>{
 const password='a long test passphrase';
 const first=await hashPassword(password),second=await hashPassword(password);
 assert.notEqual(first,second);
 assert.equal(await verifyPassword(password,first),true);
 assert.equal(await verifyPassword(password+'!',first),false);
 assert.equal(await verifyPassword(password,first+'\n'),false);
 assert.equal(await verifyPassword(password,'invalid'),false);
 assert.equal(validNewPassword('short'),false);
 assert.equal(validNewPassword('x'.repeat(1025)),false);
});
test('email validation and transaction rollback',async()=>{
 assert.equal(normalizeEmail(' TEST@Example.com '),'test@example.com');
 for(const email of ['a..b@example.com','a@-example.com','a@x..com','a@example.com\nother'])assert.equal(normalizeEmail(email),null);
 const calls=[];
 const client={async query(sql,params){calls.push([sql,params]);if(sql.startsWith('INSERT INTO accounts'))return {rows:[{id:'account'}]};if(sql.startsWith('INSERT INTO employers'))throw Error('fixture failure');return {rows:[]}},release(broken){calls.push(['release',broken])}};
 const service=await accountService({connect:async()=>client,query:async()=>({rows:[]})});
 await assert.rejects(service.registerEmployer({email:'test@example.com',password:'a long test passphrase',company:'Fixture'}),/fixture failure/);
 assert.equal(calls.at(-2)[0],'ROLLBACK');
 assert.deepEqual(calls.at(-1),['release',false]);
 assert.ok(calls[1][1][1].startsWith('scrypt-v1$'));
 assert.equal(await service.authenticate('test@example.com','a long test passphrase'),null);
});

test('employer registration always leaves verification pending and never sets verified_at',async()=>{
 const statements=[];
 const client={async query(sql,params){statements.push(sql);return {rows:[{id:sql.includes('employers')?'company':'account'}]}},release(){}};
 const service=await accountService({connect:async()=>client,query:async()=>({rows:[]})});
 const result=await service.registerEmployer({email:'owner@example.com',company:'Fixture',password:'a long test passphrase'},{requireVerification:false});
 assert.equal(result.accountId,'account');
 assert.equal(await verifyPassword('a long test passphrase',result.credentialHash),true);
 assert.ok(statements.some(sql=>sql.startsWith('INSERT INTO accounts(email,password_hash,password_login_enabled)')));
 assert.ok(statements.every(sql=>!sql.includes('verified_at')));
});
test('employer email activation hashes the replacement password and rejects invalid inputs',async()=>{
 const calls=[];
 const service=await accountService({query:async(sql,params)=>{calls.push({sql,params});return {rows:[{ok:true}]}}});
 const token='a'.repeat(64);
 assert.equal(await service.verifyEmail(token,'short'),false);
 assert.equal(await service.verifyEmail('invalid','a long test passphrase'),false);
 assert.equal(calls.length,0);
 assert.equal(await service.verifyEmail(token,'a long test passphrase'),true);
 assert.equal(calls[0].params[0].length,32);
 assert.equal(calls[0].params[1],'verify_email');
 assert.equal(await verifyPassword('a long test passphrase',calls[0].params[2]),true);
});
test('account email delivery requires complete worker configuration',async()=>{
 const {accountEmailDeliveryConfigured}=await import('../src/auth/account-email-config.mjs');
 const env={ACCOUNT_EMAIL_KEY:'a'.repeat(64),RESEND_API_KEY:'fixture',ACCOUNT_EMAIL_FROM:'team@example.com'};
 assert.equal(accountEmailDeliveryConfigured(env),true);
 for(const name of Object.keys(env))assert.equal(accountEmailDeliveryConfigured({...env,[name]:''}),false);
 assert.equal(accountEmailDeliveryConfigured({...env,ACCOUNT_EMAIL_FROM:'   '}),false);
});

test('same email uses independent role-specific credential lookups',async()=>{
 const employerHash=await hashPassword('employer fixture password!');
 const studentHash=await hashPassword('student fixture password!');
 const service=await accountService({query:async(sql,[email,role])=>{
  assert.match(sql,/account_role=\$2/);
  assert.equal(email,'same@example.com');
  return {rows:[{id:role,password_hash:role==='employer'?employerHash:studentHash,verified_at:new Date()}]};
 }});
 assert.equal((await service.authenticate('SAME@example.com','employer fixture password!','employer')).accountId,'employer');
 assert.equal((await service.authenticate('same@example.com','student fixture password!','student')).accountId,'student');
 assert.equal(await service.authenticate('same@example.com','employer fixture password!','student'),null);
 assert.equal(await service.authenticate('same@example.com','student fixture password!','employer'),null);
 assert.equal(await service.authenticate('same@example.com','student fixture password!','unknown'),null);
});

test('account email queue selects the exact portal account for the same address',async()=>{
 const {accountEmailQueue,openAccountEmail}=await import('../src/auth/account-email-queue.mjs');
 const key=Buffer.alloc(32,4),jobs=[];
 const pool={async query(sql,args){
  if(sql.startsWith('SELECT id,email FROM accounts')){
   assert.match(sql,/account_role=\$2/);
   assert.equal(args[0],'same@example.com');
   return {rows:[{id:args[1],email:args[0]}]};
  }
  jobs.push(args);
  return {rows:[{ok:true}]};
 }};
 const queue=accountEmailQueue(pool,key);
 assert.equal(await queue.enqueue('same@example.com','reset_password',{employerOnly:true}),true);
 assert.equal(await queue.enqueue('same@example.com','reset_password',{studentOnly:true}),true);
 assert.equal(await queue.enqueue('same@example.com','reset_password',{studentOnly:true,employerOnly:true}),false);
 assert.deepEqual(jobs.map(j=>j[0]),['employer','student']);
 assert.equal(openAccountEmail(jobs[0][3],key,jobs[0][2]).role,undefined);
 assert.equal(openAccountEmail(jobs[1][3],key,jobs[1][2]).role,'student');
});
