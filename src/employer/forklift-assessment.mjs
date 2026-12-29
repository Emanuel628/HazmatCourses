// Server-side scoring for the forklift final knowledge assessment.
// Answers are scored against a fixed key; client-side scores are not trusted.
// Passing requires 32/40 (80%) and all 13 safety-critical objectives correct.
import {forkliftCriticalObjectives} from './forklift-training-state.mjs';

const fail=code=>Object.assign(Error(code),{code});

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
