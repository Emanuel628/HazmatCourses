import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {invitations} from '../src/invitations.mjs';
test('invitations require configuration and permission and use fixed catalog links',async()=>{
 const env={INVITE_FROM:'team@example.com',RESEND_API_KEY:'test',PUBLIC_ORIGIN:'https://example.com',INVITE_CODE:'a'.repeat(32)}
 const catalog=[{id:'ground',name:'49 CFR'},{id:'air',name:'IATA'}]
 const sent=[]
 const handle=invitations(catalog,env,async(url,req)=>{
  sent.push(JSON.parse(req.body))
  return {ok:true}
 })
 const headers={'content-type':'application/json',origin:env.PUBLIC_ORIGIN,authorization:'Bearer '+env.INVITE_CODE}
 async function post(course,auth=headers.authorization,route=handle){
  let status
  await route({method:'POST',headers:{...headers,authorization:auth},async *[Symbol.asyncIterator](){
   yield JSON.stringify({course,email:'student@example.com',url:'https://other.example.com'})
  }},{writeHead(code){status=code},end(){}})
  return status
 }
 assert.equal(await post('ground','',invitations(catalog,{})),503)
 assert.equal(await post('ground',headers.authorization,invitations(catalog,{...env,EMPLOYER_BACKEND_ENABLED:'true'})),503)
 assert.equal(await post('ground',headers.authorization,invitations(catalog,{...env,STUDENT_BACKEND_ENABLED:'true'})),503)
 assert.equal(await post('ground',''),403)
 assert.equal(await post('unknown'),400)
 assert.equal(sent.length,0)
 assert.equal(await post('ground'),202)
 assert.equal(await post('air'),202)
 assert.ok(sent[0].text.includes('https://example.com/#ground'))
 assert.ok(sent[1].text.includes('planned'))
 assert.deepEqual(sent[0].to,['student@example.com'])
})
let child,base;
before(async()=>{
 const socket=createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
 const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 base='http://127.0.0.1:'+port;
 child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),PUBLIC_ORIGIN:'https://example.com'},stdio:['ignore','ignore','pipe']});
 let stderr='';child.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-4000);});
 for(let i=0;i<300;i++){
  if(child.exitCode!==null)break;
  try{if((await fetch(base+'/health',{signal:AbortSignal.timeout(1000)})).ok)return}catch{}
  await new Promise(r=>setTimeout(r,100));
 }
 throw Error('Server failed to start'+(stderr?': '+stderr:''));
});
after(()=>child?.kill());
test('approved brand masters are embedded in all page shells and the favicon',async()=>{
 const {fullLogo,compactLogo,brandFavicon}=await import('../src/branding.mjs');
 const master=name=>readFileSync('docs/branding/9-diamonds-'+name+'.svg','utf8');
 const decode=uri=>decodeURIComponent(uri.slice('data:image/svg+xml,'.length));
 assert.equal(decode(fullLogo),master('full'));
 assert.equal(decode(compactLogo),master('compact'));
 assert.equal(readFileSync('shared/mark.svg','utf8'),master('compact'));
 assert.equal(brandFavicon,compactLogo);
 const home=await (await fetch(base)).text();
 assert.ok(home.includes('class="brand-full" src="'+fullLogo+'"'));
 assert.ok(home.includes('class="brand-compact" src="'+compactLogo+'"'));
 assert.doesNotMatch(home.match(/<footer class="site-footer">[\s\S]*?<\/footer>/)[0],/<img\b/);
 for(const path of ['/','/courses','/app','/verify-email','/reset-password']){
  const response=await fetch(base+path),html=await response.text();
  assert.equal(response.status,200,path);
  assert.ok(html.includes('rel="icon" href="'+compactLogo+'"'),path);
 }
 const {studentAccountPage}=await import('../src/student/account-page.mjs');
 const {studentVerificationPage,studentPasswordResetPage}=await import('../src/auth/employer-verification-page.mjs');
 for(const html of [studentAccountPage,studentVerificationPage,studentPasswordResetPage]){
  assert.ok(html.includes('rel="icon" href="'+compactLogo+'"'));
  assert.ok(html.includes('src="'+compactLogo+'"'));
 }
});
test('application pages use the same logo-free footer and keep canonical destinations',async()=>{
 const footer=html=>html.match(/<footer class="site-footer">[\s\S]*?<\/footer>/)?.[0];
 const normalize=html=>footer(html)?.replace(/href="(?:\/app)?#student-login"/g,'href="/student-account"')
  .replace(/href="#([a-z-]+)"/g,(_all,id)=>'href="'+(id==='home'?'/':id==='course-guide'?'/courses':'/'+id)+'"');
 const home=await (await fetch(base)).text();
 const expected=normalize(home);
 assert.ok(expected);
 assert.doesNotMatch(expected,/<img\b|<svg\b/);
 for(const href of ['/','/student-account','/courses','/employers','/contact','/faq','/accessibility','/image-credits'])assert.ok(expected.includes('href="'+href+'"'),href);
 for(const path of ['/courses','/employers','/app','/courses/ground','/courses/forklift','/verify-email','/reset-password','/question-report','/missing-footer-test']){
  assert.equal(normalize(await (await fetch(base+path,{headers:{Accept:'text/html'}})).text()),expected,path);
 }
 const {studentAccountPage}=await import('../src/student/account-page.mjs');
 const {studentVerificationPage,studentPasswordResetPage}=await import('../src/auth/employer-verification-page.mjs');
 for(const html of [studentAccountPage,studentVerificationPage,studentPasswordResetPage])assert.equal(normalize(html),expected);
 assert.doesNotMatch(studentAccountPage,/<a[^>]*data-view="verify"/);
 assert.match(studentAccountPage,/<a id="headerCourses" href="\/courses" hidden>Courses<\/a>/);
});
test('account password visibility controls share one icon and accessible button contract',async()=>{
 const {buildAccountPages}=await import('../src/pages/account.mjs');
 const {studentAccountPage}=await import('../src/student/account-page.mjs');
 const html=buildAccountPages().map(page=>page[2]).join('')+studentAccountPage;
 const toggles=[...html.matchAll(/<button[^>]*class="password-toggle"[^>]*>(.*?)<\/button>/g)];
 assert.equal(toggles.length,8);
 assert.equal(new Set(toggles.map(match=>match[1])).size,1);
 for(const [button,icon] of toggles){
  assert.match(button,/type="button"/);
  assert.match(button,/aria-controls="[^"]+"/);
  assert.match(button,/aria-label="Show (?:confirm )?password"/);
  assert.match(button,/aria-pressed="false"/);
  assert.match(icon,/^<svg aria-hidden="true".*<\/svg>$/);
 }
});
test('hosted shell separates lessons and serves local instructional images',async()=>{
 const html=await (await fetch(base)).text();
 // Public program cards are articles. Lesson articles must load separately.
 const {headings}=JSON.parse(readFileSync('courses/ground/curriculum.json','utf8'));
 for(const heading of Object.values(headings)){
  assert.equal(html.includes('aria-labelledby="'+heading+'"'),false,'Embedded lesson: '+heading);
 }
 const revision=(await (await fetch(base+'/app')).text()).match(/const courseRevision="([a-f0-9]+)"/)[1];
 const page=await (await fetch(base+'/pages/'+revision+'/ground.html')).text();
 const images=new Set()
 for(const route of Object.keys(headings)){
  const fragment=await (await fetch(base+'/pages/'+revision+'/'+route+'.html')).text()
  for(const [,src] of fragment.matchAll(/<img[^>]*src="([^"]+)"/g)){
   assert.match(src,/^media\/[\w-]+\.(jpg|svg|png)$/)
   images.add(src)
  }
 }
 const register=readFileSync('docs/quality/assets.md','utf8')
 assert.ok(images.size>=17)
 for(const src of images)assert.ok(register.includes(src.slice(6)),src+' missing from licensing register')
 for(const src of images){
  const res=await fetch(base+'/'+src)
  assert.equal(res.status,200,src)
  assert.match(res.headers.get('content-type'),/^image\//)
 }
 assert.match(page,/<article\b/);
 assert.doesNotMatch(html,/data:image\/png;base64,/);
 assert.equal(await (await fetch(base+'/Course.html')).text(),readFileSync('Course.html','utf8'));
 assert.match(html,/<link rel="canonical" href="https:\/\/example\.com\/">/);
 assert.match(html,/href="\/courses"/);
 assert.doesNotMatch(html,/const curriculum=|const trainingCatalog=|id="student-dashboard"/);
 assert.ok(Buffer.byteLength(html)<150000);
});
test('compression and security headers',async()=>{
 const r=await fetch(base,{headers:{'Accept-Encoding':'gzip'}});
 assert.equal(r.headers.get('content-encoding'),'gzip');
 assert.equal(r.headers.get('x-frame-options'),'DENY');
 assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 assert.equal(r.headers.get('strict-transport-security'),'max-age=31536000');
 assert.equal((await fetch(base+'/app')).headers.get('referrer-policy'),'no-referrer');
 await r.text();
});
test('image caching and conditional request',async()=>{
 const url=base+'/media/forms.png';const r=await fetch(url);
 assert.equal(r.headers.get('content-type'),'image/png');
 assert.ok(r.headers.get('etag'));await r.arrayBuffer();
 assert.equal((await fetch(url,{headers:{'If-None-Match':r.headers.get('etag')}})).status,304);
});
test('HEAD and unsupported routes',async()=>{
 const r=await fetch(base,{method:'HEAD'});assert.equal(await r.text(),'');
 assert.equal((await fetch(base+'/package.json')).status,404);
 assert.equal((await fetch(base,{method:'POST'})).status,405);
});

