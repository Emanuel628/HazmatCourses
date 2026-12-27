import {readTrainingEvidence,trainingEvidenceVersion} from './training-records.mjs';
const fail=code=>Object.assign(Error(code),{code});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const version=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const fields={reviewerName:160,scope:600,provider:160,providerAddress:300,materials:300,assessment:400,modeBasis:600};
const columns={reviewerName:'reviewer_name',scope:'scope_description',provider:'provider_name',providerAddress:'provider_address',materials:'materials_reference',assessment:'assessment_reference',modeBasis:'mode_basis'};
const links={platform:'platform_entitlement_id',external:'external_record_id'};
const pageSize=10;
function allow(input,keys){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==keys.length||keys.some(k=>!Object.hasOwn(input,k)))throw fail('INVALID_TRAINING_REVIEW');
}
function clean(value,max){
 if(typeof value!=='string'||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))throw fail('INVALID_TRAINING_REVIEW');
 const normalized=value.trim().replace(/\s+/gu,' ');
 if(!normalized||[...normalized].length>max)throw fail('INVALID_TRAINING_REVIEW');
 return normalized;
}
function identity(source,recordId){
 if(typeof source!=='string'||!Object.hasOwn(links,source)||!uuid(recordId))throw fail('INVALID_TRAINING_REVIEW');
 return {source,recordId:recordId.toLowerCase()};
}
export function trainingReviewInput(input){
 allow(input,['source','recordId','reviewId','evidenceVersion','confirmed',...Object.keys(fields)]);
 if(!uuid(input.reviewId)||!version(input.evidenceVersion)||input.confirmed!==true)throw fail('INVALID_TRAINING_REVIEW');
 return {...identity(input.source,input.recordId),reviewId:input.reviewId.toLowerCase(),evidenceVersion:input.evidenceVersion,
  ...Object.fromEntries(Object.entries(fields).map(([k,max])=>[k,clean(input[k],max)]))};
}
const reviewFields=`'id',id,'course',course_key,'statementVersion',statement_version,'recordedAt',recorded_at,
 'withdrawnAt',withdrawn_at,'withdrawalReason',withdrawal_reason,'employeeName',employee_name,'completedOn',completion_label,'sourceEvidence',source_evidence_reference,
 ${Object.entries(columns).map(([k,col])=>"'"+k+"',"+col).join(',')}`;
function receipt(row){
 return {id:row.id,withdrawn:row.withdrawnAt!==null};
}
const priorColumns=`id,platform_entitlement_id AS "platformId",external_record_id AS "externalId",
 encode(evidence_hash,'hex') AS "evidenceVersion",withdrawn_at AS "withdrawnAt",withdrawal_reason AS "withdrawalReason",recorded_by AS "recordedBy",withdrawn_by AS "withdrawnBy",
 ${Object.entries(columns).map(([k,col])=>col+' AS "'+k+'"').join(',')}`;
