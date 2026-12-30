import {buildAccountPages,accountChoice} from './src/pages/account.mjs';
import {buildEnrollmentPages} from './src/pages/enrollment.mjs';
import {photos} from './src/components/photos.mjs';
import {home} from './src/components/home.mjs';
import {catalog,routes,courseDetails} from './src/components/catalog.mjs';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {fullLogo,compactLogo,brandFavicon} from './src/branding.mjs';
import { courseGuide } from './src/components/course-guide.mjs';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const curriculum=JSON.parse(read('courses/ground/curriculum.json'));
const lessonFiles=curriculum.modules.flatMap(({id})=>{
 const dir='courses/ground/module-'+String(id).padStart(2,'0')
 return readdirSync(dir).filter(name=>name.endsWith('.html')).sort().map(name=>dir+'/'+name)
})
const lessons=curriculum.groups.filter(g=>g.completion)
const exams=curriculum.groups.filter(g=>!g.completion)
const previewSummary=curriculum.modules.length+' modules, '+lessons.length+' lessons and '+exams.length+' module assessments'
const lessonSources=lessonFiles.map(read);
const revision=createHash('sha256').update([read('courses/ground/curriculum.json'),...lessonSources.map(source=>source.replace(/(<fieldset data-correct="\d+") data-topic="[^"]*"/g,'$1'))].join('\n')).digest('hex').slice(0,16);
const allRoutes=curriculum.groups.flatMap(group=>group.pages);
if(new Set(allRoutes).size!==allRoutes.length)throw Error('Duplicate curriculum route');
if(new Set(allRoutes.map(route=>curriculum.headings[route])).size!==allRoutes.length||allRoutes.some(route=>!curriculum.headings[route]))throw Error('Invalid curriculum heading metadata');
for(const group of curriculum.groups){
 if(group.completion&&(!group.pages.includes(group.completion)||!Array.isArray(group.required)||!group.required.length||group.required.some(route=>route===group.completion||!group.pages.includes(route))))throw Error('Invalid completion prerequisites: '+group.title);
}
const offline=process.argv.includes('--offline');
const asset=(name,mime='image/png')=>offline?'data:'+mime+';base64,'+readFileSync('media/'+name,'base64'):'media/'+name;
// Resolve legacy manuscript references without changing the learner revision.
const originals={
 'Li_ion_laptop_battery.jpg':'laptop-pack.jpg',
 'pexels-photo-5905613.jpeg':'stationery.jpg',
 'Haycock_Petroleum_tanker_on_US_95.jpg':'us95.jpg',
 'Capital Area Food Bank (20160330-FNS-SLS-0174).jpg':'warehouse-sorting.jpg',
 'VMT-tanker.jpg':'valdez.jpg'
}
function localImage(tag,src){
 const file=decodeURIComponent(src.split('?')[0].split('/').pop())
 const name=originals[file]||file.replace(/(class_\d)\.(\d)/,'$1-$2')
 if(!/^[\w-]+\.(jpg|svg|png)$/.test(name))throw Error('Register image '+src)
 const mime=name.endsWith('.svg')?'image/svg+xml':name.endsWith('.jpg')?'image/jpeg':'image/png'
 return tag.replace(src,asset(name,mime))
}
const markup=lessonSources.join('')
 .replace(/<img\s+[^>]*?src="([^"]+)"/g,localImage)
 // The USDA photograph shows a sorting bin, not workers.
 .replaceAll('Workers sorting goods in a warehouse','Dry goods sorting bin in a warehouse')
 .replace('<button disabled>Next Page →</button>','<a href="#ground-6">Next Page →</a>')
 .replace(/<p><a href="#[^"]+">Return to lesson completion<\/a><\/p>/g,'');
// Presentation-only navigation normalization: keep authored lesson revision unchanged.
const cleanNavigation=markup.replace(/<nav aria-label="Lesson pages"><a href="(#[^"]+)">← Previous Page<\/a><span>Page \d+ of \d+<\/span><a href="\1">Return to Lesson →<\/a><\/nav>/g,
 (_,route)=>'<nav aria-label="Lesson pages"><a href="'+route+'">← Return to Lesson</a></nav>');
