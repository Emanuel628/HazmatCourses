import {readNoticePreferences} from './notice-preferences.mjs';
// Read-only renewal notice history. Runs inside contactService's authenticated,
// tenant-scoped transaction and never reads or returns the encrypted recipient.
const statusSql=`CASE WHEN n.sent_at IS NOT NULL THEN 'sent' WHEN n.failed_at IS NOT NULL THEN 'stopped' ELSE 'waiting' END`;
const source=`FROM training_notification_outbox n
 LEFT JOIN course_entitlements e ON e.employer_id=n.employer_id AND e.id=n.entitlement_id
 LEFT JOIN enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
 LEFT JOIN external_training_records x ON x.employer_id=n.employer_id AND x.id=n.external_record_id
 WHERE n.employer_id=$1`;
const fail=code=>Object.assign(new Error(code),{code});

export function noticeStatusService(scoped){
 async function listNotices(token,{status='',limit=25,offset=0}={}){
  if(!['','waiting','sent','stopped'].includes(status)||!Number.isSafeInteger(limit)||limit<1||limit>50||
   !Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  return scoped(token,async(c,e)=>{
   const result=await c.query(`WITH notices AS (
    SELECT n.id,coalesce(r.learner_first,x.learner_first) AS first,coalesce(r.learner_last,x.learner_last) AS last,
     coalesce(r.course_key,x.course_key) AS course,
     CASE WHEN n.entitlement_id IS NULL THEN 'external' ELSE 'platform' END AS source,
     n.planning_date AS "planningDate",${statusSql} AS status,n.stopped_reason AS reason,n.attempts,
     n.created_at AS "queuedAt",n.sent_at AS "sentAt",n.failed_at AS "stoppedAt"
    ${source}
   ), filtered AS (SELECT * FROM notices WHERE $2='' OR status=$2),
   page AS (SELECT * FROM filtered ORDER BY "queuedAt" DESC,id LIMIT $3 OFFSET $4)
   SELECT (SELECT count(*) FROM filtered) AS total,
    (SELECT jsonb_build_object('waiting',count(*) FILTER (WHERE status='waiting'),
     'sent',count(*) FILTER (WHERE status='sent'),'stopped',count(*) FILTER (WHERE status='stopped')) FROM notices) AS counts,
    coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY "queuedAt" DESC,id) FROM page p),'[]'::jsonb) AS notices`,
    [e,status,limit,offset]);
   const {total,counts,notices}=result.rows[0];
   return {total:Number(total),counts,notices,preferences:await readNoticePreferences(c,e)};
  },false);
 }
 return {listNotices};
}
