// Read-only employer payment ledger. An enrollment or access grant is not a payment.
const fail=code=>Object.assign(Error(code),{code});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const states=['pending','paid','refunded','review'],courses=['ground','air','sea','forklift'];
const pageLimit=100;
const queryKeys=(input,allowed)=>{
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!allowed.includes(k)))throw fail('INVALID_PURCHASE_FILTER');
};
const textSearch=v=>{if(typeof v!=='string'||/[\u0000-\u001f\u007f]/.test(v)||[...v.trim()].length>160)throw fail('INVALID_PURCHASE_FILTER');return v.trim();};
// Only the trusted checkout/refund adapter writes these events. For an
// inconsistent or incomplete order, never infer payment, refund or net amount.
// In particular, "review" may represent partial refund; the exact refund amount
// is not retained in this schema. Timestamp labels describe the local ledger.
const projection=where=>`WITH event_proof AS (
 SELECT order_id,min(processed_at) FILTER (WHERE event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded')) AS paid_event_at,
  max(processed_at) FILTER (WHERE event_type='charge.refunded') AS refund_event_at
 FROM payment_events WHERE employer_id=$1 AND event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded','charge.refunded')
 GROUP BY order_id
), source AS (
 SELECT p.id,p.amount_minor,p.currency,p.status AS stored_status,p.created_at,p.paid_at,e.name AS company,
  r.learner_first||' '||r.learner_last AS employee_name,r.course_key,ev.refund_event_at,ev.paid_event_at,
  p.stripe_payment_intent_id IS NOT NULL AS has_intent,
  coalesce(p.paid_at BETWEEN p.created_at AND statement_timestamp()
   AND ev.paid_event_at BETWEEN p.created_at AND p.paid_at
   AND starts_with(p.stripe_session_id,'cs_') AND starts_with(p.stripe_payment_intent_id,'pi_'),false) AS payment_confirmed
 FROM payment_orders p JOIN enrollment_requests r ON r.employer_id=p.employer_id AND r.id=p.request_id
 JOIN employers e ON e.id=p.employer_id LEFT JOIN event_proof ev ON ev.order_id=p.id
 WHERE p.employer_id=$1 ${where}
), normalized AS (
 SELECT *,CASE
  WHEN stored_status='pending' AND NOT has_intent AND paid_at IS NULL AND paid_event_at IS NULL AND refund_event_at IS NULL THEN 'pending'
  WHEN stored_status='paid' AND payment_confirmed AND refund_event_at IS NULL THEN 'paid'
  WHEN stored_status='refunded' AND payment_confirmed AND refund_event_at BETWEEN paid_at AND statement_timestamp() THEN 'refunded'
  ELSE 'review' END AS state
 FROM source
)`;
const fields=`'id',id,'employeeName',employee_name,'course',course_key,'amountMinor',amount_minor,'currency',currency,
 'status',state,'createdAt',created_at,'paidAt',CASE WHEN payment_confirmed THEN paid_at END,
 'refundRecordedAt',CASE WHEN state='refunded' THEN refund_event_at END`;
export function purchaseHistoryService(scoped){
 async function listPurchases(token,input={}){
  queryKeys(input,['search','course','status','limit','offset']);
  const {search='',course='',status='',limit=25,offset=0}=input,q=textSearch(search);
  if(!['',...courses,'other'].includes(course)||!['',...states].includes(status)||!Number.isSafeInteger(limit)||limit<1||limit>pageLimit||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_PURCHASE_FILTER');
  return scoped(token,async(c,e)=>{
   const {rows:[result]}=await c.query(`${projection('AND ($2=\'\' OR strpos(lower(r.learner_first||\' \'||r.learner_last),lower($2))>0 OR strpos(p.id::text,lower($2))>0) AND ($3=\'\' OR r.course_key=$3 OR ($3=\'other\' AND r.course_key NOT IN (\'ground\',\'air\',\'sea\',\'forklift\')))')},
    matched AS (SELECT * FROM normalized WHERE $4='' OR state=$4),
    page AS (SELECT * FROM matched ORDER BY created_at DESC,id LIMIT $5 OFFSET $6)
    SELECT (SELECT count(*) FROM matched) AS total,
     coalesce((SELECT jsonb_agg(jsonb_build_object(${fields}) ORDER BY created_at DESC,id) FROM page),'[]'::jsonb) AS orders,
     statement_timestamp() AS "retrievedAt"`,[e,q,course,status,limit,offset]);
   const total=Number(result.total);
   if(!Number.isSafeInteger(total)||total<0||!Array.isArray(result.orders)||result.orders.length!==Math.min(limit,Math.max(0,total-offset)))throw Error('Invalid purchase history');
   return {total,orders:result.orders,retrievedAt:result.retrievedAt};
  },false);
 }
 async function getPurchaseOrder(token,input){
  queryKeys(input,['id']);if(!uuid(input.id))throw fail('INVALID_PURCHASE_FILTER');
  return scoped(token,async(c,e)=>{
   const result=await c.query(`${projection('AND p.id=$2::uuid')}
    SELECT jsonb_build_object(${fields},'company',company) AS "order",statement_timestamp() AS "retrievedAt" FROM normalized`,[e,input.id.toLowerCase()]);
   if(result.rowCount!==1)throw fail('PURCHASE_ORDER_NOT_FOUND');
   return result.rows[0];
  },false);
 }
 return {listPurchases,getPurchaseOrder};
}
