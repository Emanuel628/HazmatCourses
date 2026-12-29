import {createHash} from 'node:crypto';
import {validAssignment} from './learning.mjs';
const validToken=token=>typeof token==='string'&&/^[a-f0-9]{64}$/.test(token);
const digest=token=>createHash('sha256').update(token).digest();
export function validForkliftAnswers(version,answers){
 const count=version==='forklift-final-v1'?40:typeof version==='string'&&/^forklift-module-[1-6]-v1$/.test(version)?10:0;
 return count>0&&Array.isArray(answers)&&answers.length===count&&Array.from(answers).every(a=>typeof a==='string'&&/^[A-D]$/.test(a));
}
export function studentForkliftAssessment(pool){
 const valid=(token,id)=>validToken(token)&&validAssignment(id);
 return Object.freeze({
  async submit(token,id,requestId,version,answers){
   if(!valid(token,id)||!validAssignment(requestId)||!validForkliftAnswers(version,answers))return {error:'INVALID_ANSWERS'};
   const {rows:[result]}=await pool.query('SELECT public.submit_forklift_assessment($1,$2,$3,$4,$5::jsonb) AS result',[digest(token),id,requestId,version,JSON.stringify(answers)]);
   return result?.result??{error:'UNAVAILABLE'};
  },
  async history(token,id){
   if(!valid(token,id))return null;
   const {rows:[result]}=await pool.query('SELECT public.forklift_assessment_history($1,$2) AS result',[digest(token),id]);
   return result?.result??null;
  }
 });
}
