import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccountToken,accountTokenDigest} from '../src/auth/account-tokens.mjs';
test('account token generation and digest validation',()=>{
 const a=createAccountToken('verify_email'),b=createAccountToken('reset_password');
 assert.match(a.token,/^[a-f0-9]{64}$/);
 assert.notEqual(a.token,b.token);
 assert.equal(a.digest.length,32);
 assert.deepEqual(accountTokenDigest(a.token),a.digest);
 assert.equal(a.ttlSeconds,86400);
 assert.equal(b.ttlSeconds,1800);
 for(const invalid of [null,123,'','a'.repeat(63),'G'.repeat(64),'a'.repeat(65)])assert.equal(accountTokenDigest(invalid),null);
 assert.throws(()=>createAccountToken('login'),TypeError);
});