test('all curriculum fragments are served independently',async()=>{
 const html=await (await fetch(base)).text();
 const revision=(await (await fetch(base+'/app')).text()).match(/const courseRevision="([a-f0-9]+)"/)[1];
 const curriculum=JSON.parse(readFileSync('courses/ground/curriculum.json','utf8'));
 for(const route of curriculum.groups.flatMap(g=>g.pages)){
  const url=base+'/pages/'+revision+'/'+route+'.html';
  const response=await fetch(url);assert.equal(response.status,200);
  const body=await response.text();assert.equal((body.match(/<article\b/g)||[]).length,1);
  assert.ok(body.includes('id="'+curriculum.headings[route]+'"'));
 }
 assert.equal((await fetch(base+'/pages/invalid/ground.html')).status,404);
 assert.equal((await fetch(base+'/pages/'+revision+'/unknown.html')).status,404);
});

test('course revision endpoint matches the current shell and is not cached',async()=>{
 const shell=await fetch(base);const html=await shell.text();
 const revision=(await (await fetch(base+'/app')).text()).match(/const courseRevision="([a-f0-9]+)"/)[1];
 const response=await fetch(base+'/course-revision');
 assert.equal(response.status,200);assert.equal(await response.text(),revision);
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal(shell.headers.get('cache-control'),'no-store');
});

