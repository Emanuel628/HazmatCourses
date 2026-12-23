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
      const account = await client.query('INSERT INTO accounts(email,password_hash) VALUES ($1,$2) RETURNING id',[email,passwordHash]);
      const employer = await client.query('INSERT INTO employers(name) VALUES ($1) RETURNING id',[company]);
      await client.query('INSERT INTO employer_owners(employer_id,account_id) VALUES ($1,$2)',[employer.rows[0].id,account.rows[0].id]);
      await client.query('COMMIT');
      return {accountId:account.rows[0].id,verificationRequired:true};
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { broken=true; }
      throw error;
    } finally { client.release(broken); }
  }
  async function authenticate(emailInput,password) {
    const email = normalizeEmail(emailInput);
    if (!email || typeof password !== 'string' || Buffer.byteLength(password,'utf8')>1024) return null;
    return bounded(async()=>{
      const result = await pool.query('SELECT id,password_hash,verified_at FROM accounts WHERE lower(email)=$1',[email]);
      const account = result.rows[0];
      const matches = await verifyPassword(password,account?.password_hash ?? dummy);
      return matches && account?.verified_at ? {accountId:account.id} : null;
    });
  }
  return Object.freeze({registerEmployer,authenticate});
}
