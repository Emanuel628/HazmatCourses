import {createHash,randomBytes} from 'node:crypto';
import {accountService,normalizeEmail} from '../auth/accounts.mjs';
import {validNewPassword} from '../auth/passwords.mjs';
import {accountTokenDigest} from '../auth/account-tokens.mjs';
import {trustedMutation,attemptLimiter} from '../auth/request-guards.mjs';
import {requestNetwork,trustedProxyAddresses,rateLimitSecret,sharedAttemptLimiter} from '../auth/shared-attempt-limiter.mjs';
import {accountEmailDeliveryConfigured} from '../auth/account-email-config.mjs';
import {accountEmailQueue} from '../auth/account-email-queue.mjs';
import {validAssignment,validFinalAnswers} from './learning.mjs';
import {studentForkliftAssessment,validForkliftAnswers,validRandomizedAnswers} from './forklift-assessment.mjs';

export const STUDENT_COOKIE='__Host-hazmat_student';
const valid=token=>typeof token==='string'&&/^[a-f0-9]{64}$/.test(token);
const digest=token=>createHash('sha256').update(token).digest();
export const studentCookie=token=>STUDENT_COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(token?43200:0);
export function readStudentCookie(header){
 if(typeof header!=='string'||header.length>8192)return null;
 const tokens=header.split(';').map(s=>s.trim()).filter(s=>s.startsWith(STUDENT_COOKIE+'=')).map(s=>s.slice(STUDENT_COOKIE.length+1));
 return tokens.length===1&&valid(tokens[0])?tokens[0]:null;
}
export function studentAccess(pool){
 return Object.freeze({
  async issue(account){
   const token=randomBytes(32).toString('hex');
   const {rows:[result]}=await pool.query('SELECT public.issue_student_session($1,$2,$3) AS ok',[account.accountId,account.credentialHash,digest(token)]);
   return result?.ok===true?token:null;
  },
  async revoke(token){if(valid(token))await pool.query('SELECT public.revoke_student_session($1)',[digest(token)]);},
  async courses(token,{touch=false}={}){
   if(!valid(token))return null;
   const {rows}=await pool.query('SELECT * FROM public.student_course_access($1,$2)',[digest(token),touch]);
   if(!rows.some(r=>r.authenticated===true))return null;
   return [...new Set(rows.filter(r=>r.authenticated&&['ground','air','sea','forklift'].includes(r.course_key)).map(r=>r.course_key))].sort();
  },
  async forklift(token,assignment,revision){
   if(!valid(token)||!validAssignment(assignment)||!/^([a-f0-9]{16})$/.test(revision))return false;
   const {rows:[result]}=await pool.query('SELECT public.forklift_course_access($1,$2,$3) AS ok',[digest(token),assignment,revision]);
   return result?.ok===true;
  },
  async claim(token,invite){
   if(!valid(token)||!valid(invite))return false;
   const {rows:[result]}=await pool.query('SELECT public.claim_student_entitlement($1,$2) AS ok',[digest(token),digest(invite)]);
   return result?.ok===true;
  }
 });
}
const send=(res,status,data)=>res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(data));
async function body(req){
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>8192)throw Object.assign(Error('Body limit'),{code:'BODY_LIMIT'});chunks.push(chunk);}
 const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!input||typeof input!=='object'||Array.isArray(input))throw new TypeError('Invalid body');
 return input;
}
const exact=(input,keys)=>Object.keys(input).length===keys.length&&keys.every(key=>Object.hasOwn(input,key));
export async function studentApi(pool,origin,env=process.env,learning=null,{forkliftRevision}={}){
 const accounts=await accountService(pool),access=studentAccess(pool),forklift=studentForkliftAssessment(pool);
 const queue=accountEmailDeliveryConfigured(env)?accountEmailQueue(pool,Buffer.from(env.ACCOUNT_EMAIL_KEY,'hex')):null;
 const shared=sharedAttemptLimiter(pool,rateLimitSecret(env)),proxies=trustedProxyAddresses(env.EMPLOYER_TRUSTED_PROXY_IPS);
 const local=attemptLimiter({limit:180,windowMs:60000});
 async function claim(bucket,identity){
  if(!shared||!identity)throw Error('Protection unavailable');
  const result=await shared.claim(bucket,identity);
  if(!result.allowed)throw Object.assign(Error('Rate limit'),{code:'RATE_LIMIT',retryAfter:result.retryAfter});
 }
 return async(req,res)=>{
  try{
   const url=new URL(req.url,origin),path=url.pathname.slice('/api/student/'.length),token=readStudentCookie(req.headers.cookie);
   if(url.search||req.headers['sec-fetch-site']==='cross-site')return send(res,403,{error:'FORBIDDEN'});
   if(req.method==='GET'&&path==='learning'){
    if(!learning)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    const assignments=await learning.overview(token);
    return assignments===null?send(res,401,{error:'UNAUTHENTICATED'}):send(res,200,{assignments});
   }
   if(req.method==='GET'&&path==='courses'){
    const courses=await access.courses(token,{touch:true});
    return courses===null?send(res,401,{error:'UNAUTHENTICATED'}):send(res,200,{authenticated:true,courses});
   }
   if(req.method!=='POST')return send(res,405,{error:'METHOD_NOT_ALLOWED'});
   if(!trustedMutation(req,origin))return send(res,403,{error:'FORBIDDEN'});
   const network=requestNetwork(req,proxies),limit=local.consume(network);
   if(!network||!shared)throw Error('Protection unavailable');
   if(!limit.allowed)throw Object.assign(Error('Rate limit'),{code:'RATE_LIMIT',retryAfter:limit.retryAfter});
   await claim('network',network);
   const input=await body(req),email=normalizeEmail(input.email);
   if(path==='register'){
    if(!exact(input,['email','password','first','last'])||!email)return send(res,400,{error:'INVALID_REQUEST'});
    await claim('email','student:'+email);
    const registered=await accounts.registerStudent(input);
    if(!registered)return send(res,409,{error:'CONFLICT'});
    const next=await access.issue(registered);
    if(!next)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    await access.revoke(token);
    res.setHeader('Set-Cookie',studentCookie(next));
    if(queue)try{await queue.enqueue(email,'verify_email',{studentOnly:true});}catch{console.error('[student-auth] Optional verification email could not be queued');}
    return send(res,201,{authenticated:true});
   }
   if(path==='resend-verification'||path==='request-password-reset'){
    if(!queue)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    if(!exact(input,['email'])||!email)return send(res,400,{error:'INVALID_REQUEST'});
    await claim('email','student:'+email);
    const verification=path==='resend-verification';
    await queue.enqueue(email,verification?'verify_email':'reset_password',{studentOnly:true});
    return send(res,202,verification?{verificationRequired:true}:{requested:true});
   }
   if(path==='verify-email'){
    if(!exact(input,['token'])||!accountTokenDigest(input.token))return send(res,400,{error:'INVALID_REQUEST'});
    await claim('token',input.token);
    if(token){
     const {rows:[result]}=await pool.query('SELECT public.verify_signed_in_email($1,$2,$3) AS ok',[accountTokenDigest(input.token),digest(token),'student']);
     if(result?.ok===true)return send(res,200,{verified:true,authenticated:true});
    }
    const next=randomBytes(32).toString('hex'),replacement=['scrypt-v1',randomBytes(16).toString('hex'),randomBytes(32).toString('hex')].join('$');
    const {rows:[result]}=await pool.query('SELECT public.verify_legacy_student_email_session($1,$2,$3) AS ok',[accountTokenDigest(input.token),digest(next),replacement]);
    if(result?.ok!==true)return send(res,400,{error:'INVALID_REQUEST'});
    await access.revoke(token);
    res.setHeader('Set-Cookie',studentCookie(next));
    return send(res,200,{verified:true,authenticated:true});
   }
   if(path==='reset-password'){
    if(!exact(input,['token','password'])||!accountTokenDigest(input.token)||!validNewPassword(input.password))return send(res,400,{error:'INVALID_REQUEST'});
    await claim('token',input.token);
    if(!await accounts.redeemRoleAction(input.token,input.password,'reset_password','student'))return send(res,400,{error:'INVALID_REQUEST'});
    res.setHeader('Set-Cookie',studentCookie(''));
    return send(res,200,{reset:true});
   }
   if(path==='login'){
    if(!exact(input,['email','password'])||!email)return send(res,401,{error:'INVALID_CREDENTIALS'});
    await claim('login','student:'+email);
    const account=await accounts.authenticate(email,input.password,'student');
    const next=account?await access.issue(account):null;
    if(!next)return send(res,401,{error:'INVALID_CREDENTIALS'});
    await access.revoke(token);
    res.setHeader('Set-Cookie',studentCookie(next));
    return send(res,200,{authenticated:true});
   }
   if(path==='logout'){
    if(!exact(input,[]))return send(res,400,{error:'INVALID_REQUEST'});
    await access.revoke(token);res.setHeader('Set-Cookie',studentCookie(''));
    return send(res,200,{authenticated:false});
   }
   if(path==='forklift-final-open'||path==='forklift-final-submit'){
    if(!valid(token))return send(res,401,{error:'UNAUTHENTICATED'});
    if(!forkliftRevision)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    let result;
    if(path==='forklift-final-open'){
     if(!exact(input,['assignment','retry'])||!validAssignment(input.assignment)||typeof input.retry!=='boolean')return send(res,400,{error:'INVALID_REQUEST'});
     result=await forklift.openFinal(token,input.assignment,forkliftRevision,input.retry);
    }else{
     if(!exact(input,['assignment','examId','answers'])||!validAssignment(input.assignment)||!validAssignment(input.examId)||!validRandomizedAnswers(input.answers))return send(res,400,{error:'INVALID_REQUEST'});
     result=await forklift.submitFinal(token,input.assignment,forkliftRevision,input.examId,input.answers);
    }
    return result.error?send(res,result.error==='UNAVAILABLE'?403:result.error==='INVALID_ANSWERS'?400:409,result):send(res,200,result);
   }
   if(path==='forklift-assessment-history'||path==='forklift-assessment-submit'){
    if(!valid(token))return send(res,401,{error:'UNAUTHENTICATED'});
    if(path==='forklift-assessment-history'){
     if(!exact(input,['assignment'])||!validAssignment(input.assignment))return send(res,400,{error:'INVALID_REQUEST'});
     const result=await forklift.history(token,input.assignment);
     return result===null?send(res,403,{error:'UNAVAILABLE'}):send(res,200,result);
    }
    if(!exact(input,['assignment','requestId','version','answers'])||!validAssignment(input.assignment)||!validAssignment(input.requestId)||input.version==='forklift-final-v1'||!validForkliftAnswers(input.version,input.answers))return send(res,400,{error:'INVALID_REQUEST'});
    if(forkliftRevision&&!await access.forklift(token,input.assignment,forkliftRevision))return send(res,403,{error:'UNAVAILABLE'});
    const result=await forklift.submit(token,input.assignment,input.requestId,input.version,input.answers);
    return result.error?send(res,result.error==='UNAVAILABLE'?403:result.error==='INVALID_ANSWERS'?400:409,result):send(res,200,result);
   }
   if(path==='final-state'||path==='final-submit'){
    if(!learning)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    if(!valid(token))return send(res,401,{error:'UNAUTHENTICATED'});
    if(path==='final-state'){
     if(!exact(input,['assignment'])||!validAssignment(input.assignment))return send(res,400,{error:'INVALID_REQUEST'});
     const state=await learning.state(token,input.assignment);
     return state===null?send(res,403,{error:'UNAVAILABLE'}):send(res,200,state);
    }
    if(!exact(input,['assignment','requestId','answers'])||!validAssignment(input.assignment)||!validAssignment(input.requestId)||!validFinalAnswers(input.answers))return send(res,400,{error:'INVALID_REQUEST'});
    const result=await learning.submit(token,input.assignment,input.requestId,input.answers);
    return result.error?send(res,result.error==='UNAVAILABLE'?403:result.error==='INVALID_ANSWERS'?400:409,result):send(res,200,result);
   }
   if(path==='claim'){
    if(!valid(token)||await access.courses(token)===null)return send(res,401,{error:'UNAUTHENTICATED'});
    if(!exact(input,['token'])||!valid(input.token))return send(res,400,{error:'INVALID_REQUEST'});
    await claim('token',input.token);
    return await access.claim(token,input.token)?send(res,200,{claimed:true}):send(res,400,{error:'INVALID_OR_UNAVAILABLE_INVITATION'});
   }
   return send(res,404,{error:'NOT_FOUND'});
  }catch(error){
   if(error.code==='RATE_LIMIT'){res.setHeader('Retry-After',String(error.retryAfter));return send(res,429,{error:'RATE_LIMIT'});}
   if(error.code==='BODY_LIMIT')return send(res,413,{error:'INVALID_REQUEST'});
   if(error instanceof TypeError||error instanceof SyntaxError)return send(res,400,{error:'INVALID_REQUEST'});
   if(error.code==='AUTH_BUSY')return send(res,503,{error:'SERVICE_UNAVAILABLE'});
   return send(res,503,{error:'SERVICE_UNAVAILABLE'});
  }
 };
}
