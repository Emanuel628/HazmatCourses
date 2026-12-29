import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';
import {notFoundDocument} from './src/public-error.mjs';
import { questionReports } from './src/question-reports.mjs';
import { publicRoutes, publicDocument, publicOrigin, homepageDocument, isolatedPublicIds, isolatedPublicDocument, studentAccountLinks } from './src/public-routes.mjs';
import { forkliftPages } from './src/forklift-pages.mjs';
import {forkliftRevision} from './src/student/forklift-release.mjs';
import { invitations } from './src/invitations.mjs';
import { employerVerificationPage, employerPasswordResetPage, studentVerificationPage, studentPasswordResetPage } from './src/auth/employer-verification-page.mjs';
import { accountEmailDeliveryConfigured } from './src/auth/account-email-config.mjs';

import {studentAccountPage} from './src/student/account-page.mjs';
import {studentApi,studentAccess,readStudentCookie} from './src/student/api.mjs';
import {studentLearning,validAssignment} from './src/student/learning.mjs';
import {stripeConfig,stripeClient} from './src/employer/stripe-client.mjs';
import {paymentService} from './src/employer/payment-service.mjs';
import {commercialReleaseGate} from './src/security/release-gate.mjs';
import {verifyReleaseDatabase} from './db/release-preflight.mjs';
const paymentConfig=stripeConfig();
const forkliftRev=forkliftRevision();
const forkliftCommercial=process.env.FORKLIFT_PAID_ACCESS_ENABLED==='true';
const studentEnabled=process.env.STUDENT_BACKEND_ENABLED==='true';
if(forkliftCommercial&&!studentEnabled)throw Error('Forklift paid access requires the student backend');
if(studentEnabled&&process.env.EMPLOYER_BACKEND_ENABLED!=='true')throw Error('Student backend requires configured employer database infrastructure');
if(paymentConfig&&(!studentEnabled||!accountEmailDeliveryConfigured()))throw Error('Payments require student access and transactional email delivery');
const liveStudentLinks=html=>studentEnabled?studentAccountLinks(html).replace(/const curriculum=(.+);/g,(line,json)=>{const curriculum=JSON.parse(json);delete curriculum.finalExam;return 'const curriculum='+JSON.stringify(curriculum)+';';}).replace('<head>','<head><script>window.__HAZMAT_STUDENT_LIVE__=true;'+(paymentConfig?'window.__HAZMAT_PAYMENTS_LIVE__=true;':'')+'</script>'):html;
const load = (file, type, compress = false) => {
  const body = readFileSync(new URL(file, import.meta.url));
  const variants = { identity: body };
  if (compress) {
    variants.gzip = gzipSync(body);
    variants.br = brotliCompressSync(body, {params:{[constants.BROTLI_PARAM_QUALITY]:4}});
  }
  return {type, variants};
};
const course = load('./Course.html', 'text/html; charset=utf-8', true);
const origin=publicOrigin(process.env.PUBLIC_ORIGIN);
const publicPages=new Map();
const shell=liveStudentLinks(course.variants.identity.toString());
function documentResource(text,type='text/html; charset=utf-8'){
 const body=Buffer.from(liveStudentLinks(text));
 return {type,variants:{identity:body,gzip:gzipSync(body),br:brotliCompressSync(body,{params:{[constants.BROTLI_PARAM_QUALITY]:4}})}};
}
publicPages.set('/',documentResource(homepageDocument(readFileSync(new URL('./generated/public/home.html',import.meta.url),'utf8'),origin)));
publicPages.set('/app',documentResource(homepageDocument(shell,null,{application:true})));
publicPages.set('/verify-email',documentResource(employerVerificationPage));
publicPages.set('/reset-password',documentResource(employerPasswordResetPage));
if(studentEnabled){publicPages.set('/student-account',documentResource(studentAccountPage));publicPages.set('/claim',documentResource(studentAccountPage));publicPages.set('/student/verify-email',documentResource(studentVerificationPage));publicPages.set('/student/reset-password',documentResource(studentPasswordResetPage));}
// The first lesson ships inside its public page so it is readable without script.
const prerendered={ground:readFileSync(new URL('./generated/pages/ground.html',import.meta.url),'utf8')
 .replace(/^<article\b[^>]*>/,tag=>tag.replace(/ hidden(?=[ >])/,'').replace('<article','<article data-prerendered="ground"'))};
