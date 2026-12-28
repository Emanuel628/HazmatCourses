import {trustedProxyAddresses} from '../auth/shared-attempt-limiter.mjs';
import {accountEmailDeliveryConfigured} from '../auth/account-email-config.mjs';
export const requiredEvidence=Object.freeze([
 'identityAndEmail','tenantIsolationAndTls','proxyAndAbuseProtection','privacyAndRetention',
 'backupsAndRestore','incidentResponseAndVendors','paymentRefundAndDelivery',
 'groundRegulatoryAndCourseApproval','regressionAccessibilityAndDeployedReview'
]);
const hex=(value,n)=>typeof value==='string'&&new RegExp('^[a-f0-9]{'+n+'}$','i').test(value);
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const reference=value=>typeof value==='string'&&value.trim()===value&&value.length>=8&&value.length<=500&&!/[\u0000-\u001f\u007f]/.test(value)&&!/^(pending|tbd|todo|replace|placeholder|unapproved|not approved|none|n\/a|example|fixture)\b/i.test(value);
const canonicalHttpsOrigin=value=>{
 if(typeof value!=='string')return false;
 try{const url=new URL(value);return url.protocol==='https:'&&url.origin===value;}catch{return false;}
};
const validApprovedAt=(value,now)=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value))return false;
 const time=Date.parse(value);
 return Number.isFinite(time)&&time<=now&&new Date(time).toISOString()===(value.length===20?value.slice(0,-1)+'.000Z':value);
};
export function commercialReleaseGate(env,revision,paymentConfig,now=Date.now()){
 // A test-mode checkout remains isolated and requires its existing explicit
 // opt-in. A live Stripe key can never activate commercial checkout by itself.
 if(env.COMMERCIAL_RELEASE_ENABLED!=='true'){
  if(paymentConfig?.live===true)throw Error('Live checkout requires commercial release approval');
  return false;
 }
 if(!paymentConfig?.live||env.EMPLOYER_BACKEND_ENABLED!=='true'||env.STUDENT_BACKEND_ENABLED!=='true'||!accountEmailDeliveryConfigured(env)||
  !hex(env.AUTH_RATE_LIMIT_KEY,64)||!hex(env.ACCOUNT_EMAIL_KEY,64)||!hex(env.INVITATION_ENCRYPTION_KEY,64)||
  new Set([env.AUTH_RATE_LIMIT_KEY,env.ACCOUNT_EMAIL_KEY,env.INVITATION_ENCRYPTION_KEY].map(v=>v.toLowerCase())).size!==3||
  !trustedProxyAddresses(env.EMPLOYER_TRUSTED_PROXY_IPS).size||!canonicalHttpsOrigin(env.PUBLIC_ORIGIN))throw Error('Incomplete commercial deployment configuration');
 const commit=env.RAILWAY_GIT_COMMIT_SHA||env.HAZMAT_RELEASE_COMMIT_SHA;
 if(!hex(commit,40)||!hex(revision,16)||typeof env.COMMERCIAL_RELEASE_EVIDENCE_JSON!=='string'||env.COMMERCIAL_RELEASE_EVIDENCE_JSON.length>12000)throw Error('Missing commercial release evidence');
 let evidence;
 try{evidence=JSON.parse(env.COMMERCIAL_RELEASE_EVIDENCE_JSON);}catch{throw Error('Invalid commercial release evidence');}
 if(!exact(evidence,['schema','commit','curriculumRevision','approvedAt','approvedBy','evidence'])||
  evidence.schema!==1||evidence.commit!==commit||evidence.curriculumRevision!==revision||!reference(evidence.approvedBy)||
  !validApprovedAt(evidence.approvedAt,now)||!exact(evidence.evidence,requiredEvidence)||
  !requiredEvidence.every(k=>reference(evidence.evidence[k])))throw Error('Incomplete or stale commercial release evidence');
 return true;
}
