import {accountTokenDigest} from './account-tokens.mjs';
import {normalizeEmail} from './accounts.mjs';

// Fixed transactional templates; never include passwords or arbitrary user content.
export function accountActionMessage(action,origin){
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.origin!==origin||base.username||base.password)throw new TypeError('Invalid public origin');
 if(!action||!accountTokenDigest(action.token)||!normalizeEmail(action.email))throw new TypeError('Invalid account action');
 const verification=action.purpose==='verify_email';
 if(!verification&&action.purpose!=='reset_password')throw new TypeError('Invalid account action purpose');
 const url=new URL(action.role==='student'?(verification?'/student/verify-email':'/student/reset-password'):(verification?'/verify-email':'/reset-password'),base);
 url.hash='token='+action.token;
 const subject=verification?'Verify your email address':'Reset your password';
 const duration=verification?'24 hours':'30 minutes';
 return {to:normalizeEmail(action.email),subject,text:subject+'\n\nOpen this secure link to continue:\n'+url.href+'\n\nThis link expires in '+duration+' and can only be used once. If you did not request this action, you can ignore this email.'};
}