const matchesLink=(row,source,id)=>row[source==='platform'?'platformId':'externalId']===id;
export function trainingVerificationService(scoped){
 async function listTrainingReviews(token,{source,recordId,offset=0}={}){
  const key=identity(source,recordId);
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_TRAINING_REVIEW');
  return scoped(token,async(c,e)=>{
   const {record,evidenceId}=await readTrainingEvidence(c,e,{source:key.source,id:key.recordId});
   const evidenceVersion=trainingEvidenceVersion(record);
   // Paginate history but always return the single unwithdrawn review separately.
   const result=await c.query(`WITH review_rows AS (
    SELECT id,recorded_at,withdrawn_at,jsonb_build_object(${reviewFields},'matchesEvidence',encode(evidence_hash,'hex')=$3) AS review
    FROM training_record_reviews WHERE employer_id=$1 AND ${links[key.source]}=$2
   ), page AS (SELECT * FROM review_rows ORDER BY recorded_at DESC,id LIMIT $4 OFFSET $5)
   SELECT (SELECT count(*) FROM review_rows) AS total,statement_timestamp() AS "retrievedAt",
    (SELECT review FROM review_rows WHERE withdrawn_at IS NULL) AS "current",
    coalesce((SELECT jsonb_agg(review ORDER BY recorded_at DESC,id) FROM page),'[]'::jsonb) AS history`,
    [e,evidenceId,evidenceVersion,pageSize,offset]);
   const {total,current,history,retrievedAt}=result.rows[0],count=Number(total);
   if(!Number.isSafeInteger(count)||count<0||!Array.isArray(history)||history.length!==Math.min(pageSize,Math.max(0,count-offset)))throw Error('Invalid review history');
   return {source:key.source,recordId:key.recordId,course:record.course,sourceWithdrawn:record.withdrawn,evidenceVersion,total:count,current,history,retrievedAt};
  },false);
 }
 async function recordTrainingReview(token,input){
  const data=trainingReviewInput(input);
  return scoped(token,async(c,e,audit,_recent,actor)=>{
   const {record,evidenceId}=await readTrainingEvidence(c,e,{source:data.source,id:data.recordId});
   const prior=await c.query(`SELECT ${priorColumns} FROM training_record_reviews WHERE employer_id=$1 AND id=$2`,[e,data.reviewId]);
   // Identical retries acknowledge the original action, even after withdrawal.
   // A changed retry cannot overwrite or resurrect historical evidence.
   if(prior.rowCount){
    const row=prior.rows[0];
    if(!matchesLink(row,data.source,evidenceId)||row.recordedBy!==actor||row.evidenceVersion!==data.evidenceVersion||Object.keys(fields).some(k=>row[k]!==data[k]))throw fail('TRAINING_REVIEW_CONFLICT');
    return receipt(row);
   }
   if(record.withdrawn||trainingEvidenceVersion(record)!==data.evidenceVersion)throw fail('TRAINING_REVIEW_CONFLICT');
   const active=await c.query(`SELECT 1 FROM training_record_reviews WHERE employer_id=$1 AND ${links[data.source]}=$2 AND withdrawn_at IS NULL`,[e,evidenceId]);
   if(active.rowCount)throw fail('TRAINING_REVIEW_CONFLICT');
   const result=await c.query(`INSERT INTO training_record_reviews(employer_id,id,${links[data.source]},evidence_hash,course_key,employee_name,completion_label,source_evidence_reference,${Object.values(columns).join(',')},recorded_by)
    VALUES($1,$2,$3,decode($4,'hex'),$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
    RETURNING id,withdrawn_at AS "withdrawnAt"`,
    [e,data.reviewId,evidenceId,data.evidenceVersion,record.course,record.first+' '+record.last,record.completedOn,record.details.evidence,...Object.keys(fields).map(k=>data[k]),actor]);
   if(result.rowCount!==1)throw Error('Review not recorded');
   await audit('training.review_recorded',1);
   return receipt(result.rows[0]);
  });
 }
 async function withdrawTrainingReview(token,input){
  allow(input,['source','recordId','reviewId','reason','confirmed']);
  const key=identity(input.source,input.recordId),reason=clean(input.reason,300);
  if(!uuid(input.reviewId)||input.confirmed!==true)throw fail('INVALID_TRAINING_REVIEW');
  return scoped(token,async(c,e,audit,_recent,actor)=>{
   const {evidenceId}=await readTrainingEvidence(c,e,{source:key.source,id:key.recordId});
   const prior=await c.query(`SELECT ${priorColumns} FROM training_record_reviews WHERE employer_id=$1 AND id=$2 AND ${links[key.source]}=$3`,[e,input.reviewId.toLowerCase(),evidenceId]);
   if(prior.rowCount!==1)throw fail('TRAINING_REVIEW_CONFLICT');
   const row=prior.rows[0];
   if(row.withdrawnAt!==null){
    if(row.withdrawalReason!==reason||row.withdrawnBy!==actor)throw fail('TRAINING_REVIEW_CONFLICT');
    return receipt(row);
   }
   const result=await c.query(`UPDATE training_record_reviews SET withdrawn_at=statement_timestamp(),withdrawn_by=$4,withdrawal_reason=$5
    WHERE employer_id=$1 AND id=$2 AND ${links[key.source]}=$3 AND withdrawn_at IS NULL RETURNING id,withdrawn_at AS "withdrawnAt"`,
    [e,input.reviewId.toLowerCase(),evidenceId,actor,reason]);
   if(result.rowCount!==1)throw fail('TRAINING_REVIEW_CONFLICT');
   await audit('training.review_withdrawn',1);
   return receipt(result.rows[0]);
  });
 }
 return {listTrainingReviews,recordTrainingReview,withdrawTrainingReview};
}
