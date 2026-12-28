import {queueCourseInvitation} from './invitations.mjs';
// Internal adapter: order must be loaded from trusted server-side pricing and tenant storage.
export async function createCheckout(stripe,order,origin){
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.origin!==origin||!Number.isSafeInteger(order.amount_minor)||order.amount_minor<=0||order.currency!=='usd'||order.status!=='pending')throw Error('Invalid checkout configuration');
 return stripe.checkout.sessions.create({
  mode:'payment',payment_method_types:['card'],
  line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:order.amount_minor,product_data:{name:'Hazardous materials training'}}}],
  client_reference_id:order.id,metadata:{order_id:order.id},
  success_url:origin+'/checkout?payment=return',cancel_url:origin+'/checkout?payment=cancelled'
 },{idempotencyKey:'hazmat-order-'+order.id});
}
export function verifyStripeEvent(stripe,rawBody,signature,secret){
 if(!Buffer.isBuffer(rawBody)||rawBody.length>262144||typeof signature!=='string'||!secret)throw Error('Invalid webhook');
 return stripe.webhooks.constructEvent(rawBody,signature,secret,300);
}
// Caller must verify webhook, retrieve current Stripe session, resolve tenant from trusted
// stored session mapping, and open a scoped transaction. Never use browser-supplied orders.
export async function fulfillCheckout(client,order,event,session,key,{liveMode=false,hold=false}={}){
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)||event.livemode!==liveMode||session.livemode!==liveMode||event.data?.object?.id!==session.id||session.id!==order.stripe_session_id||session.client_reference_id!==order.id||session.mode!=='payment'||session.payment_status!=='paid'||session.status!=='complete'||session.amount_total!==order.amount_minor||session.currency!==order.currency||typeof session.payment_intent!=='string'||!session.payment_intent.startsWith('pi_'))throw Error('Payment verification failed');
 const locked=await client.query('SELECT status,amount_minor,currency,stripe_session_id,stripe_payment_intent_id,request_id FROM payment_orders WHERE employer_id=$1 AND id=$2 FOR UPDATE',[order.employer_id,order.id]);
 const row=locked.rows[0];
 if(!row||row.amount_minor!==order.amount_minor||row.currency!==order.currency||row.stripe_session_id!==session.id||row.request_id!==order.request_id)throw Error('Order conflict');
 if(['paid','review','refunded'].includes(row.status)&&row.stripe_payment_intent_id===session.payment_intent)return {fulfilled:false};
 if(row.status!=='pending')throw Error('Order unavailable');
 const recorded=await client.query('INSERT INTO payment_events(employer_id,event_id,order_id,event_type) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING event_id',[order.employer_id,event.id,order.id,event.type]);
 if(recorded.rowCount!==1)throw Error('Payment event conflict');
 await client.query("UPDATE payment_orders SET status=$4,paid_at=now(),stripe_payment_intent_id=$3 WHERE employer_id=$1 AND id=$2",[order.employer_id,order.id,session.payment_intent,hold?'review':'paid']);
 const entitlement=await client.query('INSERT INTO course_entitlements(employer_id,request_id,payment_reference) VALUES ($1,$2,$3) RETURNING id',[order.employer_id,row.request_id,session.payment_intent]);
 if(!hold)await queueCourseInvitation(client,order.employer_id,entitlement.rows[0].id,key);
 return {fulfilled:true};
}
