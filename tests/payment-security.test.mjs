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

import {prepareOrder,bindCheckout} from '../src/employer/order-lifecycle.mjs';
import {applyRefund} from '../src/employer/refunds.mjs';
test('order creation fails closed without configured course price',async()=>{
 const client={query:async(sql)=>sql.includes('FROM enrollment_requests')?{rowCount:1,rows:[{course_key:'ground'}]}:{rowCount:0,rows:[]}};
 await assert.rejects(prepareOrder(client,'tenant','request',new Map()),/Course price unavailable/);
 await assert.rejects(bindCheckout(client,order,{...session,amount_total:1}),/Checkout mismatch/);
});
test('full refund revokes entitlement without deleting training evidence',async()=>{
 const calls=[],paid={...order,status:'paid',stripe_payment_intent_id:'pi_fixture'};
 const client={query:async(sql,params)=>{calls.push(sql);return {rowCount:1,rows:[paid]}}};
 const charge={id:'ch_fixture',livemode:false,payment_intent:'pi_fixture',currency:'usd',amount:35000,amount_refunded:35000,refunded:true};
 const evt={id:'evt_refund',type:'charge.refunded',livemode:false,data:{object:{id:charge.id}}};
 assert.deepEqual(await applyRefund(client,paid,evt,charge),{changed:true,status:'refunded'});
 assert.ok(calls.some(sql=>sql.includes('UPDATE course_entitlements')));
 assert.ok(calls.every(sql=>!sql.includes('DELETE')));
});