for(const entry of publicRoutes){
 const id=entry[1];
 const html=isolatedPublicIds.has(id)
  ?isolatedPublicDocument(readFileSync(new URL('./generated/public/'+id+'.html',import.meta.url),'utf8'),entry,origin)
  :publicDocument(id==='ground'?readFileSync(new URL('./generated/public/ground.html',import.meta.url),'utf8'):shell,entry,origin,prerendered[id]);
 publicPages.set(entry[0],documentResource(id==='ground'?html.replace('<body data-public-route="ground">','<body data-public-route="ground" data-page="lesson">'):html));
}
let paidForkliftFinal;
for(const [path,html] of forkliftPages(publicPages.get('/courses/forklift').variants.identity.toString())){
 publicPages.set(path,documentResource(html));
 if(path==='/courses/forklift/learn/7.2-01')paidForkliftFinal=documentResource(html.replace(/<form[^>]*data-final-assessment="true"[^>]*>[\s\S]*?<\/form>/,'<div class="copy"><p>Your randomized final assessment is scored and saved through your student account.</p><a href="/student-account">Open My learning to start or resume the final assessment</a></div>'));
}
if(origin){
 const urls=['/',...publicRoutes.map(entry=>entry[0])];
 publicPages.set('/sitemap.xml',documentResource('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(path=>'<url><loc>'+origin+path+'</loc></url>').join('')+'</urlset>','application/xml; charset=utf-8'));
}
publicPages.set('/robots.txt',documentResource('User-agent: *\nDisallow: /api/\nAllow: /\n'+(origin?'Sitemap: '+origin+'/sitemap.xml\n':''),'text/plain; charset=utf-8'));
const invite=invitations(JSON.parse(course.variants.identity.toString().match(/const trainingCatalog=(.+);/)[1]));
const assets = new Map();
const mediaTypes = {png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2'};
for (const entry of readdirSync(new URL('./media/',import.meta.url),{withFileTypes:true})) {
  const name=entry.name;
  const type=mediaTypes[name.split('.').pop().toLowerCase()];
  if(entry.isFile() && type && /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(name)) assets.set('/media/'+name,load('./media/'+name,type));
}
const curriculum=JSON.parse(readFileSync(new URL('./courses/ground/curriculum.json',import.meta.url),'utf8'));
const revision=course.variants.identity.toString().match(/const courseRevision="([a-f0-9]+)"/)[1];
const commercialRelease=commercialReleaseGate(process.env,revision,paymentConfig);
for(const route of curriculum.groups.flatMap(g=>g.pages))assets.set('/pages/'+revision+'/'+route+'.html',load('./generated/pages/'+route+'.html','text/html; charset=utf-8',true));
const report=questionReports(JSON.parse(readFileSync(new URL('./courses/cdl/easy.json',import.meta.url),'utf8')));
const port = Number(process.env.PORT || 3000);

function encoding(header, variants) {
  const weights = new Map();
  for (const part of (header || '').split(',')) {
    const [name,...params] = part.trim().toLowerCase().split(';');
    const q = params.map(p=>p.trim()).find(p=>p.startsWith('q='));
    const weight = q ? Number(q.slice(2)) : 1;
    weights.set(name, Number.isFinite(weight) && weight>=0 && weight<=1 ? weight : 0);
  }
  const weight = name => weights.get(name) ?? (name==='identity' ? (weights.get('*')===0?0:1) : weights.get('*') ?? 0);
  return ['br','gzip','identity'].filter(name=>variants[name] && weight(name)>0).sort((a,b)=>weight(b)-weight(a))[0];
}
for (const resource of [course,...assets.values(),...publicPages.values(),...(paidForkliftFinal?[paidForkliftFinal]:[])]) {
  resource.tags = Object.fromEntries(Object.entries(resource.variants).map(([name,body])=>[name,'"'+createHash('sha256').update(body).digest('hex')+'"']));
}
let employerPool, paymentPool, payments, employerHandler, studentHandler, learnerAccess, learnerLearning, emailTimer, invitationTimer, noticeTimer, authCleanupTimer;
if(process.env.EMPLOYER_BACKEND_ENABLED==='true'){
  if(!origin?.startsWith('https://'))throw Error('Employer backend requires HTTPS PUBLIC_ORIGIN');
  if(!process.env.EMPLOYER_DATABASE_URL)throw Error('Restricted EMPLOYER_DATABASE_URL required');
  const {Pool}=await import('pg');
  const {createRuntimePool}=await import('./db/runtime-pool.mjs');
  const {employerApi}=await import('./src/employer/api.mjs');
  employerPool=await createRuntimePool(Pool,{...process.env,DATABASE_URL:process.env.EMPLOYER_DATABASE_URL});
  try{
    if(commercialRelease)await verifyReleaseDatabase(employerPool,'hazmat_runtime',revision);
    if(studentEnabled){learnerLearning=studentLearning(employerPool,{revision,routes:curriculum.groups.flatMap(g=>g.pages)});studentHandler=await studentApi(employerPool,origin,process.env,learnerLearning,{forkliftRevision:forkliftRev});learnerAccess=studentAccess(employerPool);}
    let cleanupBusy=false;
    const cleanup=async()=>{if(cleanupBusy)return;cleanupBusy=true;
      try{await employerPool.query('SELECT public.purge_auth_attempt_windows()');await employerPool.query('SELECT public.purge_expired_operational_data()');}
      catch{console.error('Operational expiry cleanup failed');}finally{cleanupBusy=false;}
    };
    authCleanupTimer=setInterval(cleanup,300000);authCleanupTimer.unref();
    const key=process.env.ACCOUNT_EMAIL_KEY, apiKey=process.env.RESEND_API_KEY, from=process.env.ACCOUNT_EMAIL_FROM;
    if(accountEmailDeliveryConfigured()){
      const {accountEmailWorker}=await import('./src/auth/account-email-worker.mjs');
      const sendEmail=async(message,{idempotencyKey,signal})=>{
        const response=await fetch('https://api.resend.com/emails',{method:'POST',signal,headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},body:JSON.stringify({from,to:[message.to],subject:message.subject,text:message.text})});
        if(!response.ok)throw Error('Email delivery failed');
      };
      if(paymentConfig){
        paymentPool=await createRuntimePool(Pool,{...process.env,DATABASE_URL:process.env.PAYMENTS_DATABASE_URL},'hazmat_payments');
        if(commercialRelease)await verifyReleaseDatabase(paymentPool,'hazmat_payments',revision);
        payments=paymentService({pool:paymentPool,stripe:stripeClient(paymentConfig),config:paymentConfig,origin,revision,forkliftRevision:forkliftRev,sendEmail});
        invitationTimer=setInterval(()=>payments.deliverOnce().catch(()=>console.error('Training invitation worker failed')),5000);invitationTimer.unref();
      }
      const worker=accountEmailWorker({pool:employerPool,key:Buffer.from(key,'hex'),origin,send:sendEmail});
      emailTimer=setInterval(()=>worker.runOnce().catch(()=>console.error('Account email worker failed')),5000);emailTimer.unref();
      // Both deployment availability and explicit tenant authorization are required.
      const {renewalDeliveryConfigured}=await import('./src/employer/notice-preferences.mjs');
      if(renewalDeliveryConfigured()){
        const {renewalNoticeWorker}=await import('./src/employer/notification-worker.mjs');
        const notices=renewalNoticeWorker({pool:employerPool,key:Buffer.from(key,'hex'),send:sendEmail});
        const run=()=>notices.runOnce().then(result=>{if(result.errors)console.error('Renewal notice worker failed for some employers');}).catch(()=>console.error('Renewal notice worker failed'));
        noticeTimer=setInterval(run,60000);noticeTimer.unref();
      }
    }
    employerHandler=await employerApi(employerPool,origin,payments);
  }
  catch(error){clearInterval(authCleanupTimer);clearInterval(emailTimer);clearInterval(noticeTimer);clearInterval(invitationTimer);await Promise.allSettled([employerPool.end(),paymentPool?.end()]);throw error;}
}
const server=createServer({requestTimeout:30000,headersTimeout:10000,connectionsCheckingInterval:5000,maxHeaderSize:16384},async(req,res)=>{
  const path=req.url.split('?')[0];
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  const sensitive=path==='/app'||path==='/Course.html'||path.startsWith('/pages/')||path.startsWith('/courses/forklift/learn')||path.startsWith('/api/')||path==='/claim'||path==='/student-account'||path.includes('verify-email')||path.includes('reset-password');
  if(sensitive||['/question-report','/health','/course-revision'].includes(path)||path==='/api')res.setHeader('X-Robots-Tag','noindex');
  res.setHeader('Referrer-Policy',sensitive?'no-referrer':'strict-origin-when-cross-origin');
  if(origin?.startsWith('https://'))res.setHeader('Strict-Transport-Security','max-age=31536000');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  if(path==='/api/payments/stripe-webhook'){
    if(!payments)return res.writeHead(503,{'Cache-Control':'no-store'}).end();
    return payments.webhook(req,res);
  }
  if(path==='/api/student'||path.startsWith('/api/student/')){
    if(!studentHandler)return res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({error:'SERVICE_UNAVAILABLE'}));
    return studentHandler(req,res);
  }
  if(path==='/api/employer'||path.startsWith('/api/employer/')){
    if(!employerHandler)return res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({error:'SERVICE_UNAVAILABLE'}));
    return employerHandler(req,res);
  }
  if(path==='/question-report'||path==='/api/question-reports')return report(req,res);
  if(path==='/api/invitations')return invite(req,res);
  if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405,{Allow:'GET, HEAD'}).end();
  if(path==='/health') return res.writeHead(200,{'Content-Type':'text/plain'}).end(req.method==='HEAD'?undefined:'ok');
  if(path==='/course-revision')return res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:revision);
  // Only the first public lesson remains available without a paid entitlement.
  // Never serve a protected fragment from a shared cache or before authorization.
  const lesson=studentEnabled&&path.startsWith('/pages/')&&assets.has(path);
  let assignment=null;
  if(lesson){
    const params=new URL(req.url,origin).searchParams;
    if(params.has('assignment')){
      if(params.getAll('assignment').length!==1||!validAssignment(params.get('assignment')))return res.writeHead(400,{'Cache-Control':'no-store'}).end();
      assignment=params.get('assignment');
    }
  }
  const protectedLesson=studentEnabled&&path.startsWith('/pages/')&&(assignment!==null||path!=='/pages/'+revision+'/ground.html');
  if(protectedLesson){
    res.setHeader('Cache-Control','private, no-store');
    try{
      const token=readStudentCookie(req.headers.cookie);
      if(assignment){
        const route=path.slice(('/pages/'+revision+'/').length,-'.html'.length);
        if(!await learnerLearning.visit(token,assignment,route,{record:req.method==='GET'}))return res.writeHead(token?403:401).end();
      }else{
        const courses=await learnerAccess.courses(token,{touch:req.method==='GET'});
        if(!courses?.includes('ground'))return res.writeHead(courses===null?401:403).end();
      }
    }catch{return res.writeHead(503).end();}
  }
  // Public preview remains available before commercial release; never allow
  // a forged assignment to enter the paid learning flow. When checkout is
  // enabled, the complete course is available only through the paid assignment.
  const forkliftLesson=path==='/courses/forklift/learn'||path.startsWith('/courses/forklift/learn/');
  if(forkliftLesson){
    const params=new URL(req.url,origin||'http://localhost').searchParams;
    const id=params.get('assignment');
    if(params.has('assignment')&&(params.getAll('assignment').length!==1||!validAssignment(id)))return res.writeHead(400,{'Cache-Control':'no-store'}).end();
    if(id||(forkliftCommercial&&path!=='/courses/forklift/learn'&&path!=='/courses/forklift/learn/1.1-01')){
      res.setHeader('Cache-Control','private, no-store');
      const token=readStudentCookie(req.headers.cookie);
      if(!id||!token)return res.writeHead(401).end('Sign in to My learning and open your forklift assignment.');
      try{if(!learnerAccess||!await learnerAccess.forklift(token,id,forkliftRev))return res.writeHead(403).end('Forklift training access is unavailable for this assignment.');}
      catch{return res.writeHead(503).end();}
    }
  }
  const assignedFinal=path==='/courses/forklift/learn/7.2-01'&&(forkliftCommercial||new URL(req.url,origin||'http://localhost').searchParams.has('assignment'));
  const resource=assignedFinal?paidForkliftFinal:path==='/Course.html'?(studentEnabled?publicPages.get('/app'):course):publicPages.get(path)||assets.get(path);
  if(!resource){
    res.setHeader('X-Robots-Tag','noindex');
    res.setHeader('Cache-Control','no-store');
    // Keep missing API and asset responses machine-readable; HTML is for browser navigation.
    const browserPage=!path.startsWith('/api/')&&path!=='/api'&&!path.startsWith('/pages/')&&!path.startsWith('/media/')&&
      !/\.[a-z0-9]+$/i.test(path)&&/\btext\/html\b/i.test(req.headers.accept||'');
    if(browserPage)return res.writeHead(404,{'Content-Type':'text/html; charset=utf-8','Content-Length':notFoundDocument.length,'Vary':'Accept'}).end(req.method==='HEAD'?undefined:notFoundDocument);
    return res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8','Vary':'Accept'}).end(req.method==='HEAD'?undefined:'Not found');
  }
  const selected=encoding(req.headers['accept-encoding'],resource.variants);
  res.setHeader('Vary','Accept-Encoding');
  if(!selected)return res.writeHead(406).end();
  const body=resource.variants[selected],etag=resource.tags[selected];
  res.setHeader('ETag',etag);
  res.setHeader('Cache-Control',(protectedLesson||forkliftLesson)?'private, no-store':(resource===course||publicPages.has(path)||path==='/Course.html')?'no-store':'public, max-age=3600');
  if(req.headers['if-none-match']?.split(',').some(tag=>tag.trim()==='*'||tag.trim().replace(/^W\//,'')===etag))return res.writeHead(304).end();
  res.setHeader('Content-Type',resource.type);
  res.setHeader('Content-Length',body.length);
  if(selected!=='identity')res.setHeader('Content-Encoding',selected);
  res.writeHead(200).end(req.method==='HEAD'?undefined:body);
});
server.listen(port,'0.0.0.0',()=>console.log('Course listening on port '+port));
if(employerPool){
  let stopping=false;
  const stop=()=>{
    if(stopping)return;
    stopping=true;
    clearInterval(emailTimer);clearInterval(invitationTimer);
    clearInterval(noticeTimer);
    clearInterval(authCleanupTimer);
    const timeout=setTimeout(()=>process.exit(1),30000);
    timeout.unref();
    server.close(async()=>{try{await Promise.all([employerPool.end(),paymentPool?.end()]);clearTimeout(timeout);}catch{process.exitCode=1;}});
  };
  process.once('SIGTERM',stop);
  process.once('SIGINT',stop);
}

