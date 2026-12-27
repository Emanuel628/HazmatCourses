// Pure domain foundation. Inputs must be loaded from authenticated tenant-scoped
// server records, never accepted as evidence from a browser request.
// No credential issuance, persistence or authorization mutation here.
export const forkliftCriticalObjectives=Object.freeze(Array.from({length:13},(_,i)=>'SC'+String(i+1).padStart(2,'0')));
const text=v=>typeof v==='string'&&v.trim().length>0;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const sameScope=(r,s)=>r&&r.employerId===s.employerId&&r.operatorId===s.operatorId&&r.scopeId===s.scopeId&&r.withdrawn===false;
export function forkliftTheoryPassed(record){
 return record?.verified===true&&record.withdrawn===false&&text(record.revision)&&record.total===40&&Number.isInteger(record.correct)&&record.correct>=32&&record.correct<=40&&Array.isArray(record.criticalPassed)&&record.criticalPassed.length===13&&forkliftCriticalObjectives.every(k=>record.criticalPassed.filter(x=>x===k).length===1);
}
export function forkliftTrainingState({scope,theory,practical,evaluation,certification,authorization,openRefresher,asOf}={}){
 if(!scope||!['employerId','operatorId','scopeId'].every(k=>text(scope[k]))||!date(asOf)||typeof openRefresher!=='boolean')throw Error('INVALID_FORKLIFT_STATE');
 const validDate=v=>date(v)&&v<=asOf;
 const theoryComplete=sameScope(theory,scope)&&forkliftTheoryPassed(theory)&&validDate(theory.completedOn);
 const practicalComplete=!!(sameScope(practical,scope)&&practical.outcome==='complete'&&practical.qualifiedTrainer===true&&text(practical.trainerName)&&validDate(practical.trainingOn));
 const evaluated=!!(sameScope(evaluation,scope)&&evaluation.outcome==='competent'&&evaluation.qualifiedEvaluator===true&&text(evaluation.evaluatorName)&&validDate(evaluation.evaluatedOn)&&date(evaluation.nextEvaluationOn)&&evaluation.nextEvaluationOn>evaluation.evaluatedOn);
 const currentEvaluation=evaluated&&asOf<evaluation.nextEvaluationOn;
 const certified=!!(theoryComplete&&practicalComplete&&evaluated&&sameScope(certification,scope)&&text(certification.operatorName)&&certification.trainingOn===practical.trainingOn&&certification.evaluatedOn===evaluation.evaluatedOn&&certification.trainerName===practical.trainerName&&certification.evaluatorName===evaluation.evaluatorName&&text(certification.id)&&validDate(certification.recordedOn)&&certification.recordedOn>=evaluation.evaluatedOn&&certification.recordedOn>=practical.trainingOn&&certification.recordedOn>=theory.completedOn);
 const authorized=!!(certified&&currentEvaluation&&!openRefresher&&sameScope(authorization,scope)&&authorization.active===true&&authorization.certificationId===certification.id&&validDate(authorization.authorizedOn)&&authorization.authorizedOn>=certification.recordedOn);
 return {theoryComplete:!!theoryComplete,practicalComplete,evaluated,currentEvaluation,certified,authorized,openRefresher,status:authorized?'authorized':openRefresher?'refresher_required':evaluated&&!currentEvaluation?'evaluation_due':!theoryComplete?'theory_pending':!practicalComplete?'practical_pending':!evaluated?'evaluation_pending':!certified?'certification_pending':'authorization_pending'};
}
