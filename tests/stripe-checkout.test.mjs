import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {stripeConfig,stripeClient,verifyStripeSignature,checkoutUrl} from '../src/employer/stripe-client.mjs';
const env={STRIPE_PAYMENTS_ENABLED:'true',STRIPE_TEST_MODE_ALLOWED:'true',STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',STRIPE_GROUND_PRICE_MINOR:'25000',PAYMENTS_DATABASE_URL:'postgresql://fixture/fixture',INVITATION_ENCRYPTION_KEY:'a'.repeat(64)};
test('explicit Stripe config is disabled by default and fails closed',()=>{
 assert.equal(stripeConfig({}),null);assert.equal(stripeConfig(env).amount,25000);assert.equal(stripeConfig(env).live,false);
 for(const tweak of [{STRIPE_TEST_MODE_ALLOWED:'false'},{STRIPE_GROUND_PRICE_MINOR:'0'},{STRIPE_LIVE_MODE:'true'},{INVITATION_ENCRYPTION_KEY:''},{PAYMENTS_DATABASE_URL:''}])assert.throws(()=>stripeConfig({...env,...tweak}),/Incomplete/);
 assert.equal(stripeConfig({...env,STRIPE_LIVE_MODE:'true',STRIPE_SECRET_KEY:'sk_live_fixture'}).live,true);
});
test('raw webhook HMAC rejects tampering, stale timestamps, invalid secrets and malformed signatures',()=>{
 const now=1700000000000,time=now/1000,event={id:'evt_fixture',object:'event',type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_test_fixture'}}},body=Buffer.from(JSON.stringify(event));
 const sign=secret=>'t='+time+',v1='+createHmac('sha256',secret).update(time+'.').update(body).digest('hex');
 const key='whsec_fixture',header=sign(key);
 assert.deepEqual(verifyStripeSignature(body,header,key,now),event);
 for(const args of [[Buffer.concat([body,Buffer.from(' ')]),header,key,now],[body,header,key,now+301000],[body,sign('wrong'),key,now],[body,header+',t='+time,key,now],[body,'t='+time+',v1=abcd',key,now]])assert.throws(()=>verifyStripeSignature(...args),/Invalid webhook signature/);
});
test('Stripe checkout uses bounded HTTPS calls, form encoding, and idempotency headers',async()=>{
 let call;
 const client=stripeClient(stripeConfig(env),{fetcher:async(url,options)=>{call={url,options};return {ok:true,json:async()=>({id:'cs_test_fixture'})};}});
 await client.checkout.sessions.create({mode:'payment',line_items:[{price_data:{unit_amount:25000,currency:'usd'},quantity:1}],metadata:{attempt_id:'fixture'}},{idempotencyKey:'fixture-key'});
 assert.equal(call.url,'https://api.stripe.com/v1/checkout/sessions');assert.equal(call.options.headers['Idempotency-Key'],'fixture-key');
 assert.equal(call.options.body.get('line_items[0][price_data][unit_amount]'),'25000');
 assert.equal(call.options.body.get('metadata[attempt_id]'),'fixture');
 assert.equal(call.options.redirect,'error');assert.ok(call.options.signal);
 await client.checkout.sessions.retrieve('cs_test_fixture');assert.equal(call.url,'https://api.stripe.com/v1/checkout/sessions/cs_test_fixture');
 assert.throws(()=>client.checkout.sessions.retrieve('../other'),/Invalid processor reference/);
 assert.equal(checkoutUrl({url:'https://checkout.stripe.com/c/pay/fixture'}),'https://checkout.stripe.com/c/pay/fixture');
 for(const url of ['http://checkout.stripe.com','https://checkout.stripe.com.example.org','https://user@checkout.stripe.com','https://checkout.stripe.com:444'])assert.equal(checkoutUrl({url}),null);
});

test('forklift checkout is opt-in, separately priced and fails closed',()=>{
 assert.equal(stripeConfig({...env,STRIPE_FORKLIFT_PRICE_MINOR:'2900'}).forkliftAmount,undefined);
 assert.equal(stripeConfig({...env,FORKLIFT_CHECKOUT_ENABLED:'true',FORKLIFT_PAID_ACCESS_ENABLED:'true',STRIPE_FORKLIFT_PRICE_MINOR:'2900'}).forkliftAmount,2900);
 assert.throws(()=>stripeConfig({...env,FORKLIFT_CHECKOUT_ENABLED:'true',STRIPE_FORKLIFT_PRICE_MINOR:'2900'}),/Incomplete forklift/);
 for(const price of ['', '0','49','29.00','-2900','abc'])assert.throws(()=>stripeConfig({...env,FORKLIFT_CHECKOUT_ENABLED:'true',FORKLIFT_PAID_ACCESS_ENABLED:'true',STRIPE_FORKLIFT_PRICE_MINOR:price}),/Incomplete forklift/);
});
