import {createHash} from 'node:crypto';
import {accountService,normalizeEmail} from '../auth/accounts.mjs';
import {validNewPassword} from '../auth/passwords.mjs';
import {accountEmailDeliveryConfigured} from '../auth/account-email-config.mjs';
import {sessionService,readSessionCookie,sessionCookie,clearSessionCookie} from '../auth/sessions.mjs';
import {trustedMutation,attemptLimiter} from '../auth/request-guards.mjs';
import {requestNetwork,trustedProxyAddresses,rateLimitSecret,sharedAttemptLimiter} from '../auth/shared-attempt-limiter.mjs';
import {readRegistrationProof,clearRegistrationProofCookie} from '../auth/employer-registration-proof.mjs';
import {accountTokenDigest} from '../auth/account-tokens.mjs';
import {accountEmailQueue} from '../auth/account-email-queue.mjs';
import {contactService} from './contacts.mjs';
import {forkliftPracticalService} from './forklift-practical.mjs';
import {renewalDeliveryConfigured} from './notice-preferences.mjs';
const send=(res,status,data)=>res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(data));
async function body(req){
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>262144)throw Object.assign(Error('Body too large'),{code:'BODY_LIMIT'});chunks.push(chunk);}
 const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!value||typeof value!=='object'||Array.isArray(value))throw new TypeError('Invalid body');
 return value;
}
export async function employerApi(pool,origin,payments=null,env=process.env){
 const accounts=await accountService(pool),sessions=sessionService(pool),contacts=contactService(pool),practical=forkliftPracticalService(pool);
 const key=env.ACCOUNT_EMAIL_KEY;
 const queue=accountEmailDeliveryConfigured(env)?accountEmailQueue(pool,Buffer.from(key,'hex')):null;
 // Mirrors the server.mjs condition for starting the renewal notice worker.
 const noticesConfigured=renewalDeliveryConfigured(env);
 const shared=sharedAttemptLimiter(pool,rateLimitSecret(env)),proxies=trustedProxyAddresses(env.EMPLOYER_TRUSTED_PROXY_IPS);
 // Report configuration and database failures without exposing credentials or identifiers.
 const loggedAuthFailures=new Set();
 function authDiagnostic(reason,code=''){
  const safeCode=typeof code==='string'&&/^[0-9A-Z]{5}$/.test(code)?code:'';
  const key=reason+':'+safeCode;
  if(loggedAuthFailures.has(key))return;
  loggedAuthFailures.add(key);
  console.error('[employer-auth] '+reason+(safeCode?' (SQLSTATE '+safeCode+')':''));
 }
 if(!shared)authDiagnostic('Missing or invalid AUTH_RATE_LIMIT_KEY (requires 64 hexadecimal characters)');
 const localNetwork=attemptLimiter({limit:180,windowMs:60000}),workspace=attemptLimiter({limit:120,windowMs:60000});
 const authPaths=new Set(['/api/employer/register','/api/employer/resend-verification','/api/employer/verify-email','/api/employer/login','/api/employer/request-password-reset','/api/employer/reset-password']);
 const rateError=retryAfter=>Object.assign(Error('Rate limit'),{code:'RATE_LIMIT',retryAfter});
 const protectionError=()=>Object.assign(Error('Authentication protection unavailable'),{code:'AUTH_PROTECTION_UNAVAILABLE'});
 async function claim(bucket,identity){
  if(!shared||!identity)throw protectionError();
  let result;
  try{result=await shared.claim(bucket,identity);}catch(error){
   authDiagnostic('Shared authentication limiter failed; check migration 021 and runtime grants',error.code);
   throw protectionError();
  }
  if(!result.allowed)throw rateError(result.retryAfter);
 }
 return async(req,res)=>{
  let signIn=false;
  try{
   const url=new URL(req.url,origin),path=url.pathname,token=readSessionCookie(req.headers.cookie);
   if(req.method==='POST'&&!trustedMutation(req,origin))return send(res,403,{error:'FORBIDDEN'});
   if(req.method==='POST'&&authPaths.has(path)){
    if(!queue&&['/api/employer/resend-verification','/api/employer/request-password-reset'].includes(path))return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    const network=requestNetwork(req,proxies);
    if(!network){authDiagnostic('Unable to determine request network; check EMPLOYER_TRUSTED_PROXY_IPS configuration');throw protectionError();}
    if(!shared)throw protectionError();
    const local=localNetwork.consume(network);if(!local.allowed)throw rateError(local.retryAfter);
    await claim('network',network);
   }
   if(path==='/api/employer/register'&&req.method==='POST'){
    const input=await body(req),email=normalizeEmail(input.email);
    if(!email)return send(res,400,{error:'INVALID_REQUEST'});
    await claim('email','employer:'+email);
    const registered=await accounts.registerEmployer(input);
    const next=await sessions.issue(registered.accountId,registered.credentialHash);
    await sessions.revoke(token);
    res.setHeader('Set-Cookie',sessionCookie(next));
    // Optional mailbox confirmation must never prevent account creation.
    if(queue)try{await queue.enqueue(email,'verify_email',{employerOnly:true});}catch{authDiagnostic('Optional verification email could not be queued');}
    return send(res,201,{authenticated:true});
   }
   if(path==='/api/employer/resend-verification'&&req.method==='POST'){
    if(!queue)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    const input=await body(req),email=normalizeEmail(input.email);
    if(Object.keys(input).length!==1||!email)return send(res,400,{error:'INVALID_REQUEST'});
    await claim('email','employer:'+email);
    await queue.enqueue(email,'verify_email',{employerOnly:true});
    return send(res,202,{verificationRequired:true});
   }
   if(path==='/api/employer/verify-email'&&req.method==='POST'){
    const input=await body(req);
    if(Object.keys(input).length!==1||!accountTokenDigest(input.token))return send(res,400,{error:'INVALID_REQUEST'});
    await claim('token',input.token);
    if(token){
     const {rows:[result]}=await pool.query('SELECT public.verify_signed_in_email($1,$2,$3) AS ok',[accountTokenDigest(input.token),createHash('sha256').update(token).digest(),'employer']);
     if(result?.ok===true)return send(res,200,{verified:true,authenticated:true});
    }
    const verified=await sessions.verifyEmail(input.token,readRegistrationProof(req.headers.cookie,key),token);
    if(!verified)return send(res,400,{error:'INVALID_REQUEST'});
    res.setHeader('Set-Cookie',[sessionCookie(verified.token),clearRegistrationProofCookie()]);
    return send(res,200,{verified:true,authenticated:true});
   }
   if(path==='/api/employer/request-password-reset'&&req.method==='POST'){
    if(!queue)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    const input=await body(req),email=normalizeEmail(input.email);
    if(Object.keys(input).length!==1||!email)return send(res,400,{error:'INVALID_REQUEST'});
    await claim('email','employer:'+email);
    await queue.enqueue(email,'reset_password',{employerOnly:true});
    return send(res,202,{requested:true});
   }
   if(path==='/api/employer/reset-password'&&req.method==='POST'){
    const input=await body(req);
    if(Object.keys(input).length!==2||!accountTokenDigest(input.token)||!validNewPassword(input.password))return send(res,400,{error:'INVALID_REQUEST'});
    await claim('token',input.token);
    if(!await accounts.resetPassword(input.token,input.password,{employerOnly:true}))return send(res,400,{error:'INVALID_REQUEST'});
    res.setHeader('Set-Cookie',clearSessionCookie());
    return send(res,200,{reset:true});
   }
   if(path==='/api/employer/login'&&req.method==='POST'){
    signIn=true;
    const input=await body(req);
    const email=normalizeEmail(input.email);
    if(email)await claim('login','employer:'+email);
    const account=await accounts.authenticate(input.email,input.password,'employer');
    if(!account)return send(res,401,{error:'INVALID_CREDENTIALS'});
    const owner=await pool.query('SELECT employer_id FROM employer_owners WHERE account_id=$1',[account.accountId]);
    if(owner.rowCount!==1)return send(res,401,{error:'INVALID_CREDENTIALS'});
    const next=await sessions.issue(account.accountId,account.credentialHash);
    await sessions.revoke(token);
    res.setHeader('Set-Cookie',sessionCookie(next));return send(res,200,{authenticated:true});
   }
   if(path==='/api/employer/logout'&&req.method==='POST'){
    await sessions.revoke(token);res.setHeader('Set-Cookie',clearSessionCookie());return send(res,200,{authenticated:false});
   }
   if(!token)return send(res,401,{error:'UNAUTHENTICATED'});
   const local=workspace.consume(token);if(!local.allowed)throw rateError(local.retryAfter);
   const session=await sessions.validate(token,{touch:path!=='/api/employer/session'});
   if(!session)return send(res,401,{error:'UNAUTHENTICATED'});
   const owner=await pool.query("SELECT e.name,a.employer_password_setup_required FROM sessions s JOIN accounts a ON a.id=s.account_id JOIN employer_owners o ON o.account_id=a.id JOIN employers e ON e.id=o.employer_id WHERE s.token_hash=$1 AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes' AND (a.verified_at IS NOT NULL OR a.password_login_enabled)",[createHash('sha256').update(token).digest()]);
   if(owner.rowCount!==1)return send(res,401,{error:'UNAUTHENTICATED'});
   // Shared account-keyed mutation budget survives session rotation and multiple replicas.
   if(req.method==='POST')await claim('workspace',String(session.account_id));
   if(path==='/api/employer/session'&&req.method==='GET')return send(res,200,{authenticated:true,company:owner.rows[0].name,passwordSetupRequired:owner.rows[0].employer_password_setup_required===true});
   const practicalEnabled=env.FORKLIFT_EMPLOYER_READ_ENABLED==='true'&&env.FORKLIFT_EMPLOYER_PRACTICAL_ENABLED==='true';
   const certificationEnabled=practicalEnabled&&env.FORKLIFT_EMPLOYER_CERTIFICATION_ENABLED==='true';
   if(path.startsWith('/api/employer/forklift-certification/')){
    if(!certificationEnabled)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    if(req.method!=='POST')return send(res,405,{error:'METHOD_NOT_ALLOWED'});
    if(url.searchParams.size)return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await practical.certificationWrite(token,path.split('/').pop(),await body(req)));
   }
   if(path==='/api/employer/forklift-candidates'){
    if(!practicalEnabled)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    if(req.method!=='GET')return send(res,405,{error:'METHOD_NOT_ALLOWED'});
    const p=url.searchParams;
    if([...p.keys()].some(k=>!['search','offset'].includes(k)||p.getAll(k).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await practical.candidates(token,p.get('search')??'',Number(p.get('offset')??0)));
   }
   if(path.startsWith('/api/employer/forklift-practical/')){
    if(!practicalEnabled)return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    if(req.method!=='POST')return send(res,405,{error:'METHOD_NOT_ALLOWED'});
    if(url.searchParams.size)return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await practical.write(token,path.split('/').pop(),await body(req)));
   }
   if(path==='/api/employer/forklift-scopes'||path==='/api/employer/forklift-history'){
    if(env.FORKLIFT_EMPLOYER_READ_ENABLED!=='true')return send(res,503,{error:'SERVICE_UNAVAILABLE'});
    if(req.method!=='GET')return send(res,405,{error:'METHOD_NOT_ALLOWED'});
    const p=url.searchParams,history=path.endsWith('history'),keys=history?['id','limit','offset']:['limit','offset'];
    if([...p.keys()].some(k=>!keys.includes(k)||p.getAll(k).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    const limit=Number(p.get('limit')??25),offset=Number(p.get('offset')??0);
    const page=history?await contacts.forkliftHistory(token,p.get('id'),limit,offset):await contacts.forkliftScopes(token,limit,offset);
    if(certificationEnabled&&!history){
     const states=await practical.certificationStatus(token,page.records.map(r=>r.id));
     page.records=page.records.map(r=>({...r,certificationState:states[r.id]??{status:'unavailable'}}));
    }
    return send(res,200,{...page,practicalEnabled,certificationEnabled});
   }
   if(path==='/api/employer/profile'&&req.method==='GET'){
    if(url.searchParams.size)return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.getCompanyProfile(token));
   }
   if(path==='/api/employer/contact-deletion-preview'&&req.method==='GET'){
    if(url.searchParams.size)return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.contactDeletionPreview(token));
   }
   if(path==='/api/employer/overview'&&req.method==='GET')return send(res,200,await contacts.overview(token));
   if(path==='/api/employer/training-matrix'&&req.method==='GET'){
    const params=url.searchParams,keys=['search','department','location','course','access','learning','renewal','through','limit','offset'];
    if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.trainingMatrix(token,{search:params.get('search')||'',department:params.get('department')||'',location:params.get('location')||'',course:params.get('course')||'',access:params.get('access')||'',learning:params.get('learning')||'',renewal:params.get('renewal')||'',through:params.get('through')||'',limit:Number(params.get('limit')??25),offset:Number(params.get('offset')??0)}));
   }
   if(path==='/api/employer/checkout-requests'&&req.method==='GET'){
    const params=url.searchParams;
    if([...params.keys()].some(k=>k!=='offset'||params.getAll(k).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,payments?await payments.list(token,{offset:Number(params.get('offset')??0)}):{configured:false,available:false,requests:[],total:0});
   }
   if(path==='/api/employer/purchases'&&req.method==='GET'){
    const params=url.searchParams,keys=['search','course','status','limit','offset'];
    if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.listPurchases(token,{search:params.get('search')??'',course:params.get('course')??'',status:params.get('status')??'',limit:Number(params.get('limit')??25),offset:Number(params.get('offset')??0)}));
   }
   if(path==='/api/employer/purchase-order'&&req.method==='GET'){
    const params=url.searchParams;
    if([...params.keys()].some(key=>key!=='id'||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.getPurchaseOrder(token,{id:params.get('id')}));
   }
   if(path==='/api/employer/training-records'&&req.method==='GET'){
    const params=url.searchParams,keys=['search','course','source','status','limit','offset'];
    if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.listTrainingRecords(token,{search:params.get('search')||'',course:params.get('course')||'',source:params.get('source')||'',status:params.get('status')??'active',limit:Number(params.get('limit')??25),offset:Number(params.get('offset')??0)}));
   }
   if(path==='/api/employer/training-records/export'&&req.method==='GET'){
    const params=url.searchParams,keys=['search','course','source','status'];
    if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.exportTrainingRecords(token,{search:params.get('search')??'',course:params.get('course')??'',source:params.get('source')??'',status:params.get('status')??'active'}));
   }
   if(path==='/api/employer/training-certificates'&&req.method==='GET'){
    const params=url.searchParams,keys=['recordId','offset'];
    if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.listCourseCertificates(token,{recordId:params.get('recordId'),offset:Number(params.get('offset')??0)}));
   }
   if(path==='/api/employer/training-reviews'&&req.method==='GET'){
    const params=url.searchParams,keys=['source','recordId','offset'];
    if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.listTrainingReviews(token,{source:params.get('source'),recordId:params.get('recordId'),offset:Number(params.get('offset')??0)}));
   }
   if(path==='/api/employer/training-record'&&req.method==='GET'){
    const params=url.searchParams,keys=['source','id'];
    if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.getTrainingRecord(token,{source:params.get('source'),id:params.get('id')}));
   }
   if(path==='/api/employer/external-records'&&req.method==='GET'){
    const params=url.searchParams,keys=['search','contact','course','state','through','limit','offset'];
    if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.listExternal(token,{search:params.get('search')||'',contact:params.get('contact')||'',course:params.get('course')||'',state:params.get('state')||'',through:params.get('through')||'',limit:Number(params.get('limit')??25),offset:Number(params.get('offset')??0)}));
   }
   if(path==='/api/employer/renewal-notices'&&req.method==='GET'){
    const params=url.searchParams,keys=['status','limit','offset'];
    if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    const result=await contacts.listNotices(token,{status:params.get('status')||'',limit:Number(params.get('limit')??25),offset:Number(params.get('offset')??0)});
    return send(res,200,{enabled:noticesConfigured&&result.preferences.verified&&result.preferences.enabled,configured:noticesConfigured,...result});
   }
   if(path==='/api/employer/contacts/departments'&&req.method==='GET')return send(res,200,await contacts.departments(token));
   if(path==='/api/employer/contacts'&&req.method==='GET')return send(res,200,await contacts.list(token,{search:url.searchParams.get('search')||'',department:url.searchParams.get('department')||'',location:url.searchParams.get('location')||'',limit:Number(url.searchParams.get('limit')??50),offset:Number(url.searchParams.get('offset')??0)}));
   if(path==='/api/employer/contacts/suggest'&&req.method==='GET'){
    const params=url.searchParams;
    if([...params.keys()].some(key=>!['first','last'].includes(key)||params.getAll(key).length!==1))return send(res,400,{error:'INVALID_REQUEST'});
    return send(res,200,await contacts.suggest(token,params.get('first')||'',params.get('last')||''));
   }
   if(req.method!=='POST')return send(res,405,{error:'METHOD_NOT_ALLOWED'});
   const input=await body(req);
   const actions={
    '/api/employer/renewal-notice-preferences':async()=>({configured:noticesConfigured,...await contacts.saveNoticePreferences(token,input,noticesConfigured)}),
    '/api/employer/training-reviews':()=>contacts.recordTrainingReview(token,input),
    '/api/employer/training-reviews/withdraw':()=>contacts.withdrawTrainingReview(token,input),
    '/api/employer/external-records':()=>contacts.createExternal(token,input),
    '/api/employer/external-records/withdraw':()=>contacts.withdrawExternal(token,input),
    '/api/employer/contacts':()=>contacts.create(token,input),
    '/api/employer/contacts/update':()=>contacts.update(token,input.id,input.version,input.contact),
    '/api/employer/contacts/delete':()=>contacts.deleteSelected(token,input.targets),
    '/api/employer/profile':()=>{if(url.searchParams.size)throw Object.assign(Error('Invalid profile'),{code:'INVALID_PROFILE'});return contacts.updateCompanyProfile(token,input);},
    '/api/employer/contacts/delete-all':()=>{if(url.searchParams.size||Object.keys(input).length!==2||!Object.hasOwn(input,'confirmation')||!Object.hasOwn(input,'expectedCount'))throw Object.assign(Error('Invalid confirmation'),{code:'INVALID_CONFIRMATION'});return contacts.deleteAll(token,input.confirmation,input.expectedCount);},
    '/api/employer/contacts/import-preview':()=>{if(Object.keys(input).length!==1||!Object.hasOwn(input,'items'))throw Object.assign(Error('Invalid preview'),{code:'INVALID_IMPORT'});return contacts.previewImport(token,input.items);},
    '/api/employer/contacts/import':()=>{if(Object.keys(input).length!==3||Object.keys(input).some(k=>!['reviewId','items','options'].includes(k)))throw Object.assign(Error('Invalid import'),{code:'INVALID_IMPORT'});return contacts.importContacts(token,input.items,input.options,input.reviewId);},
    '/api/employer/contacts/department':()=>contacts.changeDepartment(token,input.previous,input.next),
    '/api/employer/contacts/enrollment-match':()=>contacts.enrollmentMatch(token,input),
    '/api/employer/checkout':()=>{if(!payments||url.searchParams.size)throw Object.assign(Error('Checkout unavailable'),{code:'CHECKOUT_UNAVAILABLE'});return payments.start(token,input);},
    '/api/employer/enrollment':()=>contacts.requestEnrollment(token,input),
    '/api/employer/enrollment/bulk':()=>contacts.requestBulkEnrollment(token,input),
    '/api/employer/reauthenticate':async()=>{await claim('reauth',session.account_id);return {authenticated:await accounts.reauthenticate(token,input.password)};}
   };
   if(!Object.hasOwn(actions,path))return send(res,404,{error:'NOT_FOUND'});
   return send(res,200,await actions[path]());
  }catch(error){
   const code=error.code;
   if(code==='UNAUTHENTICATED'||code==='INVALID_CREDENTIALS')return send(res,401,{error:code});
   if(code==='CHECKOUT_NOT_FOUND')return send(res,404,{error:code});
   if(code==='CHECKOUT_UNAVAILABLE')return send(res,503,{error:code});
   if(code==='CHECKOUT_CONFLICT'||code==='CHECKOUT_RECONCILE')return send(res,409,{error:code});
   if(code==='TRAINING_EXPORT_LIMIT')return send(res,422,{error:code});
   if(code==='TRAINING_RECORD_NOT_FOUND'||code==='FORKLIFT_SCOPE_NOT_FOUND'||code==='PURCHASE_ORDER_NOT_FOUND')return send(res,404,{error:code});
   if(code==='NOTICE_NOT_AUTHORIZED')return send(res,403,{error:code});
   if(code==='REAUTH_REQUIRED')return send(res,403,{error:code});
   if(code==='AUTH_PROTECTION_UNAVAILABLE')return send(res,503,{error:'SERVICE_UNAVAILABLE'});
   if(code==='RATE_LIMIT'||code==='AUTH_BUSY'){res.setHeader('Retry-After',String(error.retryAfter||1));return send(res,429,{error:'TRY_LATER'});}
   if(code==='23505'||['PROFILE_CONFLICT','NOTICE_PREFERENCE_CONFLICT','EXTERNAL_RECORD_CONFLICT','TRAINING_REVIEW_CONFLICT','CONTACT_CONFLICT','REQUEST_CONFLICT','FORKLIFT_RETRAINING_REQUIRED','ENROLLMENT_CONFLICT','DEPARTMENT_CONFLICT','SAME_NAME_CONFIRMATION_REQUIRED','DEPARTMENT_CONFIRMATION_REQUIRED','IMPORT_REVIEW_EXPIRED','IMPORT_REVIEW_CONFLICT'].includes(code))return send(res,409,{error:code==='23505'?'CONFLICT':code});
   if(error instanceof SyntaxError||error instanceof TypeError||code?.startsWith('INVALID_'))return send(res,400,{error:'INVALID_REQUEST'});
   if(code==='BODY_LIMIT')return send(res,413,{error:code});
   if(signIn)authDiagnostic('Sign-in database or session service failed; check deployed migrations and runtime grants',code);
   return send(res,503,{error:'SERVICE_UNAVAILABLE'});
  }
 };
}



