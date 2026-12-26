import {randomUUID} from 'node:crypto';
import {sealPayload,openPayload} from '../auth/invitation-crypto.mjs';
import {renewalPlanningJoin,renewalTodaySql} from './renewal-planning.mjs';

// Internal transaction helpers. The caller establishes trusted tenant scope and
// owns commit/rollback. Never expose these to an HTTP request. A notice is due
// only once its planning date is reached; no advance-warning threshold is assumed.
const MODES={ground:'ground (49 CFR)',air:'air (IATA/ICAO)',sea:'sea (IMDG)'};
const context=(employerId,sourceId)=>employerId+':renewal:'+sourceId;

// A later completion by the same person (exact name and email) in the same mode
// makes the older record's reminder obsolete. Used only to withhold notices.
const SUPERSEDED=`
 WITH evidence AS (
  SELECT t.entitlement_id AS id,r.learner_first AS first,r.learner_last AS last,r.learner_email AS email,r.course_key,(t.completed_at AT TIME ZONE 'UTC')::date AS completed_on
  FROM platform_training_records t
  JOIN course_entitlements e ON e.employer_id=t.employer_id AND e.id=t.entitlement_id
  JOIN enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
  WHERE t.employer_id=$1 AND t.completed_at IS NOT NULL
  UNION ALL
  SELECT x.id,x.learner_first,x.learner_last,x.learner_email,x.course_key,x.completed_on
  FROM external_training_records x
  WHERE x.employer_id=$1 AND NOT EXISTS(SELECT 1 FROM external_training_withdrawals w WHERE w.employer_id=x.employer_id AND w.record_id=x.id)
 )
 SELECT old.id FROM evidence old JOIN evidence newer ON newer.course_key=old.course_key AND newer.completed_on>old.completed_on
  AND lower(newer.email)=lower(old.email) AND lower(newer.first)=lower(old.first) AND lower(newer.last)=lower(old.last)`;

// External evidence is mailed only while its directory contact still exists with
// the same address, so deleted contacts and replaced addresses get nothing.
const LIVE_CONTACT=`EXISTS(SELECT 1 FROM employee_contacts c WHERE c.employer_id=x.employer_id AND c.id=x.source_contact_id AND lower(c.email)=lower(x.learner_email))`;

const DUE=`
 SELECT t.entitlement_id AS source_id,'platform' AS source,r.learner_email AS email,r.learner_first AS first,r.course_key,plan.due_on::text AS planning_date
 FROM platform_training_records t
 JOIN course_entitlements e ON e.employer_id=t.employer_id AND e.id=t.entitlement_id
 JOIN enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
 ${renewalPlanningJoin}
 WHERE t.employer_id=$1 AND e.revoked_at IS NULL AND plan.due_on<=plan.as_of
  AND NOT EXISTS(SELECT 1 FROM training_notification_outbox n WHERE n.employer_id=t.employer_id AND n.entitlement_id=t.entitlement_id)
 UNION ALL
 SELECT x.id,'external',x.learner_email,x.learner_first,x.course_key,x.review_on::text
 FROM external_training_records x
 WHERE x.employer_id=$1 AND x.learner_email IS NOT NULL AND x.review_on<=${renewalTodaySql}
  AND ${LIVE_CONTACT}
  AND NOT EXISTS(SELECT 1 FROM external_training_withdrawals w WHERE w.employer_id=x.employer_id AND w.record_id=x.id)
  AND NOT EXISTS(SELECT 1 FROM training_notification_outbox n WHERE n.employer_id=x.employer_id AND n.external_record_id=x.id)`;

