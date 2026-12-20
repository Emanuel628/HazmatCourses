import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const banner='data:image/png;base64,'+readFileSync('media/everyday-products.png','base64')
const introduction=read('ground/1.1-01.html').replace('PRODUCT_BANNER',banner)
const email = process.env.CONTACT_EMAIL?.trim();
if (email && !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) throw Error('Invalid CONTACT_EMAIL');
const icon = (path, size=22) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const brand = `<a class="brand" href="#home"><svg aria-hidden="true" width="38" height="40" viewBox="0 0 38 40"><path fill="#ffad26" d="M19 0 37 10 19 20 1 10z"/><path fill="currentColor" d="M1 13 17.5 22v18L1 31zm36 0L20.5 22v18L37 31z"/></svg>Hazmat Courses</a>`;
const routes = [
 ['ground','49 CFR','Ground transportation','Module 1 preview','U.S. warehouse teams preparing hazardous materials for shipment by highway.','M2 17V5h13v12H8m-5 0H2m13-9h4l3 5v4h-1m-5 0h-1m1-4h6M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m13 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'],
 ['air','IATA / ICAO','Air transportation','Planned','Teams preparing dangerous goods for shipment by air.','M3 13l4 1 4-4-8-5 2-2 10 3 4-4q4-2 3 2l-5 5 3 10-2 2-5-8-4 4 1 4-2 1-2-4-5-3z'],
 ['sea','IMDG','Sea transportation','Planned','Teams preparing packaged dangerous goods for transport by sea.','M2 12l10-4 10 4-3 6m-14 0-3-6m4-2V5h12v5M10 5V2h4v3m-2 4v8M2 21q2 1 5-1 3 2 5 0 3 2 5 0 3 2 5 1']
];
const pages = [
 ['contact','Contact',email?`<p>For questions about training or course availability, email us.</p><a class="action" href="mailto:${email}">${email}</a>`:'<p>Our contact address is not available yet. You can check course availability on the home page.</p>'],
 ['account','Account','<p>Registration and sign-in will be available when enrollment opens. You can browse the course catalog without an account.</p>'],
 ...routes.filter(r=>r[0]!=='ground').map(([id,name,mode,status,who])=>[id,name,`<h2>${mode}</h2><p><strong>${status}.</strong> Enrollment is closed.</p><h2>Who this course is for</h2><p>${who}</p>`])
];
writeFileSync('Course.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hazmat Courses</title>
<style>${read('shared/reading.css')}${read('ground/style.css')}${read('ground/navigation.css')}
.conditions{background-image:url(data:image/png;base64,${readFileSync('media/conditions.png','base64')})}
.orders{background-image:url(data:image/png;base64,${readFileSync('media/orders.png','base64')})}
.product{background-image:url(data:image/png;base64,${readFileSync('media/forms.png','base64')})}</style>
</head>
<body>
<a class="skip" href="#app">Skip to main content</a>
<header><div class="wrap bar">${brand}
<nav aria-label="Main"><a href="#home" aria-current="page">Home</a><a href="#contact">Contact</a><a class="account" href="#account">${icon('M20 21v-2a8 6 0 0 0-16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0')}Account</a></nav>
</div></header>
<aside id="courseSidebar" aria-label="Course navigation" hidden></aside><main id="app" tabindex="-1">
<div id="home">
<section class="hero"><div class="wrap split">
<div><p class="kicker">Warehouse safety</p>
<h1>Hazmat training for warehouse teams</h1>
<p>Explore hazardous materials courses by how your team ships goods.</p>
<a class="action" href="#ground">Preview 49 CFR →</a></div>
${read('shared/depot.svg')}
</div></section>
<section id="courses" class="wrap" tabindex="-1"><h2>Course catalog</h2>
<div class="grid">${routes.map(([id,name,mode,status,,path])=>`<a class="card" href="#${id}"><span class="mode">${icon(path,34)}<span class="status">${status}</span></span><h3>${name} ${icon('M3 12h17m-7-7 7 7-7 7')}</h3><span>${mode}</span></a>`).join('')}</div>
</section></div>
${pages.map(([id,name,body])=>`<div class="wrap page" id="${id}" hidden><a href="#${routes.some(r=>r[0]===id)?'courses':'home'}">← ${routes.some(r=>r[0]===id)?'Course catalog':'Home'}</a><h1>${name}</h1>${body}</div>`).join('')}
<div class="wrap" id="ground" hidden><button id="courseMenu" type="button" aria-label="Toggle course navigation" aria-expanded="false" aria-controls="courseSidebar" hidden>☰</button>${introduction}${read('ground/1.1-02.html')}${read('ground/1.1-03.html')}${read('ground/1.1-04.html')}${read('ground/1.1-05.html').replace('<button disabled>Next Page →</button>','<a href="#ground-6">Next Page →</a>')}${read('ground/module-1-remaining.html')}</div>
</main>
<footer><div class="wrap bar"><span>© 2026 Hazmat Courses</span>${read('shared/reading.html')}</div></footer>
<script>
${read('shared/reading.js')}
const lessonPages=[...document.querySelectorAll('#ground article')]
const bookmark='49-preview-1.1-v2'
function savePage(){
 try{localStorage.setItem(bookmark,JSON.stringify({hash:location.hash,scroll:scrollY,open:[...document.querySelectorAll('#ground button[aria-expanded=true],#ground button[aria-pressed=true]')].map(b=>b.getAttribute('aria-controls'))}))}catch{}
}
function toggle(button,active){
 const panel=document.getElementById(button.getAttribute('aria-controls'))
 if(button.hasAttribute('aria-pressed')){
  if(active)for(const other of document.querySelectorAll('.explore button'))if(other!==button)toggle(other,false)
  button.setAttribute('aria-pressed',String(active))
 }else button.setAttribute('aria-expanded',String(active))
 panel.hidden=!active
 panel.setAttribute('role','status')
}
for(const b of document.querySelectorAll('#ground button[aria-controls]')){
 b.onclick=()=>{toggle(b,b.hasAttribute('aria-pressed')||b.getAttribute('aria-expanded')!=='true');savePage()}
}
let saved
try{saved=JSON.parse(localStorage.getItem(bookmark))
 for(const b of document.querySelectorAll('#ground button[aria-controls]'))if(saved?.open.includes(b.getAttribute('aria-controls')))toggle(b,true)
}catch{}
${read('ground/orders.js')}
const moduleExam=document.getElementById('module1assessment');
for(const form of document.querySelectorAll('.knowledge-assessment,#module1assessment'))form.addEventListener('change',()=>{clearAssessment(form);const status=form.querySelector('.knowledge-score,#module1score');if(status)status.textContent=''});
function clearAssessment(form){for(const q of form.querySelectorAll('fieldset')){delete q.dataset.result;for(const label of q.querySelectorAll('label'))delete label.dataset.answerResult;q.querySelector('.question-result')?.remove();const feedback=q.querySelector('.exam-feedback');feedback.hidden=true;delete feedback.dataset.result}}
function gradeAssessment(form){clearAssessment(form);let score=0;const questions=[...form.querySelectorAll('fieldset')];for(const q of questions){const selected=q.querySelector('input:checked');const correct=selected?.value===q.dataset.correct;score+=Number(correct);q.dataset.result=correct?'Correct':'Incorrect';const marker=document.createElement('span');marker.className='question-result';marker.textContent=correct?' ✓':' ✕';marker.setAttribute('aria-label',correct?'Correct':'Incorrect');q.querySelector('legend').append(marker);for(const label of q.querySelectorAll('label')){const input=label.querySelector('input');if(input.value===q.dataset.correct)label.dataset.answerResult='correct';else if(input===selected)label.dataset.answerResult='incorrect'}const feedback=q.querySelector('.exam-feedback');feedback.hidden=false;feedback.dataset.result=q.dataset.result}return {score,total:questions.length}}
moduleExam.addEventListener('submit',e=>{e.preventDefault();const {score,total}=gradeAssessment(moduleExam);document.getElementById('module1score').textContent='Score: '+score+' of '+total+' ('+Math.round(score/total*100)+'%).';});
moduleExam.addEventListener('reset',()=>{clearAssessment(moduleExam);document.getElementById('module1score').textContent='';});
const courseRoutes=['ground','ground-2','ground-3','ground-4','ground-4b','ground-5','ground-5b','ground-6','ground-1-check','ground-12-1','ground-12-2','ground-12-3','ground-12-4','ground-2-check','ground-13-1','ground-13-2','ground-13-3','ground-13-4','ground-3-check','ground-module1-exam'];
${read('ground/navigation.js')}
function showRoute(){
 const hash=location.hash.slice(1)
 const main=document.querySelector('main')
 const index=courseRoutes.indexOf(hash)
 const target=index>=0?document.getElementById('ground'):Array.from(main.children).find(el=>el.id===hash)||main.firstElementChild
 lessonPages.forEach((page,i)=>page.hidden=i!==index)
 const heading=(lessonPages[index]||target).querySelector('h1')
 for(const page of main.children)page.hidden=page!==target
 for(const a of document.querySelectorAll('nav a')){
  if(a.hash==='#'+target.id)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 updateCourseNav(index);
 document.title=heading.textContent+' | Hazmat Courses'
 if(hash==='courses')document.getElementById('courses').focus()
 else if(hash==='app')main.focus()
 else{window.scrollTo(0,0);if(hash)focusReadingTarget(heading)}
 if(index>=0){
  if(saved?.hash===location.hash)window.scrollTo(0,saved.scroll)
  saved=null
  savePage()
 }
}
window.addEventListener('scroll',()=>{if(!document.getElementById('ground').hidden)savePage()},{passive:true})
window.addEventListener('hashchange',showRoute)
showRoute()
</script>
</body>
</html>`);
