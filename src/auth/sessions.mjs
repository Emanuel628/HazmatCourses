import {randomBytes,createHash} from 'node:crypto';
export const IDLE_SECONDS=900;
export const ABSOLUTE_SECONDS=43200;
export const COOKIE_NAME='__Host-hazmat_session';
const valid=token=>typeof token==='string'&&token.length===64&&/^[a-f0-9]+$/.test(token);
const digest=token=>createHash('sha256').update(token).digest();
export function sessionCookie(token){
 if(!valid(token))throw new TypeError('Invalid session token');
 return COOKIE_NAME+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+ABSOLUTE_SECONDS;
}
export const clearSessionCookie=()=>COOKIE_NAME+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0';
export function readSessionCookie(header){
 if(typeof header!=='string'||header.length>8192)return null;
 const values=header.split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE_NAME+'=')).map(x=>x.slice(COOKIE_NAME.length+1));
 return values.length===1&&valid(values[0])?values[0]:null;
}
export function sessionService(pool){
 async function issue(accountId,credentialHash){
  if(typeof credentialHash!=='string'||!credentialHash)throw TypeError('Verified credential required');
  const token=randomBytes(32).toString('hex');
  const {rows:[result]}=await pool.query('SELECT public.issue_auth_session($1,$2,$3) AS ok',[accountId,credentialHash,digest(token)]);
  if(result?.ok!==true)throw Object.assign(Error('Account unavailable'),{code:'INVALID_CREDENTIALS'});
  return token;
 }
 async function verifyEmail(token,registrationAccount,previousToken){
  if(!valid(token))return null;
  const next=randomBytes(32).toString('hex');
  // A random verifier has no known password; it is replaced through normal
  // password recovery when the user verifies outside the registration browser.
  const replacement=['scrypt-v1',randomBytes(16).toString('hex'),randomBytes(32).toString('hex')].join('$');
  const {rows:[result]}=await pool.query('SELECT public.verify_employer_email_session($1,$2,$3,$4,$5) AS outcome',[digest(token),digest(next),registrationAccount??null,replacement,valid(previousToken)?digest(previousToken):null]);
  if(!['verified','password_setup_required'].includes(result?.outcome))return null;
  return {token:next,passwordSetupRequired:result.outcome==='password_setup_required'};
 }
 async function validate(token,{touch=false}={}){
  if(!valid(token))return null;
  const predicate="s.token_hash=$1 AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes' AND (a.verified_at IS NOT NULL OR a.password_login_enabled) AND a.id=s.account_id AND a.account_role='employer'";
  const sql=touch?`UPDATE sessions s SET last_seen_at=now() FROM accounts a WHERE ${predicate} RETURNING s.account_id,s.expires_at,s.last_seen_at,s.reauthenticated_at`:`SELECT s.account_id,s.expires_at,s.last_seen_at,s.reauthenticated_at FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE ${predicate}`;
  const result=await pool.query(sql,[digest(token)]);
  return result.rows[0]??null;
 }
 async function revoke(token){
  if(valid(token))await pool.query('DELETE FROM sessions WHERE token_hash=$1',[digest(token)]);
 }
 async function revokeAll(accountId){await pool.query('DELETE FROM sessions WHERE account_id=$1',[accountId]);}
 return Object.freeze({issue,verifyEmail,validate,revoke,revokeAll});
}
