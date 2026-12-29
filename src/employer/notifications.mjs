import {randomUUID} from 'node:crypto';
import {sealPayload,openPayload} from '../auth/invitation-crypto.mjs';
import {normalizeEmail} from '../auth/accounts.mjs';
import {transactionalMessage} from '../email/transactional.mjs';
import {isCalendarDate,renewalPlanningJoin,renewalTodaySql} from './renewal-planning.mjs';

// Internal transaction helpers. The caller establishes trusted tenant scope
// and holds the tenant advisory lock. Never expose these to an HTTP request.
const MODES={ground:'ground (49 CFR)',air:'air (IATA/ICAO)',sea:'sea (IMDG)'};
const context=(e,kind,id,contact)=>e+':renewal-v2:'+kind+':'+id+':'+contact;
const matchContact=(c,first,last,email)=>`lower(${c}.first_name)=lower(${first}) AND lower(${c}.last_name)=lower(${last}) AND lower(${c}.email)=lower(${email})`;

// Match the existing matrix identity rule for platform evidence and the exact
// saved contact ID for external evidence. A later same-mode record is NOT
// proof that it covers the same functions, requirements or validity period.
const RECORDS=`
 SELECT t.entitlement_id AS source_id,'platform' AS source,r.learner_email AS email,r.learner_first AS first,r.course_key,
  plan.due_on AS planning_date,c.id AS contact_id,e.revoked_at IS NOT NULL AS revoked,false AS withdrawn
 FROM platform_training_records t
 JOIN course_entitlements e ON e.employer_id=t.employer_id AND e.id=t.entitlement_id
 JOIN enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
 LEFT JOIN employee_contacts c ON c.employer_id=t.employer_id AND ${matchContact('c','r.learner_first','r.learner_last','r.learner_email')}
 ${renewalPlanningJoin}
 WHERE t.employer_id=$1
 UNION ALL
 SELECT x.id,'external',x.learner_email,x.learner_first,x.course_key,x.review_on,c.id,false,w.record_id IS NOT NULL
 FROM external_training_records x
 LEFT JOIN employee_contacts c ON c.employer_id=x.employer_id AND c.id=x.source_contact_id AND ${matchContact('c','x.learner_first','x.learner_last','x.learner_email')}
 LEFT JOIN external_training_withdrawals w ON w.employer_id=x.employer_id AND w.record_id=x.id
 WHERE x.employer_id=$1`;
const PREF=`SELECT * FROM renewal_notice_preferences WHERE employer_id=$1 AND enabled AND public.renewal_owner_verified()`;
const eligible=`r.planning_date<=${renewalTodaySql} AND (p.include_overdue OR r.planning_date>=p.enabled_on)
 AND r.contact_id IS NOT NULL AND r.email IS NOT NULL AND NOT r.revoked AND NOT r.withdrawn`;
const recordJoin=`((r.source='platform' AND r.source_id=n.entitlement_id) OR (r.source='external' AND r.source_id=n.external_record_id))`;
const reason=`CASE
 WHEN r.withdrawn THEN 'withdrawn'
 WHEN r.revoked THEN 'access_revoked'
 WHEN r.contact_id IS NULL OR r.contact_id IS DISTINCT FROM n.recipient_contact_id THEN 'contact_changed'
 WHEN r.planning_date IS DISTINCT FROM n.planning_date OR r.planning_date>${renewalTodaySql} THEN 'date_changed'
 WHEN p.employer_id IS NULL OR NOT (p.include_overdue OR r.planning_date>=p.enabled_on) THEN 'not_authorized'
 WHEN n.first_attempt_at<=now()-interval '23 hours' THEN 'retry_window'
 WHEN n.attempts>=5 THEN 'delivery_failed'
 ELSE NULL END`;

