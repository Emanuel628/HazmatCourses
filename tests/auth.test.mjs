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
 assert.equal(result.verificationRequired,true);
 assert.ok(statements.some(sql=>sql.startsWith('INSERT INTO accounts(email,password_hash)')));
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
