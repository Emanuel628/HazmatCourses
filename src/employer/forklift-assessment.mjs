// Server-side scoring for the forklift final knowledge assessment.
// Answers are scored against a fixed key; client-side scores are not trusted.
// Passing requires 32/40 (80%) and all 13 safety-critical objectives correct.
import {randomUUID} from 'node:crypto';
import {forkliftCriticalObjectives} from './forklift-training-state.mjs';

const fail=code=>Object.assign(Error(code),{code});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);

// Fixed answer key and critical objective indices from courses/forklift/module-07/7.2-01.html.
// Version must change if the assessment content changes.
export const FORKLIFT_ASSESSMENT_VERSION='forklift-final-v1';
const ANSWER_KEY='ADCBBADCCBADDCBAADCBBADCCBADDCBAADCBBADC'.split('');
const CRITICAL_INDICES=Object.freeze([0,5,14,20,21,22,28,29,30,31,32,36,37]);

export function scoreForkliftAssessment(answers){
 if(!Array.isArray(answers)||answers.length!==40)throw fail('INVALID_ASSESSMENT');
 if(!answers.every(a=>typeof a==='string'&&/^[A-D]$/.test(a)))throw fail('INVALID_ASSESSMENT');
 let correct=0;
 const criticalMissed=[];
 for(let i=0;i<40;i++){
  if(answers[i]===ANSWER_KEY[i])correct++;
  else if(CRITICAL_INDICES.includes(i))criticalMissed.push(forkliftCriticalObjectives[CRITICAL_INDICES.indexOf(i)]);
 }
 const passed=correct>=32&&criticalMissed.length===0;
 return {correct,total:40,passed,criticalMissed};
}

export function forkliftAssessmentService(scoped){
 return {
  async submitForkliftAssessment(token,{answers,assessmentVersion=FORKLIFT_ASSESSMENT_VERSION}={}){
   if(assessmentVersion!==FORKLIFT_ASSESSMENT_VERSION)throw fail('INVALID_ASSESSMENT');
   const scored=scoreForkliftAssessment(answers);
   const id=randomUUID();
   return scoped(token,async(c,e,accountId)=>{
    await c.query(
     `INSERT INTO forklift_assessment_attempts(employer_id,id,account_id,assessment_version,submitted_at,answers,score,total,passed,critical_missed)
      VALUES($1,$2,$3,$4,now(),$5,$6,$7,$8,$9)`,
     [e,id,accountId,assessmentVersion,JSON.stringify(answers),scored.correct,scored.total,scored.passed,scored.criticalMissed]
    );
    return {id,assessmentVersion,...scored,submittedAt:new Date().toISOString()};
   },true);
  },
  async listForkliftAttempts(token,{limit=10,offset=0}={}){
   if(!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
   return scoped(token,async(c,e,accountId)=>{
    const r=await c.query(
     `SELECT id,assessment_version AS "assessmentVersion",submitted_at AS "submittedAt",score,total,passed,critical_missed AS "criticalMissed"
      FROM forklift_assessment_attempts WHERE employer_id=$1 AND account_id=$2 ORDER BY submitted_at DESC LIMIT $3 OFFSET $4`,
     [e,accountId,limit+1,offset]
    );
    return {attempts:r.rows.slice(0,limit),hasMore:r.rows.length>limit};
   },false);
  }
 };
}
