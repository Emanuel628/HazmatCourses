import {randomBytes,createHash} from 'node:crypto';

const purposes=new Set(['verify_email','reset_password']);
export function accountTokenDigest(token){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null;
 return createHash('sha256').update(token).digest();
}
// Internal primitives only. Callers must enforce account ownership, request limits,
// transactional delivery and atomic redemption. Never log the returned token.
export function createAccountToken(purpose){
 if(!purposes.has(purpose))throw new TypeError('Invalid token purpose');
 const token=randomBytes(32).toString('hex');
 return {token,digest:accountTokenDigest(token),purpose,ttlSeconds:purpose==='verify_email'?86400:1800};
}