const articles=[...cleanNavigation.matchAll(/<article\b[\s\S]*?<\/article>/g)].map(m=>m[0]);
const titles={}, fragments={};
for(const route of allRoutes){
 const id=curriculum.headings[route];
 const matches=articles.filter(a=>a.includes('id="'+id+'"'));
 if(matches.length!==1)throw Error('Invalid article '+route);
 const article=matches[0];
 titles[route]=article.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)[1];
 fragments[route]=article;
}
if(articles.length!==allRoutes.length)throw Error('Article count mismatch');
if(!offline){mkdirSync('generated/pages',{recursive:true});for(const route of allRoutes)writeFileSync('generated/pages/'+route+'.html',fragments[route]);}
const email = process.env.CONTACT_EMAIL?.trim();
if (email && !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) throw Error('Invalid CONTACT_EMAIL');
const icon = (path, size=22) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const mark=`<img class="footer-brand-mark" src="${compactLogo}" width="100" height="100" alt="">`
const brand = `<a class="brand" href="#home" aria-label="9 Diamonds home"><img class="brand-full" src="${fullLogo}" width="340" height="110" alt=""><img class="brand-compact" src="${compactLogo}" width="100" height="100" alt=""><span class="brand-name">9 Diamonds</span></a>`
const symbols={
 home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
 courses:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 employers:'M3 21V3h12v18M15 9h6v12H2M7 7h4M7 11h4M7 15h4',
 contact:'M2 5h20v14H2ZM2 6l10 8L22 6',
 'student-dashboard':'M2 9l10-5 10 5-10 5ZM6 12v5q6 5 12 0v-5M22 9v7',
 team:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-2a7 5 0 0 1 14 0v2M17 5a4 4 0 0 1 0 7M18 15q4 1 4 6',
 overview:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
 records:'M5 3h14v18H5ZM9 8h6M9 12h6M9 16h4'
}
symbols['course-guide']=symbols.courses;
symbols['student-login']=symbols['student-dashboard'];
symbols['employer-login']=symbols.team;
symbols['student-courses']=symbols.courses;
symbols['student-progress']='M3 3v18h18M7 16v-4m5 4V8m5 8V4';
symbols['student-records']=symbols.records;
symbols['student-browse']=symbols.courses;
symbols['student-signout']='M10 3H3v18h7m4-14 5 5-5 5m-7-5h12';
const navIcons=html=>html.replace(/<(?:a|button) [^>]*(?:href="#|data-dash-tab=")([\w-]+)"[^>]*>/g,
 (tag,id)=>tag+(symbols[id]?icon(symbols[id],18):''))
const preparationSources=Object.entries(fragments).filter(([,html])=>html.includes('data-correct=')).map(([route,html])=>{
 const id=html.match(/<form id="([^"]+)"/)?.[1]||html.match(/aria-labelledby="([^"]+)"/)[1]
 const key=Array.from(html.matchAll(/<fieldset data-correct="(\d+)"/g),match=>match[1])
 const fields=Array.from(html.matchAll(/<fieldset data-correct="\d+"([^>]*)>/g),match=>match[1].match(/\bdata-topic="([^"]*)"/)?.[1])
 const decode=value=>value.replace(/&(?:amp|quot|lt|gt);/g,entity=>({'&amp;':'&','&quot;':'"','&lt;':'<','&gt;':'>'}[entity]))
 if(fields.some(value=>value!==undefined)&&fields.some(value=>!value?.trim()))throw Error('Incomplete preparation topics for '+id)
 const topics=fields.some(value=>value!==undefined)?fields.map(decode):key.map((_,i)=>titles[route]+' · Question '+(i+1))
 if(topics?.length!==key.length)throw Error('Check preparation subjects for '+id)
 return {id,key,topics,route}
})
const accountPages=buildAccountPages(icon);
const {onboarding,checkout}=buildEnrollmentPages(icon);
const dashboard=navIcons(read('src/components/dashboard.html').replace('__DASHBOARD_PHOTO__',()=>asset('warehouse.jpg','image/jpeg')));
const certificate=read('src/templates/certificate.html').replace('__CERTIFICATE_BRAND__',()=>compactLogo).replace('__CERTIFICATE_SEAL_PATH__',()=>Array.from({length:64},(_,i)=>{const a=i*Math.PI/32,r=i%2===0?54:49;return (i===0?'M':'L')+(Math.cos(a)*r)+','+(Math.sin(a)*r)}).join(' ')+'Z');

