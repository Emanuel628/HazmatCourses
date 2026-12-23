// Caller must verify the signed event and retrieve the current charge from Stripe.
// Run inside a trusted tenant-scoped transaction. Preserve training evidence.
export async function applyRefund(client,order,event,charge,{liveMode=false}={}){
 if(event.type!=='charge.refunded'||event.livemode!==liveMode||charge.livemode!==liveMode||event.data?.object?.id!==charge.id||charge.payment_intent!==order.stripe_payment_intent_id||charge.currency!==order.currency||charge.amount!==order.amount_minor||!Number.isSafeInteger(charge.amount_refunded)||charge.amount_refunded<=0||charge.amount_refunded>charge.amount)throw Error('Refund verification failed');
 const row=(await client.query('SELECT status,stripe_payment_intent_id,request_id,amount_minor,currency FROM payment_orders WHERE employer_id=$1 AND id=$2 FOR UPDATE',[order.employer_id,order.id])).rows[0];
 if(!row||row.stripe_payment_intent_id!==charge.payment_intent||row.amount_minor!==charge.amount||row.currency!==charge.currency||!['paid','review','refunded'].includes(row.status))throw Error('Order conflict');
 if(row.status==='refunded')return {changed:false};
 const recorded=await client.query('INSERT INTO payment_events(employer_id,event_id,order_id,event_type) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING event_id',[order.employer_id,event.id,order.id,event.type]);
 if(!recorded.rowCount)return {changed:false};
 const full=charge.refunded===true&&charge.amount_refunded===charge.amount;
 await client.query('UPDATE payment_orders SET status=$3 WHERE employer_id=$1 AND id=$2',[order.employer_id,order.id,full?'refunded':'review']);
 if(full){
  await client.query('UPDATE course_entitlements SET revoked_at=coalesce(revoked_at,now()) WHERE employer_id=$1 AND request_id=$2',[order.employer_id,row.request_id]);
  await client.query("UPDATE delivery_outbox SET failed_at=now(),encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL WHERE employer_id=$1 AND entitlement_id IN (SELECT id FROM course_entitlements WHERE employer_id=$1 AND request_id=$2) AND sent_at IS NULL AND failed_at IS NULL",[order.employer_id,row.request_id]);
 }
 return {changed:true,status:full?'refunded':'review'};
}
