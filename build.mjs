import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const curriculum=JSON.parse(read('courses/ground/curriculum.json'));
const revision=createHash('sha256').update(['courses/ground/curriculum.json','courses/ground/module-01/1.1-01.html','courses/ground/module-01/1.1-02.html','courses/ground/module-01/1.1-03.html','courses/ground/module-01/1.1-04.html','courses/ground/module-01/1.1-05.html','courses/ground/module-01/module-1-remaining.html'].map(read).join('\n')).digest('hex').slice(0,16);
const allRoutes=curriculum.groups.flatMap(group=>group.pages);
if(new Set(allRoutes).size!==allRoutes.length)throw Error('Duplicate curriculum route');
if(new Set(allRoutes.map(route=>curriculum.headings[route])).size!==allRoutes.length||allRoutes.some(route=>!curriculum.headings[route]))throw Error('Invalid curriculum heading metadata');
for(const group of curriculum.groups){
 if(group.completion&&(!group.pages.includes(group.completion)||!Array.isArray(group.required)||!group.required.length||group.required.some(route=>route===group.completion||!group.pages.includes(route))))throw Error('Invalid completion prerequisites: '+group.title);
}
const offline=process.argv.includes('--offline');
const asset=name=>offline?'data:image/png;base64,'+readFileSync('media/'+name,'base64'):'media/'+name;
const banner=asset('everyday-products.png')
const introduction=read('courses/ground/module-01/1.1-01.html').replace('PRODUCT_BANNER',banner)
const markup=introduction+read('courses/ground/module-01/1.1-02.html')+read('courses/ground/module-01/1.1-03.html')+read('courses/ground/module-01/1.1-04.html')+read('courses/ground/module-01/1.1-05.html').replace('<button disabled>Next Page →</button>','<a href="#ground-6">Next Page →</a>')+read('courses/ground/module-01/module-1-remaining.html');
const articles=[...markup.matchAll(/<article\b[\s\S]*?<\/article>/g)].map(m=>m[0]);
const titles={}, fragments={};
for(const route of allRoutes){const id=curriculum.headings[route];const matches=articles.filter(a=>a.includes('id="'+id+'"'));if(matches.length!==1)throw Error('Invalid article '+route);const article=matches[0];titles[route]=article.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)[1];fragments[route]=article;}
if(articles.length!==allRoutes.length)throw Error('Article count mismatch');
if(!offline){mkdirSync('generated/pages',{recursive:true});for(const route of allRoutes)writeFileSync('generated/pages/'+route+'.html',fragments[route]);}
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
writeFileSync(offline?'Course.offline.html':'Course.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hazmat Courses</title>
<style>${read('shared/reading.css')}${read('ground/style.css')}${read('ground/navigation.css')}
.conditions{background-image:url(${asset('conditions.png')})}
.orders{background-image:url(${asset('orders.png')})}
.product{background-image:url(${asset('forms.png')})}</style>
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
<div class="wrap" id="ground" hidden><button id="courseMenu" type="button" aria-label="Toggle course navigation" aria-expanded="false" aria-controls="courseSidebar" hidden>☰</button>${offline?allRoutes.map(route=>`<template id="fragment-${route}">${fragments[route]}</template>`).join(''):''}</div>
</main>
<footer><div class="wrap bar"><span>© 2026 Hazmat Courses</span>${read('shared/reading.html')}</div></footer>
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
