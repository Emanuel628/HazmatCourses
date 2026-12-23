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
