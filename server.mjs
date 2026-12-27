import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';
import { questionReports } from './src/question-reports.mjs';
import { publicRoutes, publicDocument, publicOrigin, homepageDocument, isolatedPublicIds, isolatedPublicDocument } from './src/public-routes.mjs';
import { forkliftPages } from './src/forklift-pages.mjs';
import { invitations } from './src/invitations.mjs';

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
const shell=course.variants.identity.toString();
function documentResource(text,type='text/html; charset=utf-8'){
 const body=Buffer.from(text);
 return {type,variants:{identity:body,gzip:gzipSync(body),br:brotliCompressSync(body,{params:{[constants.BROTLI_PARAM_QUALITY]:4}})}};
}
publicPages.set('/',documentResource(homepageDocument(readFileSync(new URL('./generated/public/home.html',import.meta.url),'utf8'),origin)));
publicPages.set('/app',documentResource(homepageDocument(shell,null)));
publicPages.set('/verify-email',documentResource(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Verify email | Hazmat Courses</title><main style="max-width:32rem;margin:4rem auto;padding:1rem;font:1rem system-ui;color:#172b45"><h1>Verify your email</h1><p id="status" role="status">Confirm your email address to activate your account.</p><button id="verify" type="button">Verify email</button><p><a href="/#employer-login">Employer sign in</a></p></main><script>const token=new URLSearchParams(location.hash.slice(1)).get('token');history.replaceState(null,'',location.pathname);const button=document.getElementById('verify'),status=document.getElementById('status');button.onclick=async()=>{button.disabled=true;try{const r=await fetch('/api/employer/verify-email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});if(!r.ok||!(await r.json()).verified)throw Error();status.textContent='Email verified. You can now sign in.';location.replace('/#employer-login');}catch{status.textContent='Verification failed. Request a new verification email by registering again.';button.disabled=false;}};</script></html>`));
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
for(const [path,html] of forkliftPages(publicPages.get('/courses/forklift').variants.identity.toString()))publicPages.set(path,documentResource(html));
if(origin){
 const urls=['/',...publicRoutes.map(entry=>entry[0])];
 publicPages.set('/sitemap.xml',documentResource('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(path=>'<url><loc>'+origin+path+'</loc></url>').join('')+'</urlset>','application/xml; charset=utf-8'));
}
publicPages.set('/robots.txt',documentResource('User-agent: *\nAllow: /\n'+(origin?'Sitemap: '+origin+'/sitemap.xml\n':''),'text/plain; charset=utf-8'));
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
for (const resource of [course,...assets.values(),...publicPages.values()]) {
  resource.tags = Object.fromEntries(Object.entries(resource.variants).map(([name,body])=>[name,'"'+createHash('sha256').update(body).digest('hex')+'"']));
}
let employerPool, employerHandler, emailTimer, noticeTimer;
if(process.env.EMPLOYER_BACKEND_ENABLED==='true'){
  if(!origin?.startsWith('https://'))throw Error('Employer backend requires HTTPS PUBLIC_ORIGIN');
  if(!process.env.EMPLOYER_DATABASE_URL)throw Error('Restricted EMPLOYER_DATABASE_URL required');
  const {Pool}=await import('pg');
  const {createRuntimePool}=await import('./db/runtime-pool.mjs');
  const {employerApi}=await import('./src/employer/api.mjs');
  employerPool=await createRuntimePool(Pool,{...process.env,DATABASE_URL:process.env.EMPLOYER_DATABASE_URL});
  try{employerHandler=await employerApi(employerPool,origin);
    const key=process.env.ACCOUNT_EMAIL_KEY, apiKey=process.env.RESEND_API_KEY, from=process.env.ACCOUNT_EMAIL_FROM;
    if(/^[a-f0-9]{64}$/i.test(key||'')&&apiKey&&from){
      const {accountEmailWorker}=await import('./src/auth/account-email-worker.mjs');
      const sendEmail=async(message,{idempotencyKey,signal})=>{
        const response=await fetch('https://api.resend.com/emails',{method:'POST',signal,headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},body:JSON.stringify({from,to:[message.to],subject:message.subject,text:message.text})});
        if(!response.ok)throw Error('Email delivery failed');
      };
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
  }
  catch(error){await employerPool.end();throw error;}
}
const server=createServer((req,res)=>{
  const path=req.url.split('?')[0];
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  if(path==='/api/employer'||path.startsWith('/api/employer/')){
    if(!employerHandler)return res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({error:'SERVICE_UNAVAILABLE'}));
    return employerHandler(req,res);
  }
  if(path==='/question-report'||path==='/api/question-reports')return report(req,res);
  if(path==='/api/invitations')return invite(req,res);
  if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405,{Allow:'GET, HEAD'}).end();
  if(path==='/health') return res.writeHead(200,{'Content-Type':'text/plain'}).end(req.method==='HEAD'?undefined:'ok');
  if(path==='/course-revision')return res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:revision);
  const resource=path==='/Course.html'?course:publicPages.get(path)||assets.get(path);
  if(!resource)return res.writeHead(404,{'Content-Type':'text/plain'}).end(req.method==='HEAD'?undefined:'Not found');
  const selected=encoding(req.headers['accept-encoding'],resource.variants);
  res.setHeader('Vary','Accept-Encoding');
  if(!selected)return res.writeHead(406).end();
  const body=resource.variants[selected],etag=resource.tags[selected];
  res.setHeader('ETag',etag);
  res.setHeader('Cache-Control',(resource===course||publicPages.has(path))?'no-store':'public, max-age=3600');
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
    clearInterval(emailTimer);
    clearInterval(noticeTimer);
    const timeout=setTimeout(()=>process.exit(1),30000);
    timeout.unref();
    server.close(async()=>{try{await employerPool.end();clearTimeout(timeout);}catch{process.exitCode=1;}});
  };
  process.once('SIGTERM',stop);
  process.once('SIGINT',stop);
}

