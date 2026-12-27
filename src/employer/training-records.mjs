import {createHash} from 'node:crypto';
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
 'startedAt',to_char(t.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'completedAt',to_char(t.completed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'recordedAt',to_char(t.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
 'correct',t.assessment_correct,'total',t.assessment_total,'access',CASE WHEN a.revoked_at IS NULL THEN 'granted' ELSE 'revoked' END)`;
const externalDetail=`jsonb_build_object('title',r.course_title,'scope',r.scope_description,'provider',r.provider_name,
 'providerAddress',r.provider_address,'materials',r.materials_reference,'evidence',r.evidence_reference,
 'reviewOn',to_char(r.review_on,'YYYY-MM-DD'),'reviewBasis',r.review_basis,'recordedAt',to_char(r.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'withdrawnAt',to_char(w.withdrawn_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))`;
const summary=`'id',id,'source',source,'first',first,'last',last,'email',email,'course',course,'completedOn',"completedOn",'withdrawn',withdrawn`;

// One filter definition for both the paginated list and the complete export.
const recordFilters=`WHERE ($2='' OR strpos(lower(first||' '||last||' '||coalesce(email,'')),lower($2))>0)
 AND ($3='' OR course=$3) AND ($4='' OR source=$4)
 AND ($5='all' OR ($5='active' AND NOT withdrawn) OR ($5='withdrawn' AND withdrawn))`;
const exportLimit=1000;
const validateFilters=(search,course,source,status)=>{
 if(!['',...courses].includes(course)||!['',...sources].includes(source)||!['active','all','withdrawn'].includes(status))throw fail('INVALID_FILTER');
 return cleanSearch(search);
};
const headers=['Employee first name','Employee last name','Course / mode','Evidence source','Record status','Completion date','Date precision','External course title','Training / assessment scope','Provider name','Provider business address','Training materials reference','Curriculum revision','Assessment correct','Assessment total','Evidence reference','Started at (UTC)','Completed at (UTC)','Course access','Employer review date','Review date basis','Recorded at (UTC)','Withdrawn at (UTC)','Retrieved at (UTC)','Evidence limitations'];
const courseLabels={ground:'DOT / 49 CFR',air:'Air / ICAO & IATA',sea:'Sea / IMDG'};
// Quote every field, double embedded quotes and neutralize spreadsheet formulas
// (including whitespace/control prefixes and full-width formula operators).
// No raw CSV value can add another cell. Apostrophes are intentional safety markers.
const csvCell=value=>{
 let cell=String(value??'');
 if(/^[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]/u.test(cell)||/^[\t\r\n]/.test(cell))cell="'"+cell;
 return '"'+cell.replaceAll('"','""')+'"';
};
const csvLine=values=>values.map(csvCell).join(',')+'\r\n';
const timestamp=value=>new Date(value).toISOString();
function exportRow(r,retrievedAt){
 const d=r.details,platform=r.source==='platform';
 const limitations=r.withdrawn?'Withdrawn; correction history only. Do not rely on this as active training evidence.':platform?
  'Supporting completion evidence only; provider identity/address, separate materials reference, employer certification and function-specific competency are not established.':
  'Employer-reviewed external evidence only; independent provider validation, employer certification and function-specific competency are not established. Retain original documentation.';
 return [r.first,r.last,courseLabels[r.course],platform?'Verified platform completion':'Employer-reviewed external evidence',r.withdrawn?'Withdrawn — entered in error':platform?'Verified completion':'Employer reviewed',r.completedOn,r.completedOn.length===7?'Month':'Day',
  platform?'':d.title,platform?'Not recorded':d.scope,platform?'Not recorded':d.provider,platform?'Not recorded':d.providerAddress,platform?'Separate reference not recorded':d.materials,
  platform?d.revision:'',platform?d.correct:'',platform?d.total:'',d.evidence,platform?timestamp(d.startedAt):'',platform?timestamp(d.completedAt):'',platform?(d.access==='revoked'?'Revoked — evidence retained':'Granted'):'',
  platform?'':d.reviewOn,platform?'':d.reviewBasis,timestamp(d.recordedAt),r.withdrawn?timestamp(d.withdrawnAt):'',retrievedAt,limitations];
}

// Bind employer review to the exact immutable evidence fields, excluding
// access revocation and external withdrawal flags (these are separate states).
export function trainingEvidenceVersion(r){
 const d=r.details,fields=r.source==='platform'?[d.revision,d.evidence,d.startedAt,d.completedAt,d.recordedAt,d.correct,d.total]:
  [d.title,d.scope,d.provider,d.providerAddress,d.materials,d.evidence,d.reviewOn,d.reviewBasis,d.recordedAt];
 return createHash('sha256').update(JSON.stringify([r.source,r.id,r.first,r.last,r.email,r.course,r.completedOn,...fields])).digest('hex');
}
export async function readTrainingEvidence(c,e,{source,id}){
 if(!sources.includes(source)||!uuid(id))throw fail('INVALID_FILTER');
 const columns=source==='platform'?platformColumns:externalColumns,
  detail=source==='platform'?platformDetail:externalDetail,
  from=source==='platform'?platformFrom:externalFrom,
  linkage=source==='platform'?'a.id':'r.id';
 const result=await c.query(`WITH selected AS (
  SELECT ${columns},${detail} AS details,${linkage} AS "evidenceId" ${from} AND r.id=$2::uuid
 )
 SELECT jsonb_build_object(${summary},'details',details) AS record,statement_timestamp() AS "retrievedAt","evidenceId" FROM selected`,[e,id.toLowerCase()]);
 if(result.rowCount!==1)throw fail('TRAINING_RECORD_NOT_FOUND');
 return result.rows[0];
}

export function trainingRecordService(scoped){
 async function listTrainingRecords(token,{search='',course='',source='',status='active',limit=25,offset=0}={}){
  if(!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  const q=validateFilters(search,course,source,status);
  return scoped(token,async(c,e)=>{
   const result=await c.query(`WITH record_rows AS (
    SELECT ${platformColumns} ${platformFrom}
    UNION ALL SELECT ${externalColumns} ${externalFrom}
   ), filtered AS (
    SELECT * FROM record_rows
    ${recordFilters}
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
 async function exportTrainingRecords(token,filters={}){
  if(!filters||typeof filters!=='object'||Array.isArray(filters)||Object.keys(filters).some(k=>!['search','course','source','status'].includes(k)))throw fail('INVALID_FILTER');
  const {search='',course='',source='',status='active'}=filters,q=validateFilters(search,course,source,status);
  return scoped(token,async(c,e)=>{
   // A single statement sees one consistent snapshot. Fetch at most cap+1,
   // so oversized matches fail completely rather than silently truncating.
   const result=await c.query(`WITH record_rows AS (
    SELECT ${platformColumns},${platformDetail} AS details ${platformFrom}
    UNION ALL SELECT ${externalColumns},${externalDetail} AS details ${externalFrom}
   ), filtered AS (
    SELECT * FROM record_rows ${recordFilters} ORDER BY sort_date DESC,source,id LIMIT $6
   )
   SELECT statement_timestamp() AS "retrievedAt",coalesce(jsonb_agg(jsonb_build_object(
    'first',first,'last',last,'source',source,'course',course,'completedOn',"completedOn",'withdrawn',withdrawn,'details',details
   ) ORDER BY sort_date DESC,source,id),'[]'::jsonb) AS records FROM filtered`,[e,q,course,source,status,exportLimit+1]);
   const {records,retrievedAt:at}=result.rows[0];
   if(!Array.isArray(records)||records.length>exportLimit+1)throw Error('Invalid training export results');
   if(records.length>exportLimit)throw fail('TRAINING_EXPORT_LIMIT');
   const retrievedAt=timestamp(at);
   const csv='\ufeff'+csvLine(headers)+records.map(row=>csvLine(exportRow(row,retrievedAt))).join('');
   // Bound the serialized response independently of the row count.
   if(Buffer.byteLength(csv,'utf8')>8*1024*1024)throw fail('TRAINING_EXPORT_LIMIT');
   return {count:records.length,retrievedAt,csv};
  },false);
 }
 async function getTrainingRecord(token,{source,id}={}){
  if(!sources.includes(source)||!uuid(id))throw fail('INVALID_FILTER');
  return scoped(token,async(c,e)=>{
   const {record,retrievedAt}=await readTrainingEvidence(c,e,{source,id});
   return {record,retrievedAt,evidenceVersion:trainingEvidenceVersion(record)};
  },false);
 }
 return {listTrainingRecords,getTrainingRecord,exportTrainingRecords};
}
