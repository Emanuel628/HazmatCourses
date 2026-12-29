import {accountTokenDigest} from './account-tokens.mjs';
import {normalizeEmail} from './accounts.mjs';
import {transactionalMessage} from '../email/transactional.mjs';

// Fixed transactional templates; never include passwords or arbitrary user content.
export function accountActionMessage(action,origin){
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.origin!==origin||base.username||base.password)throw new TypeError('Invalid public origin');
 if(!action||!accountTokenDigest(action.token)||!normalizeEmail(action.email))throw new TypeError('Invalid account action');
 const verification=action.purpose==='verify_email';
 if(!verification&&action.purpose!=='reset_password')throw new TypeError('Invalid account action purpose');
 const url=new URL(action.role==='student'?(verification?'/student/verify-email':'/student/reset-password'):(verification?'/verify-email':'/reset-password'),base);
 url.hash='token='+action.token;
 const account=action.role==='student'?'student':'employer';
 const heading=verification?'Verify your email address':'Reset your password';
 const duration=verification?'24 hours':'30 minutes';
 return transactionalMessage({
  to:normalizeEmail(action.email),subject:heading+' ('+account+' account)',heading,
  paragraphs:[verification?'Confirm the email address for your Nine Diamonds '+account+' account.':'We received a request to reset the password for your Nine Diamonds '+account+' account.'],
  action:{label:verification?'Verify email address':'Reset password',url:url.href},
  closing:['This link expires in '+duration+' and can only be used once. If you did not request this action, you can ignore this email.']
 });
}
