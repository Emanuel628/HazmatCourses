import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {createAccountToken,accountTokenDigest} from './account-tokens.mjs';
import {normalizeEmail} from './accounts.mjs';
function validate(key,digest){
 if(!Buffer.isBuffer(key)||key.length!==32||!Buffer.isBuffer(digest)||digest.length!==32)throw new TypeError('Invalid account email encryption context');
}
export function sealAccountEmail(action,key,digest){
 validate(key,digest);
 if(!accountTokenDigest(action?.token)?.equals(digest)||!normalizeEmail(action.email)||!['verify_email','reset_password'].includes(action.purpose)||(action.role!==undefined&&action.role!=='student'))throw new TypeError('Invalid account action');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.concat([Buffer.from('account-email-v1:'),digest]));
 const encrypted=Buffer.concat([cipher.update(JSON.stringify({email:normalizeEmail(action.email),token:action.token,purpose:action.purpose,...(action.role==='student'?{role:'student'}:{})}),'utf8'),cipher.final()]);
 return Buffer.concat([Buffer.from([1]),iv,cipher.getAuthTag(),encrypted]);
}
export function openAccountEmail(payload,key,digest){
 validate(key,digest);
 if(!Buffer.isBuffer(payload)||payload.length<30||payload.length>16384||payload[0]!==1)throw new TypeError('Invalid encrypted account email');
 const cipher=createDecipheriv('aes-256-gcm',key,payload.subarray(1,13));
 cipher.setAAD(Buffer.concat([Buffer.from('account-email-v1:'),digest]));
 cipher.setAuthTag(payload.subarray(13,29));
 const action=JSON.parse(Buffer.concat([cipher.update(payload.subarray(29)),cipher.final()]).toString('utf8'));
 if(!accountTokenDigest(action?.token)?.equals(digest)||!normalizeEmail(action.email)||!['verify_email','reset_password'].includes(action.purpose)||(action.role!==undefined&&action.role!=='student'))throw new TypeError('Invalid account action');
 return action;
}
// Internal service. HTTP callers must enforce rate limits and return a generic response.
export function accountEmailQueue(pool,key){
 if(!Buffer.isBuffer(key)||key.length!==32)throw new TypeError('Invalid account email key');
 const secret=Buffer.from(key);
 return Object.freeze({async enqueue(emailInput,purpose,{employerOnly=false,studentOnly=false}={}){
  const email=normalizeEmail(emailInput);
  if(!email||employerOnly&&studentOnly)return false;
  const role=studentOnly?'student':'employer';
  const action=createAccountToken(purpose);
  const {rows:[account]}=await pool.query('SELECT id,email FROM accounts WHERE lower(email)=$1 AND account_role=$2'+(employerOnly?' AND EXISTS (SELECT 1 FROM employer_owners WHERE account_id=accounts.id)':studentOnly?' AND EXISTS (SELECT 1 FROM student_accounts WHERE account_id=accounts.id)':''),[email,role]);
  if(!account)return false;
  const payload=sealAccountEmail({...action,email:account.email,...(studentOnly?{role:'student'}:{})},secret,action.digest);
  const {rows:[result]}=await pool.query('SELECT public.queue_account_email($1,$2,$3,$4) AS ok',[account.id,purpose,action.digest,payload]);
  return result.ok===true;
 }});
}
