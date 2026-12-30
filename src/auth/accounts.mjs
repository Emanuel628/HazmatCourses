import { createHash } from 'node:crypto';
import {createAccountToken,accountTokenDigest} from './account-tokens.mjs';
import { hashPassword, verifyPassword, validNewPassword } from './passwords.mjs';

// Dependency-injected PostgreSQL pool; never expose this service directly to HTTP.
// Public callers must first enforce request limits, CSRF, abuse controls and verification.
export function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(email)) return null;
  const [local,domain] = email.split('@');
  if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..') || domain.split('.').some(label=>label.length>63||label.startsWith('-')||label.endsWith('-')||!label)) return null;
  return email;
}
export async function accountService(pool) {
  // One dummy hash per service instance; unknown accounts still incur verification work.
  const dummy = await hashPassword('dummy credential never used for login');
  let active = 0;
  async function bounded(work) {
    if (active >= 2) throw Object.assign(new Error('Authentication temporarily busy'), {code:'AUTH_BUSY'});
    active++;
    try { return await work(); } finally { active--; }
  }
  async function registerEmployer(input) {
    if (!input || typeof input !== 'object' || Object.keys(input).some(k=>!['email','password','company'].includes(k))) throw new TypeError('Invalid registration');
    const email = normalizeEmail(input.email);
    const company = typeof input.company === 'string' ? input.company.trim().replace(/\s+/g,' ') : '';
    if (!email || !validNewPassword(input.password) || !company || [...company].length>120 || /[\u0000-\u001f\u007f]/.test(company)) throw new TypeError('Invalid registration');
    const passwordHash = await bounded(()=>hashPassword(input.password));
    const client = await pool.connect();
    let broken = false;
    try {
      await client.query('BEGIN');
      const account = await client.query('INSERT INTO accounts(email,password_hash,password_login_enabled) VALUES ($1,$2,true) RETURNING id',[email,passwordHash]);
      const employer = await client.query('INSERT INTO employers(name) VALUES ($1) RETURNING id',[company]);
      await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES ($1,$2)',[employer.rows[0].id,account.rows[0].id]);
      await client.query('COMMIT');
      return {accountId:account.rows[0].id,credentialHash:passwordHash};
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { broken=true; }
      throw error;
    } finally { client.release(broken); }
  }
  async function registerStudent(input) {
    if(!input||typeof input!=='object'||Object.keys(input).some(k=>!['email','password','first','last'].includes(k)))throw new TypeError('Invalid registration');
    const email=normalizeEmail(input.email);
    const name=v=>typeof v==='string'&&v.trim()&&[...v.trim()].length<=80&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():null;
    const first=name(input.first),last=name(input.last);
    if(!email||!first||!last||!validNewPassword(input.password))throw new TypeError('Invalid registration');
    const passwordHash=await bounded(()=>hashPassword(input.password));
    const {rows:[result]}=await pool.query('SELECT public.register_student_open($1,$2,$3,$4) AS id',[email,passwordHash,first,last]);
    return result?.id?{accountId:result.id,credentialHash:passwordHash}:null;
  }
  async function redeemRoleAction(token,password,purpose,role){
    const digest=accountTokenDigest(token);
    if(!digest||!validNewPassword(password)||!['verify_email','reset_password'].includes(purpose)||!['student','employer'].includes(role))return false;
    return bounded(async()=>{
      const passwordHash=await hashPassword(password);
      const {rows:[result]}=await pool.query('SELECT public.redeem_role_account_action($1,$2,$3,$4) AS ok',[digest,purpose,passwordHash,role]);
      return result?.ok===true;
    });
  }
  async function authenticate(emailInput,password,role='employer') {
    const email = normalizeEmail(emailInput);
    if (!['employer','student'].includes(role)||!email || typeof password !== 'string' || Buffer.byteLength(password,'utf8')>1024) return null;
    return bounded(async()=>{
      const result = await pool.query('SELECT id,password_hash,verified_at,password_login_enabled FROM accounts WHERE lower(email)=$1 AND account_role=$2',[email,role]);
      const account = result.rows[0];
      const matches = await verifyPassword(password,account?.password_hash ?? dummy);
      return matches && (account?.verified_at||account?.password_login_enabled===true) ? {accountId:account.id,credentialHash:account.password_hash} : null;
    });
  }
  async function reauthenticate(token,password){
    if(typeof token!=='string'||token.length!==64||!/^[a-f0-9]+$/.test(token)||typeof password!=='string'||Buffer.byteLength(password,'utf8')>1024)return false;
    return bounded(async()=>{
      const digest=createHash('sha256').update(token).digest();
      const result=await pool.query("SELECT a.id,a.password_hash FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=$1 AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes' AND (a.verified_at IS NOT NULL OR a.password_login_enabled)",[digest]);
      const account=result.rows[0];
      const matches=await verifyPassword(password,account?.password_hash??dummy);
      if(!matches||!account)return false;
      const updated=await pool.query("UPDATE sessions s SET reauthenticated_at=now(),last_seen_at=now() FROM accounts a WHERE s.token_hash=$1 AND s.account_id=$2 AND a.id=s.account_id AND a.password_hash=$3 AND (a.verified_at IS NOT NULL OR a.password_login_enabled) AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes'",[digest,account.id,account.password_hash]);
      return updated.rowCount===1;
    });
  }
  // Internal only: the caller must enforce rate limits and deliver solely to the stored email.
  async function issueAction(emailInput,purpose,role='employer'){
    const email=normalizeEmail(emailInput);
    if(!email||!['employer','student'].includes(role))return null;
    const action=createAccountToken(purpose);
    const {rows:[account]}=await pool.query('SELECT id,email FROM accounts WHERE lower(email)=$1 AND account_role=$2',[email,role]);
    if(!account)return null;
    const {rows:[result]}=await pool.query('SELECT public.issue_account_action($1,$2,$3) AS ok',[account.id,purpose,action.digest]);
    return result.ok?{email:account.email,token:action.token,purpose,ttlSeconds:action.ttlSeconds}:null;
  }
  async function verifyEmail(token,password){
    const digest=accountTokenDigest(token);
    if(!digest)return false;
    // Employer activation installs a password chosen by the holder of the email link.
    // The database rejects passwordless verification of employer accounts.
    if(password!==undefined){
      if(!validNewPassword(password))return false;
      return bounded(async()=>{
        const passwordHash=await hashPassword(password);
        const {rows:[result]}=await pool.query('SELECT public.redeem_account_action($1,$2,$3) AS ok',[digest,'verify_email',passwordHash]);
        return result.ok===true;
      });
    }
    const {rows:[result]}=await pool.query('SELECT public.redeem_account_action($1,$2,$3) AS ok',[digest,'verify_email',null]);
    return result.ok===true;
  }
  async function resetPassword(token,password,{employerOnly=false}={}){
    const digest=accountTokenDigest(token);
    if(!digest||!validNewPassword(password))return false;
    return bounded(async()=>{
      const passwordHash=await hashPassword(password);
      const {rows:[result]}=employerOnly?await pool.query('SELECT public.redeem_employer_password_reset($1,$2) AS ok',[digest,passwordHash]):await pool.query('SELECT public.redeem_account_action($1,$2,$3) AS ok',[digest,'reset_password',passwordHash]);
      return result.ok===true;
    });
  }
  return Object.freeze({registerEmployer,registerStudent,redeemRoleAction,authenticate,reauthenticate,issueAction,verifyEmail,resetPassword});
}
