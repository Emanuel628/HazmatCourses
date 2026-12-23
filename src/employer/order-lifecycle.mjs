// Internal helpers: caller owns tenant authorization and transaction boundaries.
export async function prepareOrder(client,employerId,requestId,priceCatalog){
 const request=await client.query('SELECT course_key FROM enrollment_requests WHERE employer_id=$1 AND id=$2 FOR UPDATE',[employerId,requestId]);
 if(request.rowCount!==1)throw Error('Request unavailable');
 const existing=await client.query('SELECT id,employer_id,request_id,amount_minor,currency,status,stripe_session_id FROM payment_orders WHERE employer_id=$1 AND request_id=$2',[employerId,requestId]);
 if(existing.rowCount)return existing.rows[0];
 const course=request.rows[0].course_key;
 const amount=priceCatalog instanceof Map?priceCatalog.get(course):undefined;
 if(!Number.isSafeInteger(amount)||amount<=0||amount>2147483647)throw Error('Course price unavailable');
 const result=await client.query("INSERT INTO payment_orders(employer_id,request_id,amount_minor,currency) VALUES ($1,$2,$3,'usd') RETURNING id,employer_id,request_id,amount_minor,currency,status,stripe_session_id",[employerId,requestId,amount]);
 return result.rows[0];
}
export async function bindCheckout(client,order,session){
 if(typeof session.id!=='string'||!/^cs_(test|live)_[A-Za-z0-9]+$/.test(session.id)||session.client_reference_id!==order.id||session.amount_total!==order.amount_minor||session.currency!==order.currency||session.mode!=='payment')throw Error('Checkout mismatch');
 const result=await client.query("UPDATE payment_orders SET stripe_session_id=$3 WHERE employer_id=$1 AND id=$2 AND status='pending' AND amount_minor=$4 AND currency=$5 AND (stripe_session_id IS NULL OR stripe_session_id=$3) RETURNING id",[order.employer_id,order.id,session.id,order.amount_minor,order.currency]);
 if(result.rowCount!==1)throw Error('Order conflict');
}
export async function purchaseHistory(client,employerId,limit=50,offset=0){
 if(!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw Error('Invalid pagination');
 const result=await client.query('SELECT p.id,p.amount_minor,p.currency,p.status,p.created_at,p.paid_at,r.course_key FROM payment_orders p JOIN enrollment_requests r ON r.employer_id=p.employer_id AND r.id=p.request_id WHERE p.employer_id=$1 ORDER BY p.created_at DESC,p.id LIMIT $2 OFFSET $3',[employerId,limit,offset]);
 return result.rows;
}
