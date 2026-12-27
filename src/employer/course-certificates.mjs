import {randomUUID} from 'node:crypto';
import {readTrainingEvidence,trainingEvidenceVersion} from './training-records.mjs';
const fail=code=>Object.assign(Error(code),{code});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const hash=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const clean=(v,max)=>{if(typeof v!=='string'||!v.trim()||[...v].length>max||/[\u0000-\u001f\u007f]/.test(v))throw fail('INVALID_CERTIFICATE');return v.trim();};
const keys=(v,expected)=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==expected.length||expected.some(k=>!Object.hasOwn(v,k)))throw fail('INVALID_CERTIFICATE');};
const snapshot=`jsonb_build_object('reference',reference,'course',course_key,'employeeName',employee_name,'title',course_title,
 'provider',provider_name,'providerAddress',provider_address,'materials',materials_reference,'revision',curriculum_revision,
 'assessmentRevision',assessment_revision,'evidence',evidence_reference,'completedAt',completed_at,'correct',assessment_correct,
 'total',assessment_total,'issuedAt',issued_at,'supersedes',supersedes,'correctionReason',correction_reason,
 'withdrawnAt',withdrawn_at,'withdrawalReason',withdrawal_reason,'matchesEvidence',encode(evidence_hash,'hex')=$3)`;
