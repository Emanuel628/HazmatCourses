// UI-only demo state; never an authentication or authorization boundary.
if(location.pathname==='/app')history.replaceState(history.state,'','/'+location.search+location.hash);
const demoPortalSessions=new Set();
// Local-only practice workspace; never grants a server session or API access.
const employerPracticePreview=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&window.__HAZMAT_EMPLOYER_PRACTICE__===true;
// Student practice is local/offline only; never present it as a real sign-in on a hosted site.
const studentPracticePreview=!window.__HAZMAT_STUDENT_LIVE__&&(location.protocol==='file:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname));
let routeSequence=0,activeRoute=null;
const publicPathRoutes={'/courses/ground':'ground','/cdl-exams':'cdl-exams','/courses':'course-guide','/courses/air':'air','/courses/sea':'sea','/courses/cdl-prep':'cdl-prep','/courses/cdl-practice':'cdl-practice','/courses/forklift':'forklift','/employers':'employers','/accessibility':'accessibility','/faq':'faq','/image-credits':'image-credits','/contact':'contact','/':'home'};
const publicRouteForLink=a=>publicPathRoutes[a.pathname]&&!a.hash&&a.origin===location.origin?publicPathRoutes[a.pathname]:a.hash.slice(1);
async function showRoute(event){
 const initialLoad=routeSequence===0;
 const sequence=++routeSequence;
 clearTimeout(saveTimer);
 activeRoute=null;
 const hash=location.hash.slice(1)||publicPathRoutes[location.pathname]||document.body.dataset.publicRoute||'';
 if(publicPathRoutes[location.pathname]&&location.pathname!=='/'&&location.hash){history.replaceState(history.state,'','/'+location.search+location.hash);delete document.body.dataset.publicRoute;}
 if(window.__HAZMAT_STUDENT_LIVE__&&(/^student-/.test(hash)||hash==='module-record')){
  const view=hash==='student-register'?'register':hash==='student-forgot-password'?'reset':'login';
  location.replace('/student-account?view='+view);return;
 }
 if(hash==='team'&&!employerPracticePreview){location.replace('#employer-live');return;}
 if(hash==='student-signout'){demoPortalSessions.delete('student');location.replace('#home');return}
 const employerRoutes={'employer-live':'overview','employer-live-people':'people','employer-live-training':'training','employer-live-external':'external','employer-live-notices':'notices','employer-live-certs':'certs','employer-live-assign':'assign','employer-live-settings':'settings','employer-live-purchases':'purchases'};
 const employerView=Object.hasOwn(employerRoutes,hash)?employerRoutes[hash]:undefined;
 const studentWorkspace=/^student-(dashboard|courses|progress|records|browse|onboarding|checkout|cdl-exams)$/.test(hash)||hash==='module-record';
 if(studentWorkspace&&!studentPracticePreview){location.replace('#student-login');return;}
 const studentSignedIn=studentPracticePreview&&(demoPortalSessions.has('student')||studentWorkspace);
 document.body.toggleAttribute('data-student-session',studentSignedIn);
 const credentialView=/^(student|employer)-(login|register|forgot-password|forgot-username)$/.test(hash);
 for(const link of document.querySelectorAll('#siteLinks a'))link.hidden=link.hasAttribute('data-student-nav')?!studentSignedIn:studentSignedIn||(credentialView&&publicRouteForLink(link)==='course-guide');
 document.querySelector('.learning-sidebar').hidden=studentSignedIn;
 const studentTabs={'student-dashboard':'overview','student-courses':'courses','student-progress':'progress','student-records':'records'};
 for(const link of document.querySelectorAll('[data-portal]')){const role=link.dataset.portal;if(role==='student'&&window.__HAZMAT_STUDENT_LIVE__===true){link.href='/student-account';continue;}link.hash=role==='employer'?(employerPracticePreview&&demoPortalSessions.has('employer')?'team':'employer-login'):demoPortalSessions.has(role)?'student-dashboard':role+'-login'}
 const main=document.querySelector('main')
 let activePage;
 if(courseRoutes.includes(hash)){
  try{activePage=await loadPage(hash)}catch(error){if(sequence!==routeSequence)return;const ground=document.getElementById('ground');for(const child of main.children)child.hidden=child!==ground;for(const page of pagesByRoute.values())page.remove();let notice=document.getElementById('loadError');if(!notice){notice=document.createElement('p');notice.id='loadError';notice.setAttribute('role','alert');ground.append(notice)}notice.textContent=error.accessRequired?'Sign in with an active training assignment to continue. ':'Unable to load this lesson. ';if(error.accessRequired){const link=document.createElement('a');link.href='/student-account';link.textContent='My learning';notice.append(link,' ');}const retry=document.createElement('button');retry.type='button';retry.textContent='Retry lesson';retry.onclick=showRoute;notice.append(retry);const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Refresh course';refresh.onclick=()=>location.reload();notice.append(' ',refresh);updateCourseNav(hash,false);retry.focus();return;}
 }
 if(sequence!==routeSequence)return;
 document.getElementById('loadError')?.remove();
 for(const page of document.querySelectorAll('article[data-prerendered]'))if(page!==activePage)page.remove();
 const target=employerView?document.getElementById('employer-live'):hash==='student-cdl-exams'?document.getElementById('cdl-exams'):studentTabs[hash]?document.getElementById('student-dashboard'):hash==='student-browse'?document.getElementById('student-onboarding'):activePage?document.getElementById('ground'):Array.from(main.children).find(el=>el.id===hash)||main.firstElementChild
 document.body.dataset.page=activePage?'lesson':['student-dashboard','team','employer-live'].includes(target.id)?'workspace':'public'
 if(target.id==='student-onboarding'){
 const browse=hash==='student-browse';
 target.querySelector('h1').textContent=browse?'Browse Courses':'Choose your training';
 target.querySelector('[data-onboarding-skip]').textContent=browse?'Back to My Learning':'Skip for now';
 target.classList.toggle('catalog-browse',browse);
 target.querySelector('.onboarding-steps').hidden=browse;
 document.querySelector('#student-checkout .onboarding-steps').hidden=browse;
 document.querySelector('#student-checkout [data-onboarding-skip]').textContent=browse?'Back to My Learning':'Skip for now';
 document.getElementById('onboarding-back').href=browse?'#student-browse':'#student-onboarding';
 }
 if(target.id==='student-dashboard'){renderDashboard();if(studentSignedIn||hash!=='student-dashboard')selectStudentPanel(studentTabs[hash]||'overview',null,true)}
 if(target.id==='team'&&employerPracticePreview)renderTeam();
 if(typeof liveEmployer!=='undefined'){if(target.id==='employer-live')liveEmployer.open(employerView||'overview');else liveEmployer.hide();}
 if(target.id==='module-record')renderRecord()
 // Keep initialized page objects in memory, but mount only the active lesson.
 for(const page of pagesByRoute.values())if(page!==activePage)page.remove()
 if(activePage){activePage.hidden=false;target.append(activePage);if(!activePage.dataset.initialized){setupCoursePage(activePage,hash);activePage.dataset.initialized='true'}}
 const heading=(activePage||target).querySelector('h1')
 for(const page of main.children)page.hidden=page!==target
 for(const a of document.querySelectorAll('nav a')){
  if(a.closest('.live-nav'))continue;
  if(publicRouteForLink(a)===(studentTabs[hash]||hash==='student-browse'?hash:hash==='courses'?'courses':target.id))a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 updateCourseNav(activePage?hash:null);

 if(!initialLoad||!document.body.dataset.publicRoute)document.title=(heading?.textContent||'Student portal')+' | 9 Diamonds'
 if(hash==='courses'){const catalog=document.getElementById('courses');if(initialLoad)catalog.scrollIntoView();else catalog.focus()}
 else if(hash==='app'){if(!initialLoad)main.focus()}
 else{window.scrollTo(0,0);if(hash&&!initialLoad&&heading&&target.id!=='employer-live')focusReadingTarget(heading)}
 if(target.id==='cdl-exams'){if(hash==='student-cdl-exams')window.startStudentCdlExam();else window.startGuestCdlExam();}
 if(activePage){
  activeRoute=hash;
  window.scrollTo(0,positions.get(hash)||0);
  savePage()
 }
}
let saveTimer
window.addEventListener('scroll',()=>{
 if(!activeRoute||(location.hash.slice(1)||publicPathRoutes[location.pathname])!==activeRoute)return
 positions.set(activeRoute,scrollY)
 clearTimeout(saveTimer)
 saveTimer=setTimeout(savePage,150)
},{passive:true})
window.addEventListener('pagehide',savePage)
document.addEventListener('click',e=>{
 if(activeRoute&&e.target.closest('a[href]'))savePage()
},true)
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]');
 if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target||a.hasAttribute('download')||a.origin!==location.origin||a.hash||!publicPathRoutes[a.pathname]||!a.getAttribute('href').startsWith('/'))return;
 // Public URLs must request their own document once route-specific delivery is enabled.
 // Preserve the legacy shell's in-memory navigation until then.
 if(['/courses','/cdl-exams','/courses/ground'].includes(a.pathname)&&!demoPortalSessions.size)return;
 if(document.body.hasAttribute('data-isolated-public')||['/contact','/employers','/accessibility','/faq','/image-credits','/courses/air','/courses/sea','/courses/cdl-prep','/courses/cdl-practice','/courses/forklift'].includes(a.pathname))return;
 e.preventDefault();history.pushState(null,'',a.pathname+a.search);delete document.body.dataset.publicRoute;showRoute();
});
window.addEventListener('popstate',()=>{if(!location.hash){delete document.body.dataset.publicRoute;showRoute()}});
window.addEventListener('hashchange',showRoute)
showRoute()

