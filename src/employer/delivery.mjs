import {randomUUID} from 'node:crypto';
import {openPayload} from '../auth/invitation-crypto.mjs';
import {transactionalMessage} from '../email/transactional.mjs';
// Each helper runs in an already scoped transaction. Commit lease before external delivery.
export async function leaseDelivery(client,employerId){
 await client.query("UPDATE delivery_outbox SET failed_at=now(),encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL WHERE employer_id=$1 AND sent_at IS NULL AND failed_at IS NULL AND attempts>=5 AND (lease_until IS NULL OR lease_until<=now())",[employerId]);
 const result=await client.query(`UPDATE delivery_outbox SET attempts=attempts+1,lease_id=$2,lease_until=now()+interval '5 minutes'
 WHERE (employer_id,id)=(SELECT employer_id,id FROM delivery_outbox WHERE employer_id=$1 AND sent_at IS NULL AND failed_at IS NULL AND attempts<5 AND next_attempt_at<=now() AND (lease_until IS NULL OR lease_until<=now()) ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE SKIP LOCKED)
 RETURNING id,entitlement_id,lease_id,encrypted_payload,attempts`,[employerId,randomUUID()]);
 return result.rows[0]??null;
}
export function deliveryMessage(job,employerId,key,origin){
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.origin!==origin)throw Error('Invalid public origin');
 const data=openPayload(job.encrypted_payload,key,employerId+':'+job.entitlement_id);
 // Fragment avoids sending token in initial HTTP request. Claim UI must explicitly POST it.
 return {...transactionalMessage({
  to:data.email,subject:'Your training invitation',heading:'Your employer has assigned training',
  paragraphs:['Use the link below to claim your assigned course access.'],
  action:{label:'Claim training access',url:origin+'/claim#'+data.token},
  closing:['This invitation expires after 72 hours. If you were not expecting this assignment, contact your employer.']
 }),idempotencyKey:job.id};
}
export async function finishDelivery(client,employerId,job,accepted){
 if(typeof accepted!=='boolean')throw new TypeError('Invalid delivery result');
 const result=await client.query(`UPDATE delivery_outbox SET
 sent_at=CASE WHEN $4 THEN now() ELSE sent_at END,
 failed_at=CASE WHEN NOT $4 AND attempts>=5 THEN now() ELSE failed_at END,
 encrypted_payload=CASE WHEN $4 OR attempts>=5 THEN ''::bytea ELSE encrypted_payload END,
 next_attempt_at=now()+least(60,power(2,attempts))*interval '1 minute',lease_id=NULL,lease_until=NULL
 WHERE employer_id=$1 AND id=$2 AND lease_id=$3 AND lease_until>now() AND sent_at IS NULL AND failed_at IS NULL`,[employerId,job.id,job.lease_id,accepted]);
 return result.rowCount===1;
}