test('quality registers cover each lesson and module assessment item',()=>{
 const {groups}=JSON.parse(readFileSync('courses/ground/curriculum.json','utf8'))
 const matrix=readFileSync('docs/quality/competencies.md','utf8')
 const trace=readFileSync('docs/quality/traceability.md','utf8').split('## Coverage limits')[0]
 for(const group of groups){
  if(group.completion){
   const row=trace.split('\n').find(line=>line.split('|')[2]?.trim().split(', ').includes(group.required[0]))
   assert.ok(row,group.title)
   const objective=row.split('|')[1].trim()
   assert.ok(matrix.includes('| '+objective+' |'),objective)
   for(const route of group.pages.filter(r=>r!==group.completion))assert.ok(row.includes(route),route)
  }else{
   const page=readFileSync('generated/pages/'+group.pages[0]+'.html','utf8')
   const count=(page.match(/<fieldset\b/g)||[]).length
   assert.ok(count>0)
   for(let i=1;i<=count;i++){
    const id='M'+String(group.module).padStart(2,'0')+'-Q'+String(i).padStart(2,'0')
    assert.ok(trace.includes(id),id+' missing from assessment map')
   }
  }
 }
})

import {questionReports} from '../src/question-reports.mjs';
test('question reports validate canonical IDs and send to fixed recipient',async()=>{
 const sent=[];const env={RESEND_API_KEY:'test',INVITE_FROM:'from@example.com',REPORT_TO:'review@example.com',PUBLIC_ORIGIN:'https://example.com'};
 const handler=questionReports([{id:'E001',q:'Canonical question?',ref:'173.120'}],env,async(url,req)=>{sent.push(JSON.parse(req.body));return {ok:true}});
 async function post(id,origin=env.PUBLIC_ORIGIN){let status;await handler({url:'/api/question-reports',method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},async *[Symbol.asyncIterator](){yield new URLSearchParams({id,concern:'This question needs clarification.'}).toString()}},{writeHead(code){status=code;return this},end(){}});return status}
 assert.equal(await post('unknown'),400);assert.equal(await post('E001','https://other.example.com'),403);assert.equal(await post('E001'),200);assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['review@example.com']);assert.match(sent[0].text,/Canonical question/);
});


