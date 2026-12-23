import test from 'node:test';
import assert from 'node:assert/strict';
import {createCheckout,verifyStripeEvent,fulfillCheckout} from '../src/employer/payments.mjs';
const order={id:'order',employer_id:'tenant',request_id:'request',amount_minor:35000,currency:'usd',status:'pending',stripe_session_id:'cs_test_fixture'};
const session={id:order.stripe_session_id,client_reference_id:order.id,mode:'payment',payment_status:'paid',status:'complete',amount_total:35000,currency:'usd',payment_intent:'pi_fixture',livemode:false};
const event={id:'evt_fixture',type:'checkout.session.completed',livemode:false,data:{object:{id:session.id}}};
test('checkout uses trusted order amount and stable idempotency key',async()=>{
 const stripe={checkout:{sessions:{create:async(params,options)=>({params,options})}}};
 const result=await createCheckout(stripe,order,'https://example.com');
 assert.equal(result.params.line_items[0].price_data.unit_amount,35000);
 assert.equal(result.options.idempotencyKey,'hazmat-order-order');
 await assert.rejects(createCheckout(stripe,{...order,amount_minor:0},'https://example.com'));
});
test('webhook requires raw body and delegates signature verification',()=>{
 const stripe={webhooks:{constructEvent:(body,sig,secret,tolerance)=>{assert.equal(tolerance,300);throw Error('bad signature')}}};
 assert.throws(()=>verifyStripeEvent(stripe,Buffer.from('{}'),'invalid','fixture'),/bad signature/);
 assert.throws(()=>verifyStripeEvent(stripe,{},'invalid','fixture'),/Invalid webhook/);
});
test('unpaid, mismatched and live-mode payments fail before database mutation',async()=>{
 const client={query:async()=>{throw Error('unexpected database call')}};
 for(const change of [{payment_status:'unpaid'},{amount_total:1},{currency:'eur'},{livemode:true},{id:'cs_other'},{payment_intent:null}])await assert.rejects(fulfillCheckout(client,order,event,{...session,...change},null),/Payment verification failed/);
});
test('already fulfilled payment does not create another entitlement',async()=>{
 const client={query:async(sql)=>{assert.match(sql,/FOR UPDATE/);return {rows:[{...order,status:'paid',stripe_payment_intent_id:session.payment_intent}]}}};
 assert.deepEqual(await fulfillCheckout(client,order,event,session,null),{fulfilled:false});
});
