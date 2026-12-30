import {createHash} from 'node:crypto';
import {checkoutUrl} from './stripe-client.mjs';
import {fulfillCheckout,verifyStripeEvent} from './payments.mjs';
import {applyRefund} from './refunds.mjs';
import {leaseDelivery,deliveryMessage,finishDelivery} from './delivery.mjs';
const fail=code=>Object.assign(Error(code),{code});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const tokenValid=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const digest=v=>createHash('sha256').update(v).digest();
const checkoutEvent=type=>['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(type);
const validId=(v,prefix)=>typeof v==='string'&&v.length<=255&&v.startsWith(prefix)&&/^[A-Za-z0-9_]+$/.test(v);
export function paymentService({pool,stripe,config,origin,revision,forkliftRevision,sendEmail}){
 if(!pool||!stripe||!config||!/^https:\/\/[^/]+$/.test(origin)||!/^[a-f0-9]{16}$/.test(revision)||typeof sendEmail!=='function')throw Error('Invalid payment service');
 const courses={ground:{revision,amount:config.amount,title:'DOT / 49 CFR hazardous materials training'}};
 if(config.forkliftAmount!==undefined){
  if(!/^[a-f0-9]{16}$/.test(forkliftRevision)||!Number.isSafeInteger(config.forkliftAmount)||config.forkliftAmount<50)throw Error('Invalid forklift checkout configuration');
  courses.forklift={revision:forkliftRevision,amount:config.forkliftAmount,title:'Forklift operator theory'};
 }
 const offer=course=>Object.hasOwn(courses,course)?courses[course]:null;
 const enabled=Object.entries(courses).map(([course,v])=>({course,revision:v.revision,amount:v.amount}));
 async function transaction(work){
  const client=await pool.connect();let broken=false;
  try{await client.query('BEGIN');const result=await work(client);await client.query('COMMIT');return result;}
  catch(e){try{await client.query('ROLLBACK');}catch{broken=true;}throw e;}
  finally{client.release(broken);}
 }
 async function scope(client,tenant){await client.query("SELECT set_config('app.employer_id',$1,true)",[tenant]);}
 async function employer(token,work){
  if(!tokenValid(token))throw fail('UNAUTHENTICATED');
  return transaction(async c=>{
   const {rows:[auth]}=await c.query("SELECT o.employer_id FROM sessions s JOIN accounts a ON a.id=s.account_id JOIN employer_owners o ON o.account_id=a.id WHERE s.token_hash=$1 AND (a.verified_at IS NOT NULL OR a.password_login_enabled) AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes'",[digest(token)]);
   if(!auth)throw fail('UNAUTHENTICATED');
   await scope(c,auth.employer_id);
   return work(c,auth.employer_id);
  });
 }
 async function tenantTransaction(tenant,work){return transaction(async c=>{await scope(c,tenant);return work(c);});}
 async function released(client,course,rev){return !!offer(course)&&offer(course).revision===rev&&(await client.query("SELECT 1 FROM approved_learning_releases WHERE course_key=$1 AND curriculum_revision=$2",[course,rev])).rowCount===1;}
 async function list(token,{offset=0}={}){
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_CHECKOUT');
  return employer(token,async(c,e)=>{
   const {rows:[data]}=await c.query("WITH offers AS (SELECT o.* FROM jsonb_to_recordset($2::jsonb) AS o(course text,revision text,amount integer) JOIN approved_learning_releases l ON l.course_key=o.course AND l.curriculum_revision=o.revision), pending AS (SELECT r.id,r.learner_first||' '||r.learner_last AS employee,r.course_key,coalesce(p.amount_minor,o.amount) AS amount, CASE WHEN p.id IS NULL THEN 'ready' ELSE 'pending' END AS state FROM enrollment_requests r JOIN offers o ON o.course=r.course_key LEFT JOIN payment_orders p ON p.employer_id=r.employer_id AND p.request_id=r.id WHERE r.employer_id=$1 AND (p.id IS NULL OR (p.status='pending' AND p.checkout_revision=o.revision AND p.processor_live=$3))) SELECT EXISTS(SELECT 1 FROM offers) AS available,(SELECT count(*) FROM pending)::integer AS total,coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY employee,id) FROM (SELECT * FROM pending ORDER BY employee,id LIMIT 25 OFFSET $4) page),'[]'::jsonb) AS requests",[e,JSON.stringify(enabled),config.live,offset]);
   if(!data.available)return {configured:true,available:false,requests:[],total:0};
   return {configured:true,available:true,requests:data.requests,total:data.total,live:config.live};
  });
 }
 async function reserve(token,requestId,expectedAmount){
  return employer(token,async(c,e)=>{
   // Serialize preparation per employer, shared by all API replicas.
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1::text,0))',[e]);
   const {rows:[request]}=await c.query("SELECT id,course_key FROM enrollment_requests WHERE employer_id=$1 AND id=$2",[e,requestId]);
   if(!request||!offer(request.course_key))throw fail('CHECKOUT_NOT_FOUND');
   const selected=offer(request.course_key);
   if(!await released(c,request.course_key,selected.revision))throw fail('CHECKOUT_UNAVAILABLE');
   let {rows:[order]}=await c.query('SELECT * FROM payment_orders WHERE employer_id=$1 AND request_id=$2 FOR UPDATE',[e,requestId]);
   if(!order){
    if(expectedAmount!==selected.amount)throw fail('CHECKOUT_CONFLICT');
    ({rows:[order]}=await c.query("INSERT INTO payment_orders(employer_id,request_id,amount_minor,currency,checkout_revision,processor_live) VALUES($1,$2,$3,'usd',$4,$5) RETURNING *",[e,requestId,selected.amount,selected.revision,config.live]));
   }
   if(order.status!=='pending'||order.checkout_revision!==selected.revision||order.processor_live!==config.live||order.amount_minor!==expectedAmount||order.currency!=='usd')throw fail('CHECKOUT_CONFLICT');
   let {rows:[attempt]}=await c.query('SELECT * FROM payment_checkout_attempts WHERE employer_id=$1 AND order_id=$2 AND expired_at IS NULL FOR UPDATE',[e,order.id]);
   if(!attempt)({rows:[attempt]}=await c.query('INSERT INTO payment_checkout_attempts(employer_id,order_id) VALUES($1,$2) RETURNING *',[e,order.id]));
   if(order.stripe_session_id!==attempt.session_id)throw fail('CHECKOUT_CONFLICT');
   return {order,attempt,selected};
  });
 }
 function sessionMatches(session,order,attempt){
  return validId(session?.id,config.live?'cs_live_':'cs_test_')&&session.livemode===config.live&&session.mode==='payment'&&session.client_reference_id===order.id&&session.metadata?.order_id===order.id&&session.metadata?.attempt_id===attempt.id&&session.amount_total===order.amount_minor&&session.currency===order.currency&&(!attempt.session_id||session.id===attempt.session_id);
 }
 async function current(client,tenant,orderId,attemptId){
  const {rows:[order]}=await client.query('SELECT p.*,r.course_key FROM payment_orders p JOIN enrollment_requests r ON r.employer_id=p.employer_id AND r.id=p.request_id WHERE p.employer_id=$1 AND p.id=$2 FOR UPDATE OF p',[tenant,orderId]);
  const {rows:[attempt]}=await client.query('SELECT * FROM payment_checkout_attempts WHERE employer_id=$1 AND order_id=$2 AND id=$3 FOR UPDATE',[tenant,orderId,attemptId]);
  if(!order||!attempt||order.processor_live!==config.live||attempt.expired_at)throw fail('CHECKOUT_CONFLICT');
  return {order,attempt};
 }
 async function bind(client,tenant,order,attempt,session){
  if(!sessionMatches(session,order,attempt))throw fail('CHECKOUT_CONFLICT');
  if(attempt.session_id===session.id&&order.stripe_session_id===session.id)return;
  if(order.status!=='pending'||attempt.session_id||order.stripe_session_id)throw fail('CHECKOUT_CONFLICT');
  await client.query('UPDATE payment_checkout_attempts SET session_id=$3 WHERE employer_id=$1 AND id=$2',[tenant,attempt.id,session.id]);
  await client.query('UPDATE payment_orders SET stripe_session_id=$3 WHERE employer_id=$1 AND id=$2',[tenant,order.id,session.id]);
  attempt.session_id=session.id;order.stripe_session_id=session.id;
 }
 async function start(token,input){
  if(!input||Object.keys(input).length!==2||!uuid(input.requestId)||!Number.isSafeInteger(input.expectedAmount)||input.expectedAmount<50)throw fail('INVALID_CHECKOUT');
  for(let round=0;round<2;round++){
   const {order,attempt,selected}=await reserve(token,input.requestId,input.expectedAmount);
   let session;
   if(attempt.session_id)session=await stripe.checkout.sessions.retrieve(attempt.session_id);
   else{
    // Stripe v1 idempotency keys are retained for at least 24h. An ambiguous
    // older create is never retried automatically, because it could charge twice.
    if(Date.now()-new Date(attempt.created_at).getTime()>=23*60*60*1000)throw fail('CHECKOUT_RECONCILE');
    session=await stripe.checkout.sessions.create({mode:'payment',payment_method_types:['card'],adaptive_pricing:{enabled:false},
     line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:order.amount_minor,product_data:{name:selected.title}}}],
     client_reference_id:order.id,metadata:{order_id:order.id,attempt_id:attempt.id},
     payment_intent_data:{metadata:{order_id:order.id,attempt_id:attempt.id}},
     success_url:origin+'/app#employer-live-purchases',cancel_url:origin+'/app#employer-live-purchases'},
    {idempotencyKey:'hazmat-checkout-'+attempt.id});
   }
   if(!sessionMatches(session,order,attempt))throw fail('CHECKOUT_CONFLICT');
   if(session.status==='expired'&&session.payment_status==='unpaid'){
    if(session.payment_intent){
     const intent=await stripe.paymentIntents.retrieve(session.payment_intent);
     if(intent.id!==session.payment_intent||intent.livemode!==config.live||intent.status!=='canceled'||intent.amount_received!==0)throw fail('CHECKOUT_RECONCILE');
    }
    await employer(token,async(c,e)=>{
     if(e!==order.employer_id)throw fail('CHECKOUT_NOT_FOUND');
     const latest=await current(c,e,order.id,attempt.id);
     if(latest.order.status!=='pending')throw fail('CHECKOUT_CONFLICT');
     await bind(c,e,latest.order,latest.attempt,session);
     await c.query('UPDATE payment_checkout_attempts SET expired_at=now() WHERE employer_id=$1 AND id=$2',[e,attempt.id]);
     await c.query('UPDATE payment_orders SET stripe_session_id=NULL WHERE employer_id=$1 AND id=$2',[e,order.id]);
    });
    continue;
   }
   if(session.status!=='open'||session.payment_status!=='unpaid'||!checkoutUrl(session))throw fail('CHECKOUT_RECONCILE');
   await employer(token,async(c,e)=>{
    if(e!==order.employer_id)throw fail('CHECKOUT_NOT_FOUND');
    const latest=await current(c,e,order.id,attempt.id);
    if(latest.order.status!=='pending')throw fail('CHECKOUT_CONFLICT');
    await bind(c,e,latest.order,latest.attempt,session);
   });
   return {url:checkoutUrl(session),amountMinor:order.amount_minor,currency:'usd',live:config.live};
  }
  throw fail('CHECKOUT_RECONCILE');
 }
 async function locateAttempt(attemptId){
  if(!uuid(attemptId))return null;
  return (await pool.query('SELECT * FROM public.lookup_checkout_attempt($1)',[attemptId])).rows[0]??null;
 }
 async function locateIntent(intent){
  if(!validId(intent,'pi_'))return null;
  return (await pool.query('SELECT * FROM public.lookup_payment_intent($1)',[intent])).rows[0]??null;
 }
 async function chargeFor(session){
  if(!validId(session.payment_intent,'pi_'))throw Error('Payment intent unavailable');
  const intent=await stripe.paymentIntents.retrieve(session.payment_intent);
  if(intent.id!==session.payment_intent||intent.livemode!==config.live||intent.status!=='succeeded'||intent.amount!==session.amount_total||intent.amount_received!==session.amount_total||intent.currency!==session.currency||!validId(intent.latest_charge,'ch_'))throw Error('Payment not confirmed');
  const charge=await stripe.charges.retrieve(intent.latest_charge);
  if(charge.id!==intent.latest_charge||charge.livemode!==config.live||charge.payment_intent!==intent.id||charge.currency!==intent.currency||charge.amount!==intent.amount||charge.amount_captured!==intent.amount||charge.paid!==true||charge.captured!==true||charge.status!=='succeeded'||!Number.isSafeInteger(charge.amount_refunded)||charge.amount_refunded<0||charge.amount_refunded>charge.amount)throw Error('Charge not confirmed');
  return charge;
 }
 async function processEvent(event){
  if(event.livemode!==config.live)return {ignored:true};
  if(checkoutEvent(event.type)){
   const session=await stripe.checkout.sessions.retrieve(event.data?.object?.id);
   if(session.id!==event.data?.object?.id||session.livemode!==config.live)throw Error('Stripe event mismatch');
   const attemptId=session.metadata?.attempt_id,mapping=await locateAttempt(attemptId);
   if(!mapping)return {ignored:true};
   if(session.payment_status!=='paid'||session.status!=='complete')return {ignored:true};
   const charge=await chargeFor(session);
   return tenantTransaction(mapping.tenant,async c=>{
    const {order,attempt}=await current(c,mapping.tenant,mapping.order_id,attemptId);
    if(!sessionMatches(session,order,attempt))throw Error('Payment order mismatch');
    await bind(c,mapping.tenant,order,attempt,session);
    if(order.stripe_charge_id&&order.stripe_charge_id!==charge.id)throw Error('Charge conflict');
    const hold=charge.amount_refunded>0||charge.disputed===true||!await released(c,order.course_key,order.checkout_revision);
    const result=await fulfillCheckout(c,order,event,session,config.invitationKey,{liveMode:config.live,hold});
    await c.query('UPDATE payment_orders SET stripe_charge_id=$3 WHERE employer_id=$1 AND id=$2',[mapping.tenant,order.id,charge.id]);
    // Payment and refund notifications can arrive out of order. If current
    // processor state is already refunded, do not leave an earlier grant usable.
    if(hold&&order.status==='paid')await c.query("UPDATE payment_orders SET status='review' WHERE employer_id=$1 AND id=$2",[mapping.tenant,order.id]);
    return result;
   });
  }
  if(['charge.dispute.created','charge.dispute.updated','charge.dispute.closed','charge.dispute.funds_withdrawn','charge.dispute.funds_reinstated'].includes(event.type)){
   // A current dispute always requires operator reconciliation, even if it
   // was closed in the merchant's favor. Never reactivate access automatically.
   const dispute=await stripe.disputes.retrieve(event.data?.object?.id);
   if(dispute.id!==event.data?.object?.id||dispute.livemode!==config.live||!validId(dispute.charge,'ch_')||
      !Number.isSafeInteger(dispute.amount)||dispute.amount<=0)throw Error('Dispute mismatch');
   const charge=await stripe.charges.retrieve(dispute.charge);
   if(charge.id!==dispute.charge||charge.livemode!==config.live||charge.currency!==dispute.currency||dispute.amount>charge.amount||!validId(charge.payment_intent,'pi_')||
      (dispute.payment_intent&&dispute.payment_intent!==charge.payment_intent))throw Error('Dispute charge mismatch');
   const mapping=await locateIntent(charge.payment_intent);
   if(!mapping){
    const intent=await stripe.paymentIntents.retrieve(charge.payment_intent);
    if(intent.id===charge.payment_intent&&await locateAttempt(intent.metadata?.attempt_id))throw Error('Payment event pending');
    return {ignored:true};
   }
   return tenantTransaction(mapping.tenant,async c=>{
    const {rows:[order]}=await c.query('SELECT * FROM payment_orders WHERE employer_id=$1 AND id=$2 FOR UPDATE',[mapping.tenant,mapping.order_id]);
    if(!order||order.processor_live!==config.live||order.stripe_charge_id!==charge.id||order.stripe_payment_intent_id!==charge.payment_intent||order.currency!==charge.currency||order.amount_minor!==charge.amount||!['paid','review','refunded'].includes(order.status))throw Error('Dispute order mismatch');
    const recorded=await c.query('INSERT INTO payment_events(employer_id,event_id,order_id,event_type) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING event_id',[mapping.tenant,event.id,order.id,event.type]);
    if(!recorded.rowCount)return {changed:false};
    if(order.status==='paid')await c.query("UPDATE payment_orders SET status='review' WHERE employer_id=$1 AND id=$2",[mapping.tenant,order.id]);
    // Pending encrypted invitations are no longer useful; retain delivery history.
    await c.query("UPDATE delivery_outbox SET failed_at=now(),encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL WHERE employer_id=$1 AND entitlement_id IN (SELECT id FROM course_entitlements WHERE employer_id=$1 AND request_id=$2) AND sent_at IS NULL AND failed_at IS NULL",[mapping.tenant,order.request_id]);
    return {changed:true,status:order.status==='refunded'?'refunded':'review'};
   });
  }
  if(event.type==='charge.refunded'){
   const charge=await stripe.charges.retrieve(event.data?.object?.id);
   if(charge.id!==event.data?.object?.id||charge.livemode!==config.live||!validId(charge.payment_intent,'pi_'))throw Error('Refund mismatch');
   const mapping=await locateIntent(charge.payment_intent);
   if(!mapping){
    const intent=await stripe.paymentIntents.retrieve(charge.payment_intent);
    if(intent.id===charge.payment_intent&&await locateAttempt(intent.metadata?.attempt_id))throw Error('Payment event pending');
    return {ignored:true};
   }
   return tenantTransaction(mapping.tenant,async c=>{
    const {rows:[order]}=await c.query('SELECT * FROM payment_orders WHERE employer_id=$1 AND id=$2 FOR UPDATE',[mapping.tenant,mapping.order_id]);
    if(!order||order.processor_live!==config.live||order.stripe_charge_id!==charge.id)throw Error('Refund order mismatch');
    return applyRefund(c,order,event,charge,{liveMode:config.live});
   });
  }
  return {ignored:true};
 }
 async function webhook(req,res){
  const respond=(status,payload)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(payload));
  if(req.method!=='POST')return respond(405,{error:'METHOD_NOT_ALLOWED'});
  let raw,event;
  try{const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>262144)return respond(413,{error:'INVALID_WEBHOOK'});chunks.push(chunk);}raw=Buffer.concat(chunks);event=verifyStripeEvent(stripe,raw,req.headers['stripe-signature'],config.webhookSecret);}
  catch{return respond(400,{error:'INVALID_WEBHOOK'});}
  try{await processEvent(event);return respond(200,{received:true});}
  catch{return respond(503,{error:'PROCESSING_UNAVAILABLE'});}
 }
 let deliveryBusy=false;
 async function deliverOnce(){
  if(deliveryBusy)return 'busy';deliveryBusy=true;
  try{
   const {rows:[next]}=await pool.query('SELECT public.next_invitation_tenant() AS tenant');
   if(!next?.tenant)return 'empty';
   const tenant=next.tenant,job=await tenantTransaction(tenant,c=>leaseDelivery(c,tenant));
   if(!job)return 'empty';
   const active=await tenantTransaction(tenant,async c=>{
    const {rowCount}=await c.query("SELECT 1 FROM delivery_outbox d JOIN course_entitlements e ON e.employer_id=d.employer_id AND e.id=d.entitlement_id JOIN payment_orders p ON p.employer_id=e.employer_id AND p.request_id=e.request_id JOIN enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id WHERE d.employer_id=$1 AND d.id=$2 AND d.lease_id=$3 AND d.lease_until>now() AND d.sent_at IS NULL AND d.failed_at IS NULL AND e.revoked_at IS NULL AND e.claimed_account_id IS NULL AND p.status='paid' AND p.stripe_payment_intent_id=e.payment_reference AND p.processor_live=$4 AND EXISTS(SELECT 1 FROM jsonb_to_recordset($5::jsonb) AS o(course text,revision text,amount integer) JOIN approved_learning_releases l ON l.course_key=o.course AND l.curriculum_revision=o.revision WHERE o.course=r.course_key AND o.revision=p.checkout_revision) AND EXISTS(SELECT 1 FROM course_access_tokens t WHERE t.employer_id=e.employer_id AND t.entitlement_id=e.id AND t.expires_at>now() AND t.consumed_at IS NULL)",[tenant,job.id,job.lease_id,config.live,JSON.stringify(enabled)]);
    return rowCount===1;
   });
   let accepted=false;
   if(active){try{const message=deliveryMessage(job,tenant,config.invitationKey,origin);await sendEmail(message,{idempotencyKey:'training-invitation-'+message.idempotencyKey,signal:AbortSignal.timeout(30000)});accepted=true;}catch{}}
   await tenantTransaction(tenant,c=>finishDelivery(c,tenant,job,accepted));
   return accepted?'sent':'retry';
  }finally{deliveryBusy=false;}
 }
 return Object.freeze({list,start,webhook,processEvent,deliverOnce});
}
