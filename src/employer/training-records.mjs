// Read-only retrieval of existing evidence, independent of reusable contacts.
// Never issue credentials, infer certification, or use browser-local awards.
const fail=code=>Object.assign(Error(code),{code});
const courses=['ground','air','sea'],sources=['platform','external'];
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const cleanSearch=value=>{
 if(typeof value!=='string'||/[\u0000-\u001f\u007f]/.test(value)||[...value.trim()].length>160)throw fail('INVALID_FILTER');
 return value.trim();
};

// Only passing completed platform records, with their original enrollment
// identity. Revoked access and directory removal do not erase the evidence.
const platformFrom=`FROM platform_training_records t
 JOIN course_entitlements a ON a.employer_id=t.employer_id AND a.id=t.entitlement_id
 JOIN enrollment_requests r ON r.employer_id=a.employer_id AND r.id=a.request_id
 WHERE t.employer_id=$1 AND t.completed_at IS NOT NULL AND r.course_key IN ('ground','air','sea')`;
const externalFrom=`FROM external_training_records r
 LEFT JOIN external_training_withdrawals w ON w.employer_id=r.employer_id AND w.record_id=r.id
 WHERE r.employer_id=$1`;
const platformColumns=`r.id,'platform'::text AS source,r.learner_first AS first,r.learner_last AS last,r.learner_email AS email,
 r.course_key AS course,(t.completed_at AT TIME ZONE 'UTC')::date AS sort_date,
 to_char(t.completed_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS "completedOn",false AS withdrawn`;
const externalColumns=`r.id,'external'::text AS source,r.learner_first AS first,r.learner_last AS last,r.learner_email AS email,
 r.course_key AS course,r.completed_on AS sort_date,
 CASE WHEN r.completion_precision='month' THEN to_char(r.completed_on,'YYYY-MM') ELSE to_char(r.completed_on,'YYYY-MM-DD') END AS "completedOn",
 w.record_id IS NOT NULL AS withdrawn`;
const platformDetail=`jsonb_build_object('revision',t.curriculum_revision,'evidence',t.evidence_reference,
 'startedAt',t.started_at,'completedAt',t.completed_at,'recordedAt',t.recorded_at,
 'correct',t.assessment_correct,'total',t.assessment_total,'access',CASE WHEN a.revoked_at IS NULL THEN 'granted' ELSE 'revoked' END)`;
const externalDetail=`jsonb_build_object('title',r.course_title,'scope',r.scope_description,'provider',r.provider_name,
 'providerAddress',r.provider_address,'materials',r.materials_reference,'evidence',r.evidence_reference,
 'reviewOn',to_char(r.review_on,'YYYY-MM-DD'),'reviewBasis',r.review_basis,'recordedAt',r.recorded_at,'withdrawnAt',w.withdrawn_at)`;
const summary=`'id',id,'source',source,'first',first,'last',last,'email',email,'course',course,'completedOn',"completedOn",'withdrawn',withdrawn`;

export function trainingRecordService(scoped){
 async function listTrainingRecords(token,{search='',course='',source='',status='active',limit=25,offset=0}={}){
  if(!['',...courses].includes(course)||!['',...sources].includes(source)||!['active','all','withdrawn'].includes(status)||
   !Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  const q=cleanSearch(search);
  return scoped(token,async(c,e)=>{
   const result=await c.query(`WITH record_rows AS (
    SELECT ${platformColumns} ${platformFrom}
    UNION ALL SELECT ${externalColumns} ${externalFrom}
   ), filtered AS (
    SELECT * FROM record_rows
    WHERE ($2='' OR strpos(lower(first||' '||last||' '||coalesce(email,'')),lower($2))>0)
     AND ($3='' OR course=$3) AND ($4='' OR source=$4)
     AND ($5='all' OR ($5='active' AND NOT withdrawn) OR ($5='withdrawn' AND withdrawn))
   ), page AS (
    SELECT * FROM filtered ORDER BY sort_date DESC,source,id LIMIT $6 OFFSET $7
   )
   SELECT (SELECT count(*) FROM filtered) AS total,
    coalesce((SELECT jsonb_agg(jsonb_build_object(${summary}) ORDER BY sort_date DESC,source,id) FROM page),'[]'::jsonb) AS records`,[e,q,course,source,status,limit,offset]);
   const total=Number(result.rows[0].total),records=result.rows[0].records;
   if(!Number.isSafeInteger(total)||total<0||!Array.isArray(records)||records.length>limit||records.length!==Math.min(limit,Math.max(0,total-offset)))throw Error('Invalid training record results');
   return {total,records};
  },false);
 }
 async function getTrainingRecord(token,{source,id}={}){
  if(!sources.includes(source)||!uuid(id))throw fail('INVALID_FILTER');
  return scoped(token,async(c,e)=>{
   const columns=source==='platform'?platformColumns:externalColumns,
    detail=source==='platform'?platformDetail:externalDetail,
    from=source==='platform'?platformFrom:externalFrom;
   const result=await c.query(`WITH selected AS (
    SELECT ${columns},${detail} AS details ${from} AND r.id=$2::uuid
   )
   SELECT jsonb_build_object(${summary},'details',details) AS record,statement_timestamp() AS "retrievedAt" FROM selected`,[e,id.toLowerCase()]);
   if(result.rowCount!==1)throw fail('TRAINING_RECORD_NOT_FOUND');
   return result.rows[0];
  },false);
 }
 return {listTrainingRecords,getTrainingRecord};
}