const forkliftPhotoCredits=JSON.parse(read('docs/forklift/photo-credits.json'));
const creditText=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const forkliftCreditsHtml='<h2>Forklift instructional photography</h2><ul>'+forkliftPhotoCredits.map(photo=>`<li><a href="${creditText(photo.source)}">${creditText(photo.title)}</a> — ${creditText(photo.author)}. <a href="${creditText(photo.licenseUrl)}">${creditText(photo.license)}</a>. ${creditText(photo.edits)}</li>`).join('')+'</ul>';

// Reuse the approved homepage questions for the dedicated FAQ; no duplicate content to maintain.
const faq=read('src/templates/faq.html').replaceAll('__GROUND_ROUTE__',()=>curriculum.groups[0].pages[0]);
const faqBody=faq.replace(/^<section[^>]*><h2>[^<]*<\/h2>/,'').replace(/<\/section>\s*$/,'');
const contactBody=(email?'<p>Email us about choosing a course, account access, training assignments or purchase questions.</p><a class="action" href="mailto:'+email+'">'+email+'</a><p>Include the course name and a short description of your question. For an existing order, include its reference if available. Do not send passwords, card details or employee training records by email.</p>':'<p>A public support address is not available yet. If your employer assigned your training, contact your training coordinator.</p>')+'<h2>Before you contact us</h2><ul><li><a href="#faq">Frequently asked questions</a> about training, course access and certificates.</li><li><a href="#course-guide">Course catalog</a> for course availability.</li><li><a href="#employers">Employer training</a> for team training options.</li></ul>';
const pages = [
 ['image-credits','Image credits',`<small>Photography: ${Object.entries(photos).map(([name,id])=>`<a href="https://www.pexels.com/photo/${id}/">${name}</a>`).join(' · ')}. Stock photography: <a href="https://www.pexels.com/license/">Pexels license</a></small>${forkliftCreditsHtml}`],
 ['faq','Frequently asked questions',faqBody],
 ['accessibility','Accessibility',read('shared/reading.html').replace('<details id="displayOptions">','<div id="displayOptions">').replace(/<summary>[\s\S]*?<\/summary>/,'').replace('</details>','</div>')],
 ['course-guide','Find my course',courseGuide(catalog.map(c=>c.id==='ground'?{...c,target:curriculum.groups[0].pages[0]}:c),icon,asset)],
 ['cdl-exams','CDL Hazmat Practice Exams',read('src/components/cdl-exams.html')],
 ['team','Employer Dashboard',read('src/components/employer.html').replace('<!--LOCAL-->',read('src/components/team.html'))],
 ['module-record','Module practice records','<div id="localRecord"></div><a href="#student-dashboard">Back to My learning</a>'],
 ['employer-live','Employer Dashboard',read('src/components/employer-live.html')],
 ...accountPages,
 ['student-onboarding','Choose your training',onboarding],
 ['student-checkout','Checkout',checkout],
 ['student-dashboard','My learning',dashboard],
 ['student-certificate','Training record',certificate],
 ['contact','Contact',contactBody],
 ['account','Create account',accountChoice(icon,symbols)],
 ['employers','Training for teams',read('src/components/employers.html')],
 ...catalog.filter(c=>c.id!=='ground').map(c=>[c.target,c.name,courseDetails(c,asset,curriculum,previewSummary)])
];
const stylesheetParts=[
 `/* `,
 read('media/Inter-LICENSE.txt'),
 ` */`,
 read('shared/base.css'),
 `
`,
 read('ground/course.css'),
 `
.conditions{background-image:url(${asset('conditions.png')})}
.orders{background-image:url(${asset('orders.png')})}
.product{background-image:url(${asset('forms.png')})}
`,
 read('shared/program-layout.css'),
 `
`,
 read('shared/workspace-layout.css'),
 read('shared/password-feedback.css'),
 `@font-face{font-family:Inter;src:url(${asset('inter.woff2','font/woff2')}) format('woff2');font-weight:100 900;font-display:swap}
`,
 read('shared/public-tail.css'),
 read('shared/storefront-layout.css'),
 read('shared/interior-layout.css'),
 read('shared/ground-interior.css'),
 read('shared/student-course-list.css'),
 read('shared/account-layout.css'),
 read('shared/header-responsive.css'),
 read('shared/account-heading.css'),
 read('shared/student-navigation.css'),
 read('shared/student-overview.css'),
 read('shared/header-motion.css'),
 read('shared/employer-layout.css'),
 read('shared/employer-workspace.css'),
 read('shared/cdl-layout.css')
];
const scriptParts=[
 read('src/core/storage.js'),
 `
`,
 read('shared/reading.js'),
 `\n`,
 read('src/components/home-layout.js'),
 `
const curriculum=${JSON.stringify(curriculum)};
const trainingCatalog=${JSON.stringify(routes.map(([id,name,,availability])=>({id,name,availability})))};

const courseRevision=${JSON.stringify(revision)};
`,
 read('src/core/learners.js'),
 `
`,
 read('src/core/awards.js'),
 `
const courseRoutes=curriculum.groups.flatMap(group=>group.pages);
const pagesByRoute=new Map();
const pageTitles=${JSON.stringify(titles)};
${read('src/core/page-loader.js')}const fragment=document.createElement('template');fragment.innerHTML=await response.text();page=fragment.content.firstElementChild;}
 if(page?.tagName!=='ARTICLE'||page.getAttribute('aria-labelledby')!==curriculum.headings[route])throw Error('Invalid lesson fragment');
 if(pagesByRoute.has(route))return pagesByRoute.get(route);
 page.dataset.route=route;pagesByRoute.set(route,page);return page;
}
`,
 read('src/core/bookmark.js'),
 `
`,
 read('ground/orders.js'),
 `

const preparationSources=${JSON.stringify(preparationSources)};
`,
 read('src/components/preparation.js'),
 `
`,
 read('shared/exam.js'),
 `
`,
 read('src/components/assessment.js'),
 `

`,
 read('ground/navigation.js'),
 `
`,
 read('src/components/workspace.js'),
 `
`,
 read('src/components/contacts.js'),
 `
`,
 read('src/components/local-employer.js'),
 `
`,
 read('src/components/navigation.js'),
 `
`,
 read('src/components/employer.js'),
 read('src/components/contact-import.js'),
 read('src/components/employer-training-review.js'),
 read('src/components/employer-certificates.js'),
 read('src/components/employer-records.js'),
 read('src/components/employer-purchases.js'),
 read('src/components/employer-settings.js'),
 read('src/components/employer-live.js'),
 `
`,
 read('src/components/final.js'),
 `
`,
 read('src/components/cdl-engine.js'),
 `
`,
 read('src/components/cdl-exams.js').replace('/* EASY_BANK */ []',()=>read('courses/cdl/easy.json')).replace('/* MEDIUM_BANK */ []',()=>read('courses/cdl/medium.json')).replace('/* DIFFICULT_BANK */ []',()=>read('courses/cdl/difficult.json')),
 `
`,
 read('src/core/router.js'),
 `
`,
 read('src/components/course-filter.js'),
 `

`,
 read('src/components/password-feedback.js'),
 read('src/components/account-forms.js').replace('/* __ONBOARDING_SCRIPT__ */',()=>read('src/components/onboarding.js'))
];
const shellDocument = `<!doctype html>
<html lang="en">
<head>
<link rel="icon" href="${brandFavicon}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>9 Diamonds | Online Hazmat, CDL and Forklift Training</title>
<meta name="description" content="Explore DOT 49 CFR hazardous materials education, planned IATA and IMDG training, CDL hazmat exam preparation and forklift operator theory.">
<style>
${stylesheetParts.join('')}</style>
</head>
<body>
<a class="skip" href="#app">Skip to main content</a>
<div id="storageWarning" role="status"></div>
<header><div class="wrap"><div class="bar shell">${brand}<button id="siteMenu" aria-expanded="false" aria-controls="siteLinks">Menu</button>
${navIcons(read('src/templates/site-navigation.html'))}
</div></div></header>
<main id="app" tabindex="-1">
<div id="home">
${home(icon,asset,curriculum.groups[0].pages[0])}
${read('src/templates/references.html')}
${faq}
</div>
${pages.map(([id,name,body])=>`<div class="wrap page" id="${id}" hidden>${(accountPages.some(p=>p[0]===id)||['student-dashboard','student-onboarding','student-checkout','employer-live'].includes(id))?'':`<h1>${name}</h1>`}${body}</div>`).join('')}
<div class="wrap" id="ground" hidden><div class="course-rail"><div class="course-toolbar"><span class="course-rail-title">Course navigation</span><button id="courseMenu" type="button" aria-label="Toggle course navigation" aria-expanded="false" aria-controls="courseSidebar" hidden>☰</button></div><aside id="courseSidebar" aria-label="Course navigation" hidden></aside></div>${offline?allRoutes.map(route=>`<template id="fragment-${route}">${fragments[route]}</template>`).join(''):''}</div>
</main>
${read('src/templates/footer.html').replace('__FOOTER_MARK__',()=>mark)}
<script>
${scriptParts.join('')}
</script>
</body>
</html>`;
writeFileSync(offline?'Course.offline.html':'Course.html',shellDocument);
if(!offline){
 mkdirSync('generated/public',{recursive:true});
 // Keep shared styles in their original cascade order; omit only isolated component bundles.
 const componentStyles=new Map([
  ['shared/ground-interior.css',['ground']],
  ['shared/student-course-list.css',[]],
  ['shared/account-layout.css',[]],
  ['shared/account-heading.css',[]],
  ['shared/student-overview.css',[]],
  ['shared/employer-layout.css',['employers']],
  ['shared/employer-workspace.css',[]],
  ['shared/cdl-layout.css',['home','cdl-exams','cdl-prep','cdl-practice']]
 ].map(([path,ids])=>[read(path),ids]));
 const publicStyles=(document,id)=>document.replace(/<style>[\s\S]*?<\/style>/,()=>'<style>\n'+stylesheetParts.filter(part=>!componentStyles.has(part)||componentStyles.get(part).includes(id)).join('')+'</style>');
 const publicScript=[read('src/core/storage.js'),read('shared/reading.js'),read('src/components/public-navigation.js')].join('\n');
 const homepageScript=publicScript+'\n'+read('src/components/home-layout.js');
 const homepage=shellDocument.replace(/(<main id="app" tabindex="-1">)[\s\S]*?(?=<div class="wrap page" id="image-credits")/,(_,open)=>open+shellDocument.slice(shellDocument.indexOf('<div id="home">'),shellDocument.indexOf('<div class="wrap page" id="image-credits"'))).replace(/<div class="wrap page" id="image-credits"[\s\S]*?<\/main>/,'</main>').replace(/<script>[\s\S]*?<\/script>/,()=>'<script>\n'+homepageScript+'\n</script>').replace('<body>','<body data-isolated-public data-page="public">');
 writeFileSync('generated/public/home.html',publicStyles(homepage,'home'));
 const groundScript=[
  scriptParts.slice(0,scriptParts.findIndex(part=>part.includes("function courseAwards"))).join(''),
  scriptParts.find(part=>part.includes('const courseRoutes=')),
  read('src/core/bookmark.js'),read('ground/orders.js'),read('shared/exam.js'),read('src/components/assessment.js'),
  read('ground/navigation.js'),read('src/components/workspace.js'),
  read('src/components/ground-router.js')
 ].join('\n');
 const groundDocument=shellDocument
  .replace(/(<main id="app" tabindex="-1">)[\s\S]*?(<div class="wrap" id="ground" hidden>)/,(_,open,ground)=>open+ground)
  .replace(/<script>[\s\S]*?<\/script>/,()=>'<script>\n'+groundScript+'\n</script>');
 writeFileSync('generated/public/ground.html',publicStyles(groundDocument,'ground'));

 for(const id of ['cdl-exams','course-guide','contact','employers','accessibility','faq','image-credits','air','sea','cdl-prep','cdl-practice','forklift']){
  const [,name,body]=pages.find(page=>page[0]===id);
  const guestScript=id==='cdl-exams'?[read('src/components/cdl-engine.js'),read('src/components/cdl-exams.js').replace('/* EASY_BANK */ []',()=>read('courses/cdl/easy.json')),'window.startGuestCdlExam();'].join('\n'):'';
  const document=shellDocument
   .replace(/(<main id="app" tabindex="-1">)[\s\S]*?(<\/main>)/,(_,open,close)=>open+'<div class="wrap page" id="'+id+'"><h1>'+name+'</h1>'+body+'</div>'+close)
   .replace(/<script>[\s\S]*?<\/script>/,()=>'<script>\n'+publicScript+'\n'+(id==='course-guide'?read('src/components/course-filter.js'):'')+'\n'+guestScript+'\n</script>')
   .replace('<body>','<body data-isolated-public data-page="public">');
  writeFileSync('generated/public/'+id+'.html',publicStyles(document,id));
 }
}