export function certificateReader(scoped){
 return {async listCourseCertificates(token,{recordId,offset=0}={}){
  if(!uuid(recordId)||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_CERTIFICATE');
  return scoped(token,async(c,e)=>{
   const {record,evidenceId}=await readTrainingEvidence(c,e,{source:'platform',id:recordId});
   const evidenceVersion=trainingEvidenceVersion(record);
   const {rows:[result]}=await c.query(`WITH history AS (
    SELECT reference,issued_at,withdrawn_at,${snapshot} AS certificate FROM course_completion_certificates WHERE employer_id=$1 AND entitlement_id=$2
   ), page AS (SELECT * FROM history ORDER BY issued_at DESC,reference LIMIT 10 OFFSET $4)
   SELECT (SELECT count(*) FROM history) AS total,(SELECT certificate FROM history WHERE withdrawn_at IS NULL) AS current,
    coalesce((SELECT jsonb_agg(certificate ORDER BY issued_at DESC,reference) FROM page),'[]'::jsonb) AS history,statement_timestamp() AS "retrievedAt"`,
   [e,evidenceId,evidenceVersion,offset]);
   const total=Number(result.total);
   if(!Number.isSafeInteger(total)||total<0||!Array.isArray(result.history)||result.history.length!==Math.min(10,Math.max(0,total-offset)))throw Error('Invalid certificate history');
   return {recordId:record.id,course:record.course,evidenceVersion,total,current:result.current,history:result.history,retrievedAt:result.retrievedAt};
  },false);
 }};
}
// Trusted-service contract ONLY. Not constructed by employer API or any live
// route. Scope must authenticate an authorized issuer, use its own DB role and
// transaction, derive tenant/learner from trusted identity, and lock the tenant.
// Releases must come from an approved, independently controlled release register.
// Phase 7 must bind the verified learner identity and final assessment revision
// to the ingestion pipeline before enabling this service.
export function courseCertificateIssuer(trustedScope,approvedReleases){
 const releases=new Map();
 for(const release of approvedReleases??[]){
  const {course,revision,assessmentRevision,title,provider,providerAddress,materials}=release;
  if(!['ground','air','sea'].includes(course))throw fail('INVALID_CERTIFICATE');
  const key=course+':'+clean(revision,120);
  if(releases.has(key))throw fail('INVALID_CERTIFICATE');
  releases.set(key,Object.freeze({assessmentRevision:clean(assessmentRevision,120),title:clean(title,200),provider:clean(provider,160),providerAddress:clean(providerAddress,300),materials:clean(materials,300)}));
 }
 const receipt=row=>({reference:row.reference,withdrawn:row.withdrawnAt!==null});
 return {
  async issue(authority,input){
   keys(input,['recordId','requestId','evidenceVersion','supersedes','correctionReason']);
   if(!uuid(input.recordId)||!uuid(input.requestId)||!hash(input.evidenceVersion)||!(input.supersedes===null?input.correctionReason===null:uuid(input.supersedes)))throw fail('INVALID_CERTIFICATE');
   const supersedes=input.supersedes?.toLowerCase()??null,reason=supersedes?clean(input.correctionReason,300):null;
   return trustedScope(authority,async(c,e)=>{
    const {record,evidenceId}=await readTrainingEvidence(c,e,{source:'platform',id:input.recordId});
    const {rows:[prior]}=await c.query(`SELECT reference,entitlement_id,encode(evidence_hash,'hex') AS version,supersedes,correction_reason AS reason,withdrawn_at AS "withdrawnAt"
     FROM course_completion_certificates WHERE employer_id=$1 AND request_id=$2`,[e,input.requestId]);
    if(prior){
     if(prior.entitlement_id!==evidenceId||prior.version!==input.evidenceVersion||prior.supersedes!==supersedes||prior.reason!==reason)throw fail('CERTIFICATE_CONFLICT');
     return receipt(prior);
    }
    if(trainingEvidenceVersion(record)!==input.evidenceVersion)throw fail('CERTIFICATE_CONFLICT');
    const d=record.details,release=releases.get(record.course+':'+d.revision);
    if(!release)throw fail('CERTIFICATE_RELEASE_NOT_APPROVED');
    const {rows:existing}=await c.query('SELECT reference,withdrawn_at FROM course_completion_certificates WHERE employer_id=$1 AND entitlement_id=$2 ORDER BY issued_at DESC,reference',[e,evidenceId]);
    if(existing.some(r=>r.withdrawn_at===null)||(!existing.length&&supersedes!==null)||(existing.length&&(!supersedes||!existing.some(r=>r.reference===supersedes))))throw fail('CERTIFICATE_CONFLICT');
    const {rows:[row]}=await c.query(`INSERT INTO course_completion_certificates(employer_id,entitlement_id,reference,request_id,evidence_hash,course_key,employee_name,course_title,provider_name,provider_address,materials_reference,curriculum_revision,assessment_revision,evidence_reference,completed_at,assessment_correct,assessment_total,supersedes,correction_reason)
     VALUES($1,$2,$3,$4,decode($5,'hex'),$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING reference,withdrawn_at AS "withdrawnAt"`,
    [e,evidenceId,randomUUID(),input.requestId,input.evidenceVersion,record.course,record.first+' '+record.last,release.title,release.provider,release.providerAddress,release.materials,d.revision,release.assessmentRevision,d.evidence,d.completedAt,d.correct,d.total,supersedes,reason]);
    return receipt(row);
   });
  },
  async withdraw(authority,input){
   keys(input,['recordId','reference','reason']);
   if(!uuid(input.recordId)||!uuid(input.reference))throw fail('INVALID_CERTIFICATE');
   const reason=clean(input.reason,300);
   return trustedScope(authority,async(c,e)=>{
    const {evidenceId}=await readTrainingEvidence(c,e,{source:'platform',id:input.recordId});
    const {rows:[prior]}=await c.query('SELECT reference,withdrawn_at AS "withdrawnAt",withdrawal_reason AS reason FROM course_completion_certificates WHERE employer_id=$1 AND entitlement_id=$2 AND reference=$3',[e,evidenceId,input.reference]);
    if(!prior||prior.withdrawnAt!==null&&prior.reason!==reason)throw fail('CERTIFICATE_CONFLICT');
    if(prior.withdrawnAt!==null)return receipt(prior);
    const {rows:[row]}=await c.query('UPDATE course_completion_certificates SET withdrawn_at=statement_timestamp(),withdrawal_reason=$4 WHERE employer_id=$1 AND entitlement_id=$2 AND reference=$3 AND withdrawn_at IS NULL RETURNING reference,withdrawn_at AS "withdrawnAt"',[e,evidenceId,input.reference,reason]);
    return receipt(row);
   });
  }
 };
}
