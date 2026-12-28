import {createHash} from 'node:crypto';
const tokenValid=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export const validAssignment=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const digest=v=>createHash('sha256').update(v).digest();
export function validFinalAnswers(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const entries=Object.entries(value);
 return entries.length>=1&&entries.length<=250&&entries.every(([id,choice])=>/^(0|[1-9][0-9]{0,2})$/.test(id)&&Number(id)<250&&Number.isInteger(choice)&&choice>=0&&choice<=9);
}
// Revision and delivered routes are loaded from the server build, never from a
// browser payload. All writes and scoring use the narrow database functions.
export function studentLearning(pool,{revision,routes}){
 if(!/^[a-f0-9]{16}$/.test(revision)||!Array.isArray(routes)||!routes.length||routes.some(r=>!/^[a-z0-9-]{1,100}$/.test(r)))throw TypeError('Invalid learning build');
 const available=new Set(routes);
 const valid=(token,id)=>tokenValid(token)&&validAssignment(id);
 return Object.freeze({
  async visit(token,id,route,{record=true}={}){
   if(!valid(token,id)||!available.has(route))return false;
   const {rows:[result]}=await pool.query('SELECT public.record_student_lesson($1,$2,$3,$4,$5) AS ok',[digest(token),id,revision,route,record]);
   return result?.ok===true;
  },
  async overview(token){
   if(!tokenValid(token))return null;
   const {rows:[result]}=await pool.query('SELECT public.student_learning_overview($1,$2) AS result',[digest(token),revision]);
   return result?.result??null;
  },
  async state(token,id){
   if(!valid(token,id))return null;
   const {rows:[result]}=await pool.query('SELECT public.student_final_state($1,$2,$3) AS result',[digest(token),id,revision]);
   return result?.result??null;
  },
  async submit(token,id,requestId,answers){
   if(!valid(token,id)||!validAssignment(requestId)||!validFinalAnswers(answers))return {error:'INVALID_ANSWERS'};
   const {rows:[result]}=await pool.query('SELECT public.submit_student_final($1,$2,$3,$4,$5::jsonb) AS result',[digest(token),id,revision,requestId,JSON.stringify(answers)]);
   return result?.result??{error:'UNAVAILABLE'};
  }
 });
}