test('public homepage and live student links use direct destinations without changing employer links',async()=>{
 const {homepageDocument,studentAccountLinks,isolatedPublicDocument,publicRoutes}=await import('../src/public-routes.mjs');
 const shell='<head></head><a href="#home">Home</a><a href="#app">Skip</a><a href="#student-login">Student</a><a href="#student-register">Register</a><a href="#employer-login">Employer</a>';
 const home=homepageDocument(shell,'https://example.com');
 assert.match(home,/href="\/">Home/);
 assert.match(home,/href="#app">Skip/);
 assert.match(home,/href="\/app#student-login"/);
 assert.match(home,/href="\/app#employer-login"/);
 const live=studentAccountLinks(home);
 assert.match(live,/href="\/student-account">Student/);
 assert.match(live,/href="\/student-account\?view=register">Register/);
 assert.match(live,/href="\/app#employer-login"/);
 assert.match(homepageDocument(shell,null,{application:true}),/href="#home">Home/);
 const isolated=isolatedPublicDocument(shell,publicRoutes.find(r=>r[1]==='contact'),null);
 assert.match(studentAccountLinks(isolated),/href="\/student-account">Student/);
 assert.equal(studentAccountLinks('<a href="/#student-login">Legacy</a>'),'<a href="/student-account">Legacy</a>');
});

test('employer landing example matches the live workspace without implying completed training',async()=>{
 const page=await(await fetch(base+'/employers')).text();
 const example=page.match(/<div class="business-preview business-real-preview">[\s\S]*?Illustrative data, not actual employee records\./)?.[0];
 assert.ok(example);
 for(const label of ['Employees','Enrollment requests','Active access grants','Access not issued','Certificates &amp; records','Access granted','Not course completions'])assert.ok(example.includes(label),label);
 assert.doesNotMatch(example,/Completed training|Renewal due January|Upcoming renewals|Purchase history/);
});
test('employer landing has one hero heading, free account CTAs and accurate feature claims',async()=>{
 const page=await(await fetch(base+'/employers')).text();
 const main=page.match(/<main[^>]*>[\s\S]*?<\/main>/)?.[0];
 assert.ok(main);
 assert.equal((main.match(/<h1(?:\s|>)/g)||[]).length,1);
 assert.match(main,/<h1>Manage employee training without monthly fees<\/h1>/);
 assert.doesNotMatch(main,/Training for teams|Employee contacts|employee contacts/);
 assert.match(main,/No monthly subscription fees/);
 assert.equal((main.match(/href="\/app#employer-register">Create a free employer account<\/a>/g)||[]).length,2);
 assert.match(main,/https:\/\/images\.pexels\.com\/photos\/36122947\/pexels-photo-36122947\.jpeg/);
 for(const label of ['Keep your existing training records','Stay ahead of renewals','Prepare for inspections','export filtered records as a CSV'])assert.ok(main.includes(label),label);
 assert.doesNotMatch(main,/upload certificates|audit packet|90 \/ 60 \/ 30|automated renewal reminders/i);
});
test('public routes expose their own visible content and metadata',async()=>{
 const {publicRoutes,isolatedPublicIds}=await import('../src/public-routes.mjs');
 for(const [path,id,title,description] of publicRoutes){
  const response=await fetch(base+path);assert.equal(response.status,200,path);
  const html=await response.text();assert.match(html,new RegExp('<div class="wrap(?: page)?" id="'+id+'">'),path);
  assert.ok(html.includes('<title>'+title+' | 9 Diamonds</title>'),path);
  assert.ok(html.includes('content="'+description+'"'),path);
  if(isolatedPublicIds.has(id)){
   assert.match(html,/<body[^>]*data-isolated-public/,path);
   assert.doesNotMatch(html,/<div[^>]*id="(?:home|ground|student-dashboard|student-checkout|team)"/,path);
   assert.doesNotMatch(html,/const curriculum=|const trainingCatalog=/,path);
   assert.ok(Buffer.byteLength(html)<(id==='cdl-exams'?250000:150000),path+' exceeds initial isolation budget');
   if(id==='cdl-exams'){assert.match(html,/window\.startGuestCdlExam\(\);/);assert.match(html,/medium:\/\* MEDIUM_BANK \*\/ \[\]/);assert.match(html,/difficult:\/\* DIFFICULT_BANK \*\/ \[\]/);}
  }else if(id==='ground'){
   assert.doesNotMatch(html,/<div[^>]*id="(?:home|student-dashboard|cdl-exams)"/);
   assert.doesNotMatch(html,/const banks=|const pool=/);
   assert.ok(Buffer.byteLength(html)<300000);
  }else assert.ok(html.includes('<div id="home" hidden>'),path);
 }
 const lesson=await (await fetch(base+'/courses/ground')).text();
 assert.match(lesson,/<article data-prerendered="ground"[^>]*>[\s\S]*?What Are Hazardous Materials\?/);
 assert.equal((await fetch(base+'/courses/unknown')).status,404);
 assert.equal((await fetch(base+'/robots.txt')).status,200);
});

