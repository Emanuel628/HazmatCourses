import {createHash} from 'node:crypto';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const fail=code=>Object.assign(Error(code),{code});
export function forkliftPracticalService(pool){
 const digest=token=>{if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail('UNAUTHENTICATED');return createHash('sha256').update(token).digest();};
 const result=r=>{const value=r.rows[0]?.result;if(!value)throw fail('UNAUTHENTICATED');if(value.error)throw fail(value.error);return value;};
 async function candidates(token,search='',offset=0){
  if(typeof search!=='string'||search.length>160||!Number.isInteger(offset)||offset<0||offset>100000)throw fail('INVALID_REQUEST');
  return result(await pool.query('SELECT public.forklift_practical_candidates($1,$2,$3) AS result',[digest(token),search.trim(),offset]));
 }
 async function write(token,action,input){
  if(!['scope','practical','evaluation'].includes(action)||!input||typeof input!=='object'||Array.isArray(input)||!uuid(input.requestId))throw fail('INVALID_REQUEST');
  const {requestId,...data}=input;
  return result(await pool.query('SELECT public.forklift_practical_write($1,$2,$3,$4::jsonb) AS result',[digest(token),action,requestId,JSON.stringify(data)]));
 }
 async function certificationStatus(token,ids){
  if(!Array.isArray(ids)||ids.length>50||!ids.every(uuid))throw fail('INVALID_REQUEST');
  return result(await pool.query('SELECT public.forklift_certification_status($1,$2::uuid[]) AS result',[digest(token),ids]));
 }
 async function certificationWrite(token,action,input){
  if(!['certify','authorize','suspend','refresher','resolve','withdraw'].includes(action)||!input||typeof input!=='object'||Array.isArray(input)||!uuid(input.requestId))throw fail('INVALID_REQUEST');
  const {requestId,...data}=input;
  return result(await pool.query('SELECT public.forklift_certification_write($1,$2,$3,$4::jsonb) AS result',[digest(token),action,requestId,JSON.stringify(data)]));
 }
 return {candidates,write,certificationStatus,certificationWrite};
}