export async function queueRenewalNotices(client,employerId,key,limit=100){
 if(!Number.isInteger(limit)||limit<1||limit>500)throw new TypeError('Invalid batch size');
 const due=await client.query(`WITH records AS (${RECORDS}), preference AS (${PREF})
  SELECT r.source_id,r.source,r.email,r.first,r.course_key,to_char(r.planning_date,'YYYY-MM-DD') AS planning_date,r.contact_id
  FROM records r CROSS JOIN preference p WHERE ${eligible}
   AND NOT EXISTS(SELECT 1 FROM training_notification_outbox n WHERE n.employer_id=$1 AND ${recordJoin})
  ORDER BY r.planning_date,r.source,r.source_id LIMIT $2`,[employerId,limit]);
 let queued=0;
 for(const row of due.rows){
  if(!normalizeEmail(row.email))continue;
  const payload=sealPayload({email:normalizeEmail(row.email),first:row.first,course:row.course_key,date:row.planning_date},key,context(employerId,row.source,row.source_id,row.contact_id));
  const column=row.source==='platform'?'entitlement_id':'external_record_id';
  const result=await client.query(`INSERT INTO training_notification_outbox(employer_id,${column},planning_date,encrypted_payload,recipient_contact_id)
   VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,[employerId,row.source_id,row.planning_date,payload,row.contact_id]);
  queued+=result.rowCount;
 }
 return {queued};
}

export async function leaseRenewalNotice(client,employerId){
 // Never retire a lease another worker currently owns. In-flight dispatch
 // rechecks eligibility under the same tenant lock before contacting Resend.
 await client.query(`WITH records AS (${RECORDS}), preference AS (${PREF}), stopped AS (
  SELECT n.id,${reason} AS reason FROM training_notification_outbox n
  LEFT JOIN records r ON ${recordJoin} LEFT JOIN preference p ON true
  WHERE n.employer_id=$1 AND n.sent_at IS NULL AND n.failed_at IS NULL AND (n.lease_until IS NULL OR n.lease_until<=now())
 )
 UPDATE training_notification_outbox n SET failed_at=now(),encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL,stopped_reason=s.reason
 FROM (SELECT * FROM stopped WHERE reason IS NOT NULL LIMIT 100) s WHERE n.employer_id=$1 AND n.id=s.id`,[employerId]);
 // The persisted throttle works across worker replicas, not only a JS timer.
 const result=await client.query(`WITH records AS (${RECORDS}), preference AS (${PREF}), candidate AS (
  SELECT n.id FROM training_notification_outbox n JOIN records r ON ${recordJoin}
  CROSS JOIN preference p
  WHERE n.employer_id=$1 AND n.sent_at IS NULL AND n.failed_at IS NULL AND n.attempts<5 AND n.next_attempt_at<=now()
   AND (n.lease_until IS NULL OR n.lease_until<=now()) AND (n.first_attempt_at IS NULL OR n.first_attempt_at>now()-interval '23 hours')
   AND (p.last_leased_at IS NULL OR p.last_leased_at<=now()-interval '1 minute')
   AND ${eligible} AND n.planning_date=r.planning_date AND n.recipient_contact_id=r.contact_id
  ORDER BY n.next_attempt_at,n.id LIMIT 1 FOR UPDATE OF n SKIP LOCKED
 )
 UPDATE training_notification_outbox n SET attempts=n.attempts+1,lease_id=$2,lease_until=now()+interval '5 minutes',first_attempt_at=coalesce(n.first_attempt_at,now())
 FROM candidate c WHERE n.employer_id=$1 AND n.id=c.id
 RETURNING n.id,n.entitlement_id,n.external_record_id,n.recipient_contact_id,n.lease_id,n.encrypted_payload,n.attempts`,[employerId,randomUUID()]);
 if(!result.rowCount)return null;
 await client.query('UPDATE renewal_notice_preferences SET last_leased_at=now() WHERE employer_id=$1',[employerId]);
 return result.rows[0];
}

// Lease already committed. Run inside a fresh tenant-locked transaction,
// preserving the lock through the bounded provider call so an opt-out or
// contact/evidence mutation cannot succeed between preflight and dispatch.
export async function validateRenewalLease(client,employerId,job){
 const {rows:[row]}=await client.query(`WITH records AS (${RECORDS}), preference AS (${PREF})
  SELECT ${reason.replace("WHEN n.attempts>=5 THEN 'delivery_failed'","WHEN n.attempts>5 THEN 'delivery_failed'")} AS reason,
   r.email,r.first,r.course_key AS course,to_char(r.planning_date,'YYYY-MM-DD') AS date
  FROM training_notification_outbox n LEFT JOIN records r ON ${recordJoin} LEFT JOIN preference p ON true
  WHERE n.employer_id=$1 AND n.id=$2 AND n.lease_id=$3 AND n.lease_until>now() AND n.sent_at IS NULL AND n.failed_at IS NULL
  FOR UPDATE OF n`,[employerId,job.id,job.lease_id]);
 if(!row)return null;
 if(row.reason){
  await client.query(`UPDATE training_notification_outbox SET failed_at=now(),stopped_reason=$4,encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL
   WHERE employer_id=$1 AND id=$2 AND lease_id=$3`,[employerId,job.id,job.lease_id,row.reason]);
  return null;
 }
 return row;
}

export function renewalMessage(job,employerId,key,expected){
 const kind=job.entitlement_id?'platform':'external',id=job.entitlement_id??job.external_record_id;
 const data=openPayload(job.encrypted_payload,key,context(employerId,kind,id,job.recipient_contact_id));
 if(!expected||!Object.hasOwn(MODES,data.course)||!normalizeEmail(data.email)||!isCalendarDate(data.date)||
  data.email!==normalizeEmail(expected.email)||data.first!==expected.first||data.course!==expected.course||data.date!==expected.date)throw Error('Invalid notice identity');
 return {...transactionalMessage({
  to:data.email,subject:'Hazardous materials training: renewal review',heading:'Training renewal review',
  paragraphs:[`Hello ${data.first},`,`Your ${MODES[data.course]} hazardous materials training record has a renewal planning date of ${data.date}. Please contact your employer about next steps.`],
  closing:['This date is for planning. It is not a determination that your training or certification has expired.']
 }),idempotencyKey:job.id};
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