test('commercial help pages are discoverable, use the existing credits and keep legal drafts private',async()=>{
 const home=await(await fetch(base)).text(),faq=await(await fetch(base+'/faq')).text(),contact=await(await fetch(base+'/contact')).text();
 const questions=html=>[...html.matchAll(/<summary>([^<]+)<\/summary>/g)].map(m=>m[1]);
 const homeFaq=home.match(/<section class="wrap public-faq">[\s\S]*?<\/section>/)[0];
 const standaloneFaq=faq.match(/<div class="wrap page" id="faq">[\s\S]*?<\/main>/)[0];
 assert.deepEqual(questions(standaloneFaq),questions(homeFaq));
 assert.equal(questions(standaloneFaq).length,11);
 assert.match(home,/href="\/faq"/);
 assert.match(contact,/href="\/faq"/);
 assert.match(contact,/href="\/courses"/);
 assert.match(await(await fetch(base+'/image-credits')).text(),/Forklift instructional photography/);
 for(const path of ['/faq','/image-credits','/contact']){
  const html=await(await fetch(base+path)).text();
  assert.ok(html.includes('<link rel="canonical" href="https://example.com'+path+'">'),path);
 }
 const sitemap=await(await fetch(base+'/sitemap.xml')).text();
 for(const path of ['/faq','/image-credits','/contact'])assert.ok(sitemap.includes('<loc>https://example.com'+path+'</loc>'),path);
 for(const path of ['/app','/student-account','/verify-email','/reset-password','/api/student','/terms','/privacy','/refund-policy'])assert.ok(!sitemap.includes('https://example.com'+path+'</loc>'),path);
 for(const path of ['/terms','/privacy','/refund-policy','/docs/standards/privacy-notice-draft.md','/docs/standards/terms-of-service-draft.md','/docs/standards/refund-policy-draft.md'])assert.equal((await fetch(base+path)).status,404,path);
 const robots=await(await fetch(base+'/robots.txt')).text();
 assert.match(robots,/Disallow: \/api\//);
 assert.ok(robots.includes('Sitemap: https://example.com/sitemap.xml'));
 for(const path of ['/app','/Course.html','/verify-email','/reset-password','/health','/course-revision','/api/student']){
  const response=await fetch(base+path);assert.equal(response.headers.get('x-robots-tag'),'noindex',path);
 }
 assert.equal((await fetch(base+'/faq')).headers.get('x-robots-tag'),null);
});
test('branded browser 404 preserves status, HEAD semantics and machine-oriented errors',async()=>{
 const path='/missing-page-%3Cscript%3E';
 const response=await fetch(base+path,{headers:{Accept:'text/html'}});
 assert.equal(response.status,404);
 assert.match(response.headers.get('content-type'),/^text\/html/);
 assert.equal(response.headers.get('x-robots-tag'),'noindex');
 assert.equal(response.headers.get('cache-control'),'no-store');
 const html=await response.text();
 assert.match(html,/<h1>Page not found<\/h1>/);
 assert.match(html,/href="\/courses"/);assert.match(html,/href="\/contact"/);
 assert.ok(!html.includes(path));
 assert.doesNotMatch(html,/<script[ >]/i);
 const head=await fetch(base+path,{method:'HEAD',headers:{Accept:'text/html'}});
 assert.equal(head.status,404);
 assert.equal(head.headers.get('content-length'),String(Buffer.byteLength(html)));
 assert.equal(await head.text(),'');
 for(const missing of ['/api/unknown','/media/missing.jpg','/pages/not-found.html']){
  const result=await fetch(base+missing,{headers:{Accept:'text/html'}});
  assert.equal(result.status,404,missing);
  assert.match(result.headers.get('content-type'),/^text\/plain/,missing);
 }
 const generic=await fetch(base+'/missing-page');
 assert.equal(generic.status,404);assert.equal(await generic.text(),'Not found');
});
test('standalone CSS excludes unrelated component bundles and retains required styles',async()=>{
 const normalize=value=>value.replace(/\r\n/g,'\n');
 const css=html=>{const match=html.match(/<style>([\s\S]*?)<\/style>/);assert.ok(match,'Missing stylesheet');return normalize(match[1])};
 const bundles=[
  ['shared/ground-interior.css',['ground']],
  ['shared/student-course-list.css',[]],
  ['shared/account-layout.css',[]],
  ['shared/account-heading.css',[]],
  ['shared/student-overview.css',[]],
  ['shared/employer-layout.css',['employers']],
  ['shared/employer-workspace.css',[]],
  ['shared/cdl-layout.css',['home','cdl-exams','cdl-prep','cdl-practice']]
 ];
 const full=css(readFileSync('Course.html','utf8'));
 const {publicRoutes}=await import('../src/public-routes.mjs');
 for(const [file] of bundles)assert.ok(full.includes(normalize(readFileSync(file,'utf8'))),file+' missing from full shell');
 for(const [path,id] of [['/','home'],...publicRoutes]){
  const response=await fetch(base+path);assert.equal(response.status,200,path);
  const html=await response.text(),styles=css(html);
  for(const [file,ids] of bundles)assert.equal(styles.includes(normalize(readFileSync(file,'utf8'))),ids.includes(id),path+' '+file);
  assert.doesNotMatch(html,/const employerRecordWorkspace=|const employerTrainingReview=|id="liveRecordsFilters"|id="liveRecordReview"/,path+' must not include employer record retrieval');
  assert.ok(styles.length<full.length,path+' CSS not reduced');
  console.log('Delivery '+path+': '+Buffer.byteLength(html)+' HTML bytes; '+Buffer.byteLength(styles)+' CSS bytes');
 }
});

test('employer verification page requires a single explicit confirmation and is not cached',async()=>{
 const response=await fetch(base+'/verify-email');
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'no-store');
 const page=await response.text();
 assert.doesNotMatch(page,/type="password"/);
 assert.doesNotMatch(page,/id="activation-confirm"/);
 assert.match(page,/Verify email and continue/);
 assert.match(page,/employer-live/);
 assert.match(page,/history\.replaceState/);
 assert.match(page,/\/api\/employer\/verify-email/);
});

