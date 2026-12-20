import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const media=Object.fromEntries(readdirSync('media').map(name=>[name.split('.')[0],'data:image/'+(name.endsWith('.jpg')?'jpeg':'png')+';base64,'+readFileSync('media/'+name,'base64')]))
const plan=read('LESSON_PLAN.md')
const modules=[...plan.matchAll(/^## (\d+)\. (.*?) · (\d+) min/gm)].map(m=>m[2])
const rows=plan.split('\n').filter(l=>/^\| \d+\.\d+ /.test(l))
const tasks=read('ground/practice.txt').trim().split('\n')
const lessons=JSON.parse(read('ground/book.json')).map((d,i)=>{
 const row=rows[i].split('|').map(s=>s.trim())
 const [practice,solution,feedback]=tasks[i].split('|')
 if(!feedback)throw Error(d.id)
 Object.assign(d,{practice,solution})
 d.quiz.push(feedback)
 if(!row[1].startsWith(d.id+' '))throw Error(d.id)
 return {...d,minutes:row[2],refs:[...row[6].matchAll(/section-([\d.a-z]+)/g)].map(m=>m[1])}
})
const final=read('ground/final.txt').trim().split('\n').map(l=>l.split('|'))
if(modules.length!==16||lessons.length!==54||final.length!==40)throw Error('Unexpected course size')
const email = process.env.CONTACT_EMAIL?.trim();
if (email && !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) throw Error('Invalid CONTACT_EMAIL');
const icon = (path, size=22) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const brand = `<a class="brand" href="#home"><svg aria-hidden="true" width="38" height="40" viewBox="0 0 38 40"><path fill="#ffad26" d="M19 0 37 10 19 20 1 10z"/><path fill="currentColor" d="M1 13 17.5 22v18L1 31zm36 0L20.5 22v18L37 31z"/></svg>Hazmat Courses</a>`;
const routes = [
 ['ground','49 CFR','Ground transportation','Open pilot','U.S. warehouse teams preparing hazardous materials for shipment by highway.','M2 17V5h13v12H8m-5 0H2m13-9h4l3 5v4h-1m-5 0h-1m1-4h6M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m13 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'],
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
<style>${read('shared/reading.css')}${read('ground/style.css')}</style>
</head>
<body>
<a class="skip" href="#app">Skip to main content</a>
<header><div class="wrap bar">${brand}
<nav aria-label="Main"><a href="#home" aria-current="page">Home</a><a href="#contact">Contact</a><a class="account" href="#account">${icon('M20 21v-2a8 6 0 0 0-16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0')}Account</a></nav>
</div></header>
<main id="app" tabindex="-1">
<div id="home">
<section class="hero"><div class="wrap split">
<div><p class="kicker">Warehouse safety</p>
<h1>Hazmat training for warehouse teams</h1>
<p>Explore hazardous materials courses by how your team ships goods.</p>
<a class="action" href="#ground">Start 49 CFR training →</a></div>
${read('shared/depot.svg')}
</div></section>
<section id="courses" class="wrap" tabindex="-1"><h2>Course catalog</h2>
<div class="grid">${routes.map(([id,name,mode,status,,path])=>`<a class="card" href="#${id}"><span class="mode">${icon(path,34)}<span class="status">${status}</span></span><h3>${name} ${icon('M3 12h17m-7-7 7 7-7 7')}</h3><span>${mode}</span></a>`).join('')}</div>
</section></div>
${pages.map(([id,name,body])=>`<div class="wrap page" id="${id}" hidden><a href="#${routes.some(r=>r[0]===id)?'courses':'home'}">← ${routes.some(r=>r[0]===id)?'Course catalog':'Home'}</a><h1>${name}</h1>${body}</div>`).join('')}
<div class="wrap" id="ground" hidden></div>
</main>
<footer><div class="wrap bar"><span>© 2026 Hazmat Courses</span>${read('shared/reading.html')}</div></footer>
<script>
${read('shared/reading.js')}
${read('shared/exam.js')}
const {media,modules,lessons,final}=${JSON.stringify({media,modules,lessons,final}).replaceAll('<','\\u003c')}
${read('ground/visuals.js')}
${read('ground/player.js')}
function showRoute(){
 const hash=location.hash.slice(1)
 const main=document.querySelector('main')
 const target=Array.from(main.children).find(el=>el.id===hash)||main.firstElementChild
 for(const page of main.children)page.hidden=page!==target
 if(hash==='ground')return hub()
 for(const a of document.querySelectorAll('nav a')){
  if(a.hash==='#'+target.id)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 document.title=target.querySelector('h1').textContent+' | Hazmat Courses'
 if(hash==='courses')document.getElementById('courses').focus()
 else if(hash==='app')main.focus()
 else{window.scrollTo(0,0);if(hash)focusReadingTarget(target.querySelector('h1'))}
}
window.addEventListener('hashchange',showRoute)
showRoute()
</script>
</body>
</html>`);
