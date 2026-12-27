// Issues forklift theory completion records from passed assessment attempts.
// A theory completion document does not authorize independent operation.
import {randomUUID} from 'node:crypto';

const fail=code=>Object.assign(Error(code),{code});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const clean=(v,max)=>{if(typeof v!=='string'||!v.trim()||[...v].length>max)throw fail('INVALID_THEORY');return v.trim();};

export function forkliftTheoryCompletionService(scoped){
 return {
  async issueForkliftTheoryCompletion(token,{attemptId,operatorName}={}){
   if(!uuid(attemptId))throw fail('INVALID_THEORY');
   const name=clean(operatorName,161);
   const id=randomUUID();
   const documentReference=randomUUID();
   return scoped(token,async(c,e,accountId)=>{
    const {rows:[attempt]}=await c.query(
     `SELECT id,score,total,passed,assessment_version FROM forklift_assessment_attempts
      WHERE employer_id=$1 AND id=$2 AND account_id=$3`,
     [e,attemptId,accountId]
    );
    if(!attempt)throw fail('ATTEMPT_NOT_FOUND');
    if(!attempt.passed)throw fail('ATTEMPT_NOT_PASSED');
    await c.query(
     `INSERT INTO forklift_theory_completions(employer_id,id,account_id,attempt_id,operator_name,assessment_version,score,total,document_reference)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
     [e,id,accountId,attemptId,name,attempt.assessment_version,attempt.score,attempt.total,documentReference]
    );
    return {id,documentReference,operatorName:name,score:attempt.score,total:attempt.total,assessmentVersion:attempt.assessment_version,completedAt:new Date().toISOString()};
   },true);
  },
  async getForkliftTheoryCompletion(token,{documentReference}={}){
   if(!uuid(documentReference))throw fail('INVALID_THEORY');
   return scoped(token,async(c,e)=>{
    const {rows:[record]}=await c.query(
     `SELECT id,operator_name AS "operatorName",assessment_version AS "assessmentVersion",score,total,completed_at AS "completedAt",document_reference AS "documentReference"
      FROM forklift_theory_completions WHERE employer_id=$1 AND document_reference=$2`,
     [e,documentReference]
    );
    if(!record)throw fail('COMPLETION_NOT_FOUND');
    return record;
   },false);
  }
 };
}