test('employer password reset page is no-store and requires explicit confirmation',async()=>{
 const response=await fetch(base+'/reset-password');
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 const page=await response.text();assert.match(page,/id="activation-confirm"/);assert.match(page,/history\.replaceState/);assert.match(page,/\/api\/employer\/reset-password/);
});

test('employer dashboard ships shared refinement controls and retains deletion safeguards',async()=>{
 const html=await (await fetch(base+'/app')).text();
 for(const id of ['liveAccountMenu','liveEmployerPagination','liveRemoveDepartment','liveOverviewAttention','liveDeleteConfirm'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/Search employees<span class="live-employee-search"><svg aria-hidden="true"/);
 assert.match(html,/<input name="search" type="search" maxlength="160"/);
 assert.match(html,/Methodology &amp; compliance notes/);
 assert.match(html,/Delete all employees<\/summary>/);
 assert.match(html,/Type DELETE to confirm/);
 assert.match(html,/Training, enrollment, certificate and purchase records remain/);
 assert.match(html,/live-row-menu:popover-open/);
 assert.match(html,/contacts\/delete-all/);
 assert.match(html,/confirmation:'DELETE',expectedCount:count/);
 assert.match(html,/contacts\/department',\{previous,next:''\}/);
 assert.doesNotMatch(html,/New name \(blank removes department\)/);
});