export async function queueRenewalNotices(client,employerId,key,limit=100){
 if(!Number.isInteger(limit)||limit<1||limit>500)throw new TypeError('Invalid batch size');
 const due=await client.query(`SELECT * FROM (${DUE}) due WHERE source_id NOT IN (${SUPERSEDED}) ORDER BY planning_date,source_id LIMIT $2`,[employerId,limit]);
 let queued=0;
 for(const row of due.rows){
  const payload=sealPayload({email:row.email,first:row.first,course:row.course_key,date:row.planning_date},key,context(employerId,row.source_id));
  const column=row.source==='platform'?'entitlement_id':'external_record_id';
  const result=await client.query(`INSERT INTO training_notification_outbox(employer_id,${column},planning_date,encrypted_payload) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[employerId,row.source_id,row.planning_date,payload]);
  queued+=result.rowCount;
 }
 return {queued};
}

export async function leaseRenewalNotice(client,employerId){
 // Retire notices that are exhausted, withdrawn, superseded, for revoked access
 // or addressed to a deleted or changed contact.
 await client.query(`UPDATE training_notification_outbox n SET failed_at=now(),encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL,
 stopped_reason=CASE
  WHEN EXISTS(SELECT 1 FROM external_training_withdrawals w WHERE w.employer_id=n.employer_id AND w.record_id=n.external_record_id) THEN 'withdrawn'
  WHEN EXISTS(SELECT 1 FROM course_entitlements e WHERE e.employer_id=n.employer_id AND e.id=n.entitlement_id AND e.revoked_at IS NOT NULL) THEN 'access_revoked'
  WHEN EXISTS(SELECT 1 FROM external_training_records x WHERE x.employer_id=n.employer_id AND x.id=n.external_record_id AND NOT ${LIVE_CONTACT}) THEN 'contact_changed'
  WHEN coalesce(n.entitlement_id,n.external_record_id) IN (${SUPERSEDED}) THEN 'superseded'
  ELSE 'delivery_failed' END
 WHERE n.employer_id=$1 AND n.sent_at IS NULL AND n.failed_at IS NULL AND (
  (n.attempts>=5 AND (n.lease_until IS NULL OR n.lease_until<=now()))
  OR EXISTS(SELECT 1 FROM external_training_withdrawals w WHERE w.employer_id=n.employer_id AND w.record_id=n.external_record_id)
  OR EXISTS(SELECT 1 FROM course_entitlements e WHERE e.employer_id=n.employer_id AND e.id=n.entitlement_id AND e.revoked_at IS NOT NULL)
  OR EXISTS(SELECT 1 FROM external_training_records x WHERE x.employer_id=n.employer_id AND x.id=n.external_record_id AND NOT ${LIVE_CONTACT})
  OR coalesce(n.entitlement_id,n.external_record_id) IN (${SUPERSEDED}))`,[employerId]);
 const result=await client.query(`UPDATE training_notification_outbox SET attempts=attempts+1,lease_id=$2,lease_until=now()+interval '5 minutes'
 WHERE (employer_id,id)=(SELECT employer_id,id FROM training_notification_outbox WHERE employer_id=$1 AND sent_at IS NULL AND failed_at IS NULL AND attempts<5 AND next_attempt_at<=now() AND (lease_until IS NULL OR lease_until<=now()) ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE SKIP LOCKED)
 RETURNING id,entitlement_id,external_record_id,lease_id,encrypted_payload,attempts`,[employerId,randomUUID()]);
 return result.rows[0]??null;
}

export function renewalMessage(job,employerId,key){
 const data=openPayload(job.encrypted_payload,key,context(employerId,job.entitlement_id??job.external_record_id));
 const mode=MODES[data.course];
 if(!mode)throw Error('Unsupported course');
 return {to:data.email,subject:'Hazardous materials training: renewal review',
  text:`Hello ${data.first},\n\nYour ${mode} hazardous materials training record has a renewal planning date of ${data.date}. Please contact your employer about next steps.\n\nThis date is for planning. It is not a determination that your training or certification has expired.`,
  idempotencyKey:job.id};
}

export async function finishRenewalNotice(client,employerId,job,accepted){
 if(typeof accepted!=='boolean')throw new TypeError('Invalid delivery result');
 const result=await client.query(`UPDATE training_notification_outbox SET
 sent_at=CASE WHEN $4 THEN now() ELSE sent_at END,
 failed_at=CASE WHEN NOT $4 AND attempts>=5 THEN now() ELSE failed_at END,
 stopped_reason=CASE WHEN NOT $4 AND attempts>=5 THEN 'delivery_failed' ELSE stopped_reason END,
 encrypted_payload=CASE WHEN $4 OR attempts>=5 THEN ''::bytea ELSE encrypted_payload END,
 next_attempt_at=now()+least(60,power(2,attempts))*interval '1 minute',lease_id=NULL,lease_until=NULL
 WHERE employer_id=$1 AND id=$2 AND lease_id=$3 AND lease_until>now() AND sent_at IS NULL AND failed_at IS NULL`,[employerId,job.id,job.lease_id,accepted]);
 return result.rowCount===1;
}
