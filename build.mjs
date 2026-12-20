import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const curriculum=JSON.parse(read('courses/ground/curriculum.json'));
const lessonFiles=['1.1-01.html','1.1-02.html','1.1-03.html','1.1-04.html','1.1-05.html','module-1-remaining.html'].map(name=>'courses/ground/module-01/'+name);
const lessonSources=lessonFiles.map(read);
const revision=createHash('sha256').update([read('courses/ground/curriculum.json'),...lessonSources].join('\n')).digest('hex').slice(0,16);
const allRoutes=curriculum.groups.flatMap(group=>group.pages);
if(new Set(allRoutes).size!==allRoutes.length)throw Error('Duplicate curriculum route');
if(new Set(allRoutes.map(route=>curriculum.headings[route])).size!==allRoutes.length||allRoutes.some(route=>!curriculum.headings[route]))throw Error('Invalid curriculum heading metadata');
for(const group of curriculum.groups){
 if(group.completion&&(!group.pages.includes(group.completion)||!Array.isArray(group.required)||!group.required.length||group.required.some(route=>route===group.completion||!group.pages.includes(route))))throw Error('Invalid completion prerequisites: '+group.title);
}
const offline=process.argv.includes('--offline');
const asset=name=>offline?'data:image/png;base64,'+readFileSync('media/'+name,'base64'):'media/'+name;
const banner=asset('everyday-products.png')
const markup=lessonSources.map((source,index)=>index===0?source.replace('PRODUCT_BANNER',banner):index===4?source.replace('<button disabled>Next Page →</button>','<a href="#ground-6">Next Page →</a>'):source).join('');
const articles=[...markup.matchAll(/<article\b[\s\S]*?<\/article>/g)].map(m=>m[0]);
const titles={}, fragments={};
for(const route of allRoutes){const id=curriculum.headings[route];const matches=articles.filter(a=>a.includes('id="'+id+'"'));if(matches.length!==1)throw Error('Invalid article '+route);const article=matches[0];titles[route]=article.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)[1];fragments[route]=article;}
if(articles.length!==allRoutes.length)throw Error('Article count mismatch');
if(!offline){mkdirSync('generated/pages',{recursive:true});for(const route of allRoutes)writeFileSync('generated/pages/'+route+'.html',fragments[route]);}
const email = process.env.CONTACT_EMAIL?.trim();
if (email && !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) throw Error('Invalid CONTACT_EMAIL');
const icon = (path, size=22) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const brand = `<a class="brand" href="#home" aria-label="Hazmat Courses homepage"><svg aria-hidden="true" width="38" height="40" viewBox="0 0 38 40"><path fill="#ffad26" d="M19 0 37 10 19 20 1 10z"/><path fill="currentColor" d="M1 13 17.5 22v18L1 31zm36 0L20.5 22v18L37 31z"/></svg>Hazmat Courses</a>`;
const routes = [
 ['ground','49 CFR','Ground transportation','Module 1 preview','U.S. warehouse teams preparing hazardous materials for shipment by highway.','M2 17V5h13v12H8m-5 0H2m13-9h4l3 5v4h-1m-5 0h-1m1-4h6M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m13 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'],
 ['air','IATA / ICAO','Air transportation','Planned','Teams preparing dangerous goods for shipment by air.','M3 13l4 1 4-4-8-5 2-2 10 3 4-4q4-2 3 2l-5 5 3 10-2 2-5-8-4 4 1 4-2 1-2-4-5-3z'],
 ['sea','IMDG','Sea transportation','Planned','Teams preparing packaged dangerous goods for transport by sea.','M2 12l10-4 10 4-3 6m-14 0-3-6m4-2V5h12v5M10 5V2h4v3m-2 4v8M2 21q2 1 5-1 3 2 5 0 3 2 5 0 3 2 5 1']
];
routes.push(
 ['cdl-prep','CDL Hazmat crash course','Driver education','Coming soon','Study the knowledge needed for the hazardous materials endorsement, including driver responsibilities, shipping papers, placards and emergency awareness.','M3 5h18v14H3zM7 9h10M7 13h7'],
 ['cdl-practice','CDL Hazmat practice exams','Exam preparation','Coming soon','Practice original knowledge questions with explanations and review of weak subject areas.','M5 3h14v18H5zM8 8h8M8 12h8M8 16h5'],
 ['forklift','Forklift operator theory','Workplace safety','Coming soon','Learn about inspections, stability, load capacity, pedestrians and safe operating principles. Practical training and workplace evaluation are also required.','M3 17V5h9v12M12 13h5V3m0 14h5M5 19h1m8 0h1']
);
const pages = [
 ['contact','Contact',email?`<p>For questions about training or course availability, email us.</p><a class="action" href="mailto:${email}">${email}</a>`:'<p>Our contact address is not available yet. You can check course availability on the home page.</p>'],
 ['account','Account','<p>Choose your portal.</p><p><a class="action" href="#student-login">Student portal</a> <a class="action" href="#employer-login">Employer portal</a></p>'],
 ['student-login','Student login','<p>Student accounts are not open yet. You can explore the free Module 1 preview without an account.</p><a class="action" href="#ground">Explore Module 1</a>'],
 ['employer-login','Employer login','<p>Organization accounts and employee training management are planned. Employer registration is not open yet.</p><a class="action" href="#contact">Contact us</a>'],
 ['employers','Training for employers','<p>We are developing training for teams that prepare hazardous materials for transportation. Planned organization tools include course assignments, progress tracking and training records.</p><a class="action" href="#employer-login">Employer portal</a>'],
 ['ground-overview','DOT / 49 CFR training','<p>Learn foundational concepts for hazardous materials transportation under the U.S. Hazardous Materials Regulations.</p><h2>Available now: Module 1 preview</h2><p>Three lessons introduce hazardous materials, hazards and risks, and recognition of hazardous materials in everyday life. Includes optional knowledge checks and a module assessment.</p><p>This preview is not a complete hazmat training program or certification.</p><a class="action" href="#ground">Start free preview</a>'],
 ...routes.filter(r=>r[0]!=='ground').map(([id,name,mode,status,who])=>[id,name,`<h2>${mode}</h2><p><strong>${status}.</strong> Enrollment is closed.</p><h2>Who this course is for</h2><p>${who}</p>${id.startsWith('cdl-')?'<h2>Important distinction</h2><p>Exam preparation does not replace required entry-level driver training or the state licensing examination.</p>':id==='forklift'?'<h2>Training requirements</h2><p>Online theory alone does not qualify an operator. OSHA requires practical training and workplace performance evaluation under 29 CFR 1910.178(l).</p>':''}`])
];
writeFileSync(offline?'Course.offline.html':'Course.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hazmat Courses</title>
<style>${read('shared/reading.css')}${read('shared/public.css')}
.public-section{padding-block:3.5rem}.public-editorial{background:#f4f6f9}.editorial-grid{display:grid;grid-template-columns:1.4fr 1fr;gap:3rem;align-items:center;padding-block:4rem}.editorial-grid p{margin:1rem 0}.editorial-panel{background:white;border:1px solid var(--line);padding:2rem}.editorial-panel li{margin:.65rem 0}.regulatory-grid>div{border-top:3px solid #d58b20;padding:1rem 0}.regulatory-grid h3,.learning-steps h3{margin:.5rem 0}.regulatory-grid a{display:inline-block;margin-top:.8rem;font-weight:650}.learning-steps>div{background:white;padding:1.5rem;border:1px solid var(--line)}.learning-steps span{font-size:2rem;font-weight:750;color:var(--muted)}@media(max-width:51rem){.editorial-grid{grid-template-columns:1fr;gap:1rem}}${read('ground/style.css')}${read('ground/navigation.css')}
.conditions{background-image:url(${asset('conditions.png')})}
.orders{background-image:url(${asset('orders.png')})}
.product{background-image:url(${asset('forms.png')})}</style>
</head>
<body>
<a class="skip" href="#app">Skip to main content</a>
<header><div class="wrap bar">${brand}
<nav aria-label="Main"><a href="#home" aria-current="page">Home</a><a href="#courses">Courses</a><a href="#employers">For employers</a><a href="#contact">Contact</a><a class="student-link" href="#student-login">Student login</a><a class="account" href="#employer-login">Employer login</a></nav>
</div></header>
<aside id="courseSidebar" aria-label="Course navigation" hidden></aside><main id="app" tabindex="-1">
<div id="home">
<section class="hero public-hero"><div class="wrap split">
<div><p class="kicker">Professional hazardous materials education</p>
<h1>Build your knowledge. Advance your career.</h1>
<p>Explore professional education in hazardous materials transportation, commercial driver exam preparation and workplace safety. Designed for individuals and businesses.</p>
<div class="public-actions"><a class="action" href="#courses">Browse courses</a><a class="outline-action" href="#employers">Train your team</a></div></div>
${read('shared/depot.svg')}
</div></section>
<div class="public-benefits"><div class="wrap"><span>Online learning</span><span>Self-paced lessons</span><span>Regulation-focused content</span></div></div>
<section id="courses" class="wrap" tabindex="-1"><p class="kicker">Course catalog</p><h2>Explore our training courses</h2><p class="section-intro">Find training based on your transportation responsibilities.</p>
<div class="grid">${routes.map(([id,name,mode,status,who,path])=>`<a class="card" href="#${id==='ground'?'ground-overview':id}"><span class="mode">${icon(path,42)}<span class="status">${status}</span></span><h3>${name}</h3><strong>${mode}</strong><p>${who}</p><span class="course-cta">Course overview →</span></a>`).join('')}</div>
</section>
<section class="public-editorial"><div class="wrap editorial-grid"><div><p class="kicker">Our purpose</p><h2>Safety starts with understanding.</h2><p>Hazardous materials move through warehouses, highways, airports and ports every day. Employees who handle or prepare these shipments need to understand their responsibilities, recognize hazards and know when to seek guidance.</p><p>Hazmat Courses is building a learning platform that explains technical requirements in clear language, using practical examples, illustrations and knowledge checks rather than simply presenting regulatory text.</p><a class="action" href="#ground">Explore the free lesson preview</a></div><div class="editorial-panel"><h3>Who we serve</h3><ul><li>Warehouse and distribution employees</li><li>Shipping and receiving personnel</li><li>Commercial drivers</li><li>Freight forwarders and logistics teams</li><li>Safety managers and employers</li></ul></div></div></section>
<section class="wrap public-section"><p class="kicker">Understand your responsibilities</p><h2>Training for different regulatory requirements</h2><p class="section-intro">The rules depend on the work you perform and the way goods are transported.</p><div class="grid regulatory-grid"><div><h3>DOT / PHMSA</h3><p>U.S. hazardous materials regulations in 49 CFR address classification, packaging, communication and training for covered transportation functions.</p><a href="https://www.phmsa.dot.gov/training/hazmat">Official PHMSA resources</a></div><div><h3>ICAO and IATA</h3><p>International air transport requirements address dangerous goods acceptance, preparation and carriage by air.</p></div><div><h3>IMO / IMDG</h3><p>The IMDG Code addresses packaged dangerous goods carried by sea, including documentation, stowage and segregation.</p></div><div><h3>FMCSA</h3><p>Commercial driver licensing and entry-level driver training requirements apply to qualifying first-time hazmat endorsement applicants.</p><a href="https://tpr.fmcsa.dot.gov/">Training Provider Registry</a></div><div><h3>OSHA</h3><p>Powered industrial truck operator training includes formal instruction, practical training and workplace evaluation.</p><a href="https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.178">Official forklift standard</a></div></div></section>
<section class="public-editorial"><div class="wrap public-section"><p class="kicker">The learning experience</p><h2>Learn the subject, not just the answers.</h2><div class="grid learning-steps"><div><span>01</span><h3>Choose a program</h3><p>Find the course that matches your responsibilities or career goals.</p></div><div><span>02</span><h3>Study at your pace</h3><p>Work through focused lessons, examples and illustrations one page at a time.</p></div><div><span>03</span><h3>Check your understanding</h3><p>Use practice questions and assessments to identify topics that need review.</p></div></div><p class="section-intro">The 49 CFR Module 1 preview is available today. Enrollment, account-based records and additional courses are in development.</p></div></section>
<section class="public-audiences"><div class="wrap"><p class="kicker">Learning for everyone</p><h2>Training for individuals and businesses</h2><div class="grid"><div class="audience"><h3>Individual learners</h3><p>Explore self-paced lessons and knowledge checks. Student accounts are planned.</p><a href="#student-login">Student portal →</a></div><div class="audience"><h3>Employers</h3><p>Discover our planned training experience for warehouse and transportation teams.</p><a href="#employers">For employers →</a></div></div></div></section>
<section class="wrap public-faq"><h2>Frequently asked questions</h2><details><summary>Which course should I take?</summary><p>Choose training based on your job functions and transportation modes. Your employer should determine the training required for your responsibilities.</p></details><details><summary>What is available now?</summary><p>The first 49 CFR module is available as a free preview. Air and sea courses are planned.</p></details><details><summary>Does the preview provide certification?</summary><p>No. The preview is introductory education, not a complete training program or certification.</p></details><details><summary>How often is hazmat retraining required?</summary><p>Under 49 CFR 172.704, recurrent hazmat employee training is generally required at least every three years. Other applicable rules may require different intervals.</p></details><details><summary>Can I earn a forklift certification entirely online?</summary><p>No. Formal instruction must be supplemented by practical training and workplace performance evaluation by a qualified person.</p></details><details><summary>Does CDL practice replace ELDT?</summary><p>No. Practice exams and crash courses are study aids, not a substitute for mandatory ELDT or the state knowledge test.</p></details><details><summary>Can employers enroll employees?</summary><p>Employer enrollment and team management are not available yet.</p></details></section>
</div>
${pages.map(([id,name,body])=>`<div class="wrap page" id="${id}" hidden><a href="#${routes.some(r=>r[0]===id)?'courses':'home'}">← ${routes.some(r=>r[0]===id)?'Course catalog':'Home'}</a><h1>${name}</h1>${body}</div>`).join('')}
<div class="wrap" id="ground" hidden><button id="courseMenu" type="button" aria-label="Toggle course navigation" aria-expanded="false" aria-controls="courseSidebar" hidden>☰</button><a class="course-home" href="#home">← Website home</a>${offline?allRoutes.map(route=>`<template id="fragment-${route}">${fragments[route]}</template>`).join(''):''}</div>
</main>
<footer><div class="wrap public-footer"><div><strong>Hazmat Courses</strong><p>Transportation safety education.</p></div><div><strong>Training</strong><a href="#ground-overview">DOT / 49 CFR</a><a href="#air">IATA / ICAO</a><a href="#sea">IMDG</a><a href="#cdl-prep">CDL Hazmat preparation</a><a href="#cdl-practice">Practice exams</a><a href="#forklift">Forklift theory</a></div><div><strong>Support</strong><a href="#contact">Contact</a><a href="#student-login">Student portal</a><a href="#employer-login">Employer portal</a></div></div><div class="wrap bar"><span>© 2026 Hazmat Courses</span>${read('shared/reading.html')}</div></footer>
<script>
${read('src/core/storage.js')}
${read('shared/reading.js')}
const curriculum=${JSON.stringify(curriculum)};
const courseRevision=${JSON.stringify(revision)};
const revisionKey=key=>key+':'+courseRevision;
const courseRoutes=curriculum.groups.flatMap(group=>group.pages);
const pagesByRoute=new Map();
const pageTitles=${JSON.stringify(titles)};
async function loadPage(route){
 if(pagesByRoute.has(route))return pagesByRoute.get(route);
 const template=document.getElementById('fragment-'+route);
 let page;
 if(template)page=template.content.firstElementChild.cloneNode(true);
 else{const response=await fetch('/pages/'+courseRevision+'/'+route+'.html');if(!response.ok)throw Error('Lesson unavailable');const fragment=document.createElement('template');fragment.innerHTML=await response.text();page=fragment.content.firstElementChild;}
 if(page?.tagName!=='ARTICLE'||page.getAttribute('aria-labelledby')!==curriculum.headings[route])throw Error('Invalid lesson fragment');
 if(pagesByRoute.has(route))return pagesByRoute.get(route);
 page.dataset.route=route;pagesByRoute.set(route,page);return page;
}
${read('src/core/bookmark.js')}
${read('ground/orders.js')}

${read('src/components/assessment.js')}

${read('ground/navigation.js')}
${read('src/core/router.js')}
</script>
</body>
</html>`);
