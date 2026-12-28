import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionService,sessionCookie,readSessionCookie,clearSessionCookie,COOKIE_NAME} from '../src/auth/sessions.mjs';
import {trustedMutation,attemptLimiter} from '../src/auth/request-guards.mjs';
test('session tokens are hashed before database operations',async()=>{
 const calls=[];
 const service=sessionService({query:async(sql,params)=>{calls.push({sql,params});return {rowCount:1,rows:[{account_id:'fixture',ok:true}]}}});
 const token=await service.issue('fixture','checked-hash');
 assert.equal(token.length,64);
 assert.equal(calls[0].params[2].length,32);
 assert.notEqual(calls[0].params[2].toString('hex'),token);
 assert.equal(calls[0].params[1],'checked-hash');
 assert.match(calls[0].sql,/issue_auth_session/);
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

test('shared auth attempt keys are secret, consistent across instances, and scoped',async()=>{
 const {sharedAttemptLimiter,rateLimitSecret}=await import('../src/auth/shared-attempt-limiter.mjs');
 const secret=rateLimitSecret({ACCOUNT_EMAIL_KEY:'a'.repeat(64)}),calls=[];
 const pool={query:async(sql,params)=>{calls.push(params);return {rows:[{retry_after:calls.length===3?21:0}]} }};
 const first=sharedAttemptLimiter(pool,secret),second=sharedAttemptLimiter(pool,secret);
 assert.deepEqual(await first.claim('email','owner@example.invalid'),{allowed:true,retryAfter:0});
 assert.deepEqual(await second.claim('email','owner@example.invalid'),{allowed:true,retryAfter:0});
 assert.deepEqual(await first.claim('login','owner@example.invalid'),{allowed:false,retryAfter:21});
 assert.deepEqual(calls[0],calls[1]);assert.notDeepEqual(calls[0][1],calls[2][1]);
 assert.equal(calls[0][1].length,32);
 assert.equal(rateLimitSecret({}),null);
 assert.equal(sharedAttemptLimiter(pool,null),null);
 await assert.rejects(sharedAttemptLimiter({query:async()=>({rows:[]})},secret).claim('network','192.0.2.1'),/unavailable/);
});
test('network identity trusts only the configured appending proxy',async()=>{
 const {requestNetwork,trustedProxyAddresses}=await import('../src/auth/shared-attempt-limiter.mjs');
 const req={socket:{remoteAddress:'::ffff:192.0.2.1'},headers:{'x-forwarded-for':'198.51.100.1, 203.0.113.2'}};
 assert.equal(requestNetwork(req), '192.0.2.1');
 assert.equal(requestNetwork(req,trustedProxyAddresses('192.0.2.1')),'203.0.113.2');
 assert.equal(requestNetwork({...req,headers:{'x-forwarded-for':'bogus'}},trustedProxyAddresses('192.0.2.1')),null);
 assert.equal(requestNetwork({headers:{}}),null);
 assert.throws(()=>trustedProxyAddresses('0.0.0.0/0'));
});
test('session issuance refuses a stale checked password',async()=>{
 const service=sessionService({query:async()=>({rows:[{ok:false}]})});
 await assert.rejects(service.issue('fixture','old-credential'),{code:'INVALID_CREDENTIALS'});
 await assert.rejects(service.issue('fixture'),TypeError);
});
