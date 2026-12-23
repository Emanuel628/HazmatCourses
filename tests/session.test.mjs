import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionService,sessionCookie,readSessionCookie,clearSessionCookie,COOKIE_NAME} from '../src/auth/sessions.mjs';
import {trustedMutation,attemptLimiter} from '../src/auth/request-guards.mjs';
test('session tokens are hashed before database operations',async()=>{
 const calls=[];
 const service=sessionService({query:async(sql,params)=>{calls.push({sql,params});return {rowCount:1,rows:[{account_id:'fixture'}]}}});
 const token=await service.issue('fixture');
 assert.equal(token.length,64);
 assert.equal(calls[0].params[0].length,32);
 assert.notEqual(calls[0].params[0].toString('hex'),token);
 assert.equal(readSessionCookie(sessionCookie(token)),token);
 assert.equal(readSessionCookie(COOKIE_NAME+'='+token+'; '+COOKIE_NAME+'='+token),null);
 assert.match(sessionCookie(token),/Secure; HttpOnly; SameSite=Lax/);
 assert.match(clearSessionCookie(),/Max-Age=0/);
 await service.validate(token,{touch:true});
 assert.match(calls[1].sql,/15 minutes/);
 assert.match(calls[1].sql,/expires_at>now/);
 await service.revoke(token);
 assert.match(calls[2].sql,/DELETE FROM sessions/);
 assert.equal(await service.validate('invalid'),null);
});
test('strict origin and JSON checks',()=>{
 const origin='https://example.com',headers={origin,'content-type':'application/json'};
 assert.equal(trustedMutation({headers},origin),true);
 assert.equal(trustedMutation({headers:{...headers,origin:'https://evil.example'}},origin),false);
 assert.equal(trustedMutation({headers:{...headers,'sec-fetch-site':'cross-site'}},origin),false);
 assert.equal(trustedMutation({headers:{}},origin),false);
});
test('rate limiter expires and fails closed at capacity',()=>{
 let time=0;const limiter=attemptLimiter({limit:2,windowMs:1000,maxKeys:1,now:()=>time});
 assert.equal(limiter.consume('a').allowed,true);
 assert.equal(limiter.consume('a').allowed,true);
 assert.equal(limiter.consume('a').allowed,false);
 assert.equal(limiter.consume('b').allowed,false);
 time=1000;assert.equal(limiter.consume('b').allowed,true);
});
