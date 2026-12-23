import {photos} from './src/components/photos.mjs';
import {home} from './src/components/home.mjs';
import {catalog,routes,courseDetails} from './src/components/catalog.mjs';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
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
const revision=createHash('sha256').update([read('courses/ground/curriculum.json'),...lessonSources].join('\n')).digest('hex').slice(0,16);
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
for(const route of allRoutes){const id=curriculum.headings[route];const matches=articles.filter(a=>a.includes('id="'+id+'"'));if(matches.length!==1)throw Error('Invalid article '+route);const article=matches[0];titles[route]=article.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)[1];fragments[route]=article;}
if(articles.length!==allRoutes.length)throw Error('Article count mismatch');
if(!offline){mkdirSync('generated/pages',{recursive:true});for(const route of allRoutes)writeFileSync('generated/pages/'+route+'.html',fragments[route]);}
const email = process.env.CONTACT_EMAIL?.trim();
if (email && !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) throw Error('Invalid CONTACT_EMAIL');
const icon = (path, size=22) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const mark=read('shared/mark.svg').trim()
const brand = `<a class="brand" href="#home">${mark}<span>Hazmat Courses <small>Hazardous Materials Training</small></span></a>`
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
const subjects={
title51check:["What is a package?","Does every authorized package require a UN mark?","Who must ensure proper preparation?"],
title52check:["Why check gasket compatibility?","What is ullage?","Which closure instructions apply?"],
title53check:["A 200 L liquid drum is generally what?","Bottles secured in an outer box are what?","Can an overpack replace required individual packaging?"],
title54check:["What does 4G identify?","Which level covers PG I?","What does S indicate in applicable marks?"],
title55check:["Where is nonbulk packaging referenced?","Which level is insufficient for PG II?","Does X alone authorize packaging?"],
title56check:["A package leaks. What next?","Can a clean used drum automatically be reused?","What follows successful packaging review?"],
module5assessment:["A warehouse buys a UN-marked drum. What must still be checked?","A material is authorized in non-specification packaging. Must it always have a UN specification mark?","A solvent attacks the proposed liner. What should happen?","A liquid expands in heat. Which requirement matters?","A pallet consolidates compliant packages. What is it?","A 500 L liquid receptacle is generally what by capacity?","A mark reads 1A1. What does it identify?","A PG I material requires UN performance packaging. Which level meets that performance?","An acetone entry refers to §173.202. What should you do?","A Y-rated drum is proposed for PG II. What is the next step?","A replacement gasket is not specified in the instructions. What should you do?","A used drum shows corrosion. What is appropriate?"],
title41check:["What is the HMT used for?","What should you check after searching UN1090?","Does a table row alone authorize shipment?"],
title42check:["What determines the proper shipping name?","What does n.o.s. mean?","What does G indicate?"],
title43check:["Which column gives the ID number?","Which type is used for proper shipping names?","Which packing group matches verified acetone?"],
title44check:["Which column references nonbulk packaging?","Where are special provision codes explained?","Does 9A include passenger-carrying rail cars?"],
title45check:["What does IB2 concern?","What must you do before claiming an exception?","What if 8B says None?"],
title46check:["Which is acetone's nonbulk reference?","A generic G entry lacks technical names. What next?","A draft acetone record says PG III. What next?"],
module4assessment:["A clerk has verified classification but needs packaging references. Where should research begin?","Two rows share a name but have different packing groups. Which should be used?","A blend has an appropriate narrower generic description. Should the clerk choose a broad n.o.s. entry instead?","A G entry is selected. What additional information must be reviewed?","An entry is marked A and the material is a hazardous waste. Is highway exemption automatic?","A table description contains italic alternatives. What determines the proper shipping name?","Column 6 lists two label codes. What does the second generally indicate?","A highway shipment is later loaded on a vessel. What should the shipper do?","An IBC is proposed and the entry lists IB2. What should happen?","A packaging reference is 202. What does it mean?","The acetone record lists UN1090 and PG III. What is the discrepancy?","After locating a matching row, can the clerk release the shipment immediately?"],
title31check:["What establishes classification?","What do class numbers identify?","An SDS covers a different formulation. What next?"],
title32check:["Which division covers flammable gases?","What does flash point concern?","Does a small explosive article automatically qualify as 1.4?"],
title33check:["Which division concerns dangerous-when-wet materials?","What can an oxidizer do?","Which division covers organic peroxides?"],
title34check:["Which division addresses infectious substances?","Does detectable radioactivity alone establish Class 7?","Does Class 9 mean harmless?"],
title35check:["How is primary hazard determined?","Which packing group indicates great danger where assigned?","Does every class use packing groups?"],
title36check:["A formulation changes. What should you do?","A returned laptop has a swollen battery. What next?","Is class alone enough to select packaging?"],
module3assessment:["A supplier sends an SDS for CL-310A, but the order is CL-310B. What should the clerk do?","A colleague says Class 9 is always less dangerous than Class 3. Which response is correct?","An approved cylinder record shows Division 2.1. What hazard does it identify?","A confirmed Class 3 liquid has flash point 25°C and initial boiling point 90°C. Under ordinary table criteria, with no special rule, which packing group applies?","A supplier's verified record shows Division 4.3. Which concern distinguishes it?","An approved Division 5.1 material is stored near combustible stock. What property is relevant?","A specimen arrives without a verified infectious substance classification. What is appropriate?","A device contains a radioactive source. What evidence is relevant to Class 7 classification?","An approved record lists Class 3 with subsidiary Class 8. What should the clerk do?","A verified entry does not assign a packing group. What should the clerk do?","A new formulation has the same trade name as the old one. What is the correct action?","A laptop return has a swollen battery. What is the appropriate next step?"],
 title23check:['Pre-transportation functions','Intrastate transportation','Hazmat employee duties'],
 title24check:['Employer responsibility','Recurrent training','Initial training supervision'],
 module2assessment:['Definitions','PHMSA','Highway carriage','Regulatory citations','Current regulations','Pre-transportation functions','Regulated responsibilities','Intrastate transportation','Function-specific training','Recurrent training','Initial training','Training records'],
 title226:["Highway carriage requirements","Reading regulatory citations","Using current regulatory text"],
 title215:['Location of the HMR','PHMSA regulatory authority','Pre-transportation functions'],
 title1check:['Federal hazardous material definition','Intrastate shipments','Packaging effectiveness during transportation','Uncertain classification'],
 title2check:['Packaging and risk','Multiple hazards','Leaking packages'],
 title3check:['Batteries in devices','Safety data sheets and classification','Product identification'],
 module1assessment:['Transportation classification','Intrastate shipments','Pre-transportation functions','Packaging and risk','Uncertain classification','Batteries in devices','Highway package securement','Employee training responsibilities']
}
const preparationSources=Object.entries(fragments).filter(([,html])=>html.includes('data-correct=')).map(([route,html])=>{
 const id=html.match(/<form id="([^"]+)"/)?.[1]||html.match(/aria-labelledby="([^"]+)"/)[1]
 const key=Array.from(html.matchAll(/<fieldset data-correct="(\d+)"/g),match=>match[1])
 const topics=subjects[id]??key.map((_,i)=>titles[route]+' · Question '+(i+1))
 if(topics?.length!==key.length)throw Error('Check preparation subjects for '+id)
 return {id,key,topics,route}
})
const eye=icon('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z');
const field=(id,label,type='text',auto='off',extra='')=>`<div class="account-field"><label for="${id}">${label}</label><input id="${id}" type="${type}" autocomplete="${auto}" required ${extra}></div>`;
const password=(id,label,register=false)=>`<div class="account-field"><label for="${id}">${label}</label><div class="password-field"><input id="${id}" type="password" autocomplete="${register?'new-password':'current-password'}" required ${register?'minlength="8" maxlength="128" aria-describedby="'+id+'-hint"':''}><button type="button" data-password="${id}" aria-label="Show password" aria-pressed="false">${eye}</button></div><div class="password-feedback" id="${id}-hint" data-password-feedback="${id}"${id.endsWith('-login-pw')?' hidden':''}>${id.endsWith('-confirm-pw')?'<small data-password-match aria-live="polite"></small>':'<div class="password-strength"><small>Password strength: <strong data-strength-label>Not entered</strong></small><meter min="0" max="5" value="0" aria-label="Estimated password strength"></meter></div>'+ (register?'<ul class="password-rules"><li data-rule="length">8–128 characters</li><li data-rule="upper">An uppercase letter</li><li data-rule="lower">A lowercase letter</li><li data-rule="number">A number</li><li data-rule="special">A special character</li></ul>':'')}</div></div>`;
const accountPages=['student','employer'].flatMap(role=>{
 const title=role==='student'?'Student':'Employer';
 const form=(body,button)=>`<form class="account-form" data-preview-form${button==='Sign in'?' novalidate data-demo-login="'+role+'"':''}>${body}<button class="action" type="submit">${button}</button><p role="status" class="form-status"></p></form>`;
 const shell=(heading,desc,body,links)=>`<section class="account-shell"><div class="account-panel"><h1>${heading}</h1><p>${desc}</p>${body}<div class="account-links">${links}</div></div></section>`;
 return [
 [role+'-login',title+' sign in',shell(title+' sign in','',form(field(role+'-login-id','Email','email','username').replace(/<\/div>$/,`<a class="field-help" href="#${role}-forgot-username">Forgot email?</a></div>`)+password(role+'-login-pw','Password').replace(/<\/div>$/,`<a class="field-help" href="#${role}-forgot-password">Forgot password?</a></div>`),'Sign in'),`<p>New here? <a href="#${role}-register">Create an account</a></p>`)],
 [role+'-register','Create '+role+' account',shell('Create your account','',form(field(role+'-first','First name','text','given-name')+field(role+'-last','Last name','text','family-name')+(role==='employer'?field(role+'-company','Company name','text','organization'):'')+field(role+'-email','Email address','email','email')+field(role+'-username','Username','text','username')+password(role+'-new-pw','Password',true)+password(role+'-confirm-pw','Confirm password',true),'Create account'),`<p>Already registered? <a href="#${role}-login">Sign in</a></p>`)],
 [role+'-forgot-password','Reset password',shell('Forgot your password?','Enter your account email or username to request a reset link when recovery becomes available.',form(field(role+'-reset-id','Email or username','text','username'),'Request reset link'),`<a href="#${role}-login">Back to sign in</a>`)],
 [role+'-forgot-username','Recover account',shell('Find your account','Enter your recovery email or contact support if you no longer have access.',form(field(role+'-recovery-email','Recovery email','email','email'),'Request account recovery'),`<a href="#contact">Contact support</a><a href="#${role}-login">Back to sign in</a>`)]
 ];
});
const onboardingOffers={
 ground:{price:249,description:'Learn U.S. DOT hazardous materials shipping requirements, including classification, packaging, markings, labels, placards, shipping papers and safety responsibilities.'},
 air:{price:229,description:'Learn dangerous goods shipping by air, including classification, packing instructions, quantity limits, labeling and transport documentation.'},
 sea:{price:249,description:'Learn packaged dangerous goods shipping by sea, including marine pollutants, packaging, declarations, stowage and segregation.'},
 'cdl-prep':{price:19,description:'Prepare for the CDL hazmat knowledge exam with focused lessons on placards, shipping papers, driver responsibilities and emergency procedures. Study aid only; not ELDT.'},
 forklift:{price:29,description:'Learn forklift inspections, load stability, capacity and safe operation around pedestrians. Practical training and workplace evaluation are also required.'}
};
const onboardingCourses=catalog.filter(c=>c.id!=='cdl-practice').map(c=>({...c,...onboardingOffers[c.id]}));
const hazmatBundle={ids:['ground','air','sea'],price:599};
const hazmatBundleRegular=hazmatBundle.ids.reduce((sum,id)=>sum+onboardingOffers[id].price,0);
const onboardingSteps=step=>`<ol class="onboarding-steps" aria-label="Enrollment steps"><li>1. Account</li><li ${step===2?'aria-current="step"':''}>2. Courses</li><li ${step===3?'aria-current="step"':''}>3. Checkout</li></ol>`;
const onboarding=`<section class="onboarding-shell">${onboardingSteps(2)}<h1>Choose your training</h1><p class="onboarding-intro">Select the courses you are interested in. You can always enroll later from your dashboard.</p><fieldset class="onboarding-list"><legend class="onboarding-legend">Available training</legend><div class="onboarding-box" id="onboarding-bundle" data-bundle-price="${hazmatBundle.price}" data-bundle-courses="${hazmatBundle.ids.join(',')}"><span class="onboarding-bundle-kicker">Complete training · Best value</span><h2>Hazmat Complete Training Bundle</h2><p class="onboarding-bundle-modes">49 CFR · IATA / ICAO · IMDG</p><div class="onboarding-bundle-pricing"><strong>&#36;${hazmatBundle.price}</strong><s>&#36;${hazmatBundleRegular}</s><span>Save &#36;${hazmatBundleRegular-hazmatBundle.price}</span></div><small>Discount applies automatically when all three courses are selected.</small></div>${onboardingCourses.map(c=>`<label class="onboarding-course" data-course-kind="${c.id}"><input type="checkbox" value="${c.id}" data-onboarding-course data-course-price="${c.price}"><span class="onboarding-icon">${icon(c.symbol,32)}</span><span class="onboarding-course-copy"><span class="onboarding-mode">${c.mode}</span><strong>${c.name}</strong><small>${c.description}</small></span><span class="onboarding-status"><strong>Price: &#36;${c.price}</strong></span></label>`).join('')}</fieldset><div class="onboarding-actions"><a href="#student-dashboard" data-onboarding-skip>Skip for now</a><div><p id="onboarding-count" aria-live="polite">0 courses selected</p><button class="action" type="button" id="onboarding-next" disabled>Proceed to checkout</button></div></div></section>`;
const checkout=`<section class="onboarding-shell">${onboardingSteps(3)}<h1>Checkout</h1><p class="onboarding-intro">Review your selected training before purchasing.</p><div class="onboarding-checkout"><section class="onboarding-box"><h2>Payment</h2><p>Secure payment processing will be provided by Stripe.</p><p class="preview-notice">Checkout is not yet available. No payment information is collected.</p></section><section class="onboarding-box"><h2>Order summary</h2><div id="onboarding-order"></div><p id="onboarding-announcement" class="onboarding-sr-only" role="status"></p><p id="onboarding-discount" hidden><strong>Bundle discount:</strong> <span id="onboarding-discount-amount"></span></p><p><strong>Total:</strong> <span id="onboarding-total">$0.00</span></p><button class="action" disabled>Complete purchase</button></section></div><div class="onboarding-actions"><a id="onboarding-back" href="#student-onboarding">Back to course selection</a><a href="#student-dashboard" data-onboarding-skip>Skip for now</a></div></section>`;
const dashboard=navIcons(read('src/components/dashboard.html').replace('__DASHBOARD_PHOTO__',()=>asset('warehouse.jpg','image/jpeg')));
const certificate=read('src/templates/certificate.html').replace('__CERTIFICATE_SEAL_PATH__',()=>Array.from({length:64},(_,i)=>{const a=i*Math.PI/32,r=i%2===0?54:49;return (i===0?'M':'L')+(Math.cos(a)*r)+','+(Math.sin(a)*r)}).join(' ')+'Z');

const pages = [
 ['image-credits','Image credits',`<small>Photography: ${Object.entries(photos).map(([name,id])=>`<a href="https://www.pexels.com/photo/${id}/">${name}</a>`).join(' · ')}. Stock photography: <a href="https://www.pexels.com/license/">Pexels license</a></small>`],
 ['accessibility','Accessibility',read('shared/reading.html').replace('<details id="displayOptions">','<div id="displayOptions">').replace(/<summary>[\s\S]*?<\/summary>/,'').replace('</details>','</div>')],
 ['course-guide','Find my course',courseGuide(catalog.map(c=>c.id==='ground'?{...c,target:curriculum.groups[0].pages[0]}:c),icon,asset)],
 ['cdl-exams','CDL Hazmat Practice Exams',read('src/components/cdl-exams.html')],
 ['team','Employer Dashboard',read('src/components/employer.html').replace('<!--LOCAL-->',read('src/components/team.html'))],
 ['module-record','Module practice records','<div id="localRecord"></div><a href="#student-dashboard">Back to My learning</a>'],
 ...accountPages,
 ['student-onboarding','Choose your training',onboarding],
 ['student-checkout','Checkout',checkout],
 ['student-dashboard','My learning',dashboard],
 ['student-certificate','Training record',certificate],
 ['contact','Contact',email?`<p>For questions about training or course availability, email us.</p><a class="action" href="mailto:${email}">${email}</a>`:'<p>No public support address is configured yet. If your employer assigned the course, contact your training coordinator.</p>'],
 ['account','Create account',`<p class="account-choice-intro">Choose a student account to manage your own training, or an employer account to manage training for your team.</p>
 <div class="account-choice">
 <section class="account-option" aria-labelledby="student-choice-title">
 ${icon(symbols['student-dashboard'],42)}
 <h2 id="student-choice-title">Student</h2>
 <p>Take courses, track your progress and access your training records and certificates.</p>
 <a class="action" href="#student-register">Create student account</a>
 <p class="account-existing">Already registered? <a href="#student-login">Sign in</a></p>
 </section>
 <section class="account-option" aria-labelledby="employer-choice-title">
 ${icon(symbols.team,42)}
 <h2 id="employer-choice-title">Employer</h2>
 <p>Purchase and assign training, monitor employee progress and manage training records.</p>
 <a class="action" href="#employer-register">Create employer account</a>
 <p class="account-existing">Already registered? <a href="#employer-login">Sign in</a></p>
 </section>
 </div>`],
 ['employers','Training for teams',read('src/components/employers.html')],
 ...catalog.filter(c=>c.id!=='ground').map(c=>[c.target,c.name,courseDetails(c,asset,curriculum,previewSummary)])
];
writeFileSync(offline?'Course.offline.html':'Course.html', `<!doctype html>
<html lang="en">
<head>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(mark)}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hazmat Courses | Online Hazmat, CDL and Forklift Training</title>
<meta name="description" content="Explore DOT 49 CFR hazardous materials education, planned IATA and IMDG training, CDL hazmat exam preparation and forklift operator theory.">
<style>
/* ${read('media/Inter-LICENSE.txt')} */${read('shared/reading.css')}${read('shared/public.css')}
${read('ground/style.css')}${read('ground/navigation.css')}
.conditions{background-image:url(${asset('conditions.png')})}
.orders{background-image:url(${asset('orders.png')})}
.product{background-image:url(${asset('forms.png')})}
${read('shared/programs.css')}${read('shared/navigation.css')}
${read('shared/pathways.css')}
${read('shared/employer.css')}
${read('shared/accounts.css')}${read('shared/onboarding.css')}${read('shared/student.css')}${read('shared/certificate.css')}${read('shared/workspace.css')}${read('shared/identity.css')}@font-face{font-family:Inter;src:url(${asset('inter.woff2','font/woff2')}) format('woff2');font-weight:100 900;font-display:swap}
${read('shared/home.css')}${read('shared/modernization.css')}${read('shared/cdl-exams.css')}</style>
</head>
<body>
<a class="skip" href="#app">Skip to main content</a>
<div id="storageWarning" role="status"></div>
<header><div class="wrap"><div class="bar shell">${brand}<button id="siteMenu" aria-expanded="false" aria-controls="siteLinks">Menu</button>
${navIcons('<nav id="siteLinks" aria-label="Main"><a href="#course-guide">Courses</a><a href="#employers">For employers</a><a data-portal="employer" href="#employer-login">Employer Sign In</a><a data-portal="student" class="student-link" href="#student-login">My learning</a><a data-student-nav hidden href="#student-dashboard">Overview</a><a data-student-nav hidden href="#student-courses">My Courses</a><a data-student-nav hidden href="#student-progress">Learning Progress</a><a data-student-nav hidden href="#student-records">Training Records</a><a data-student-nav hidden href="#student-browse">Browse Courses</a><a data-student-nav hidden href="#student-signout">Sign out</a></nav>')}
</div></div></header>
<main id="app" tabindex="-1">
<div id="home">
${home(icon,asset,curriculum.groups[0].pages[0])}
<div class="wrap references"><details><summary>Regulatory and training references</summary><div class="regulatory-grid"><div><h3>DOT / PHMSA</h3><p>U.S. hazardous materials regulations in 49 CFR address classification, packaging, communication and training for covered transportation functions.</p><a href="https://www.phmsa.dot.gov/training/hazmat">Official PHMSA resources</a></div><div><h3>ICAO and IATA</h3><p>International air transport requirements address dangerous goods acceptance, preparation and carriage by air.</p></div><div><h3>IMO / IMDG</h3><p>The IMDG Code addresses packaged dangerous goods carried by sea, including documentation, stowage and segregation.</p></div><div><h3>FMCSA</h3><p>Commercial driver licensing and entry-level driver training requirements apply to qualifying first-time hazmat endorsement applicants.</p><a href="https://tpr.fmcsa.dot.gov/">Training Provider Registry</a></div><div><h3>OSHA</h3><p>Powered industrial truck operator training includes formal instruction, practical training and workplace evaluation.</p><a href="https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.178">Official forklift standard</a></div></div></details></div>
<section class="wrap public-faq"><h2>Frequently asked questions</h2><details open><summary>Which hazmat training course do I need?</summary><p>Choose training that matches your shipping methods and job responsibilities: DOT / 49 CFR for U.S. ground transportation, IATA / ICAO for air shipments, and IMDG for ocean shipments. If you ship by multiple modes, you may need more than one course. Your employer determines the training appropriate to your duties. <a href="#course-guide">Explore our course catalog.</a></p></details><details open><summary>Will this training meet my employer's requirements, and will I receive a certificate?</summary><p>Required hazmat training depends on your job functions. Under <a href="https://www.phmsa.dot.gov/training/hazmat/training-requirements-industry">U.S. DOT requirements</a>, employers must ensure employees are appropriately trained, tested and certified. Our currently available 49 CFR lessons are a training preview, not a complete certification program. Employers may need to provide additional job-specific instruction.</p></details><details open><summary>Can I complete training online at my own pace?</summary><p>Yes. Work through the available lessons and practice assessments at your own pace, without attending a scheduled classroom session. Progress in the current preview is saved in your browser. <a href="#${curriculum.groups[0].pages[0]}">Explore the 49 CFR training preview.</a></p></details><details><summary>How long does training take, and how long will I have access?</summary><p>Completion time depends on the course, your experience and your pace. Final course durations and paid access periods will be published in the course catalog before enrollment opens.</p></details><details><summary>How much does training cost? Can I purchase multiple courses?</summary><p>Explore the available 49 CFR lessons and CDL practice exams free of charge. Paid course pricing and multi-course purchase options will be published before paid enrollment opens. <a href="#course-guide">Browse courses.</a></p></details><details><summary>Can my company train multiple employees and track their progress?</summary><p>Our employer portal is designed for team training and progress tracking. Live employee enrollment and account-based tracking are still in development. <a href="#employers">Explore employer training</a> or <a href="#contact">contact us</a> about your team's needs.</p></details><details><summary>How often do I need to renew my hazmat training?</summary><p>U.S. DOT requires recurrent hazmat employee training at least every three years under 49 CFR 172.704(c)(2). Air transport requirements generally call for recurrent training within 24 months. Changes to job functions or applicable regulations can require earlier training.</p></details><details><summary>Can I try the training before purchasing?</summary><p>Yes. Explore the <a href="#${curriculum.groups[0].pages[0]}">49 CFR training preview</a> or take a <a href="#cdl-exams">free five-question CDL Hazmat practice exam</a> without purchasing a course.</p></details><details><summary>Will CDL Hazmat practice exams qualify me for my endorsement?</summary><p>Our practice exams help you prepare for the state knowledge test. They do not replace required entry-level driver training (ELDT), the state test or other endorsement requirements.</p></details><details><summary>Can I complete forklift certification entirely online?</summary><p>Online theory can support forklift training, but OSHA also requires practical training and workplace performance evaluation by a qualified person.</p></details><details><summary>What if I need help choosing a course?</summary><p>Tell us about your job duties, shipping methods or employee training needs through our <a href="#contact">contact page</a>. We can help you identify the relevant training options.</p></details></section>
</div>
${pages.map(([id,name,body])=>`<div class="wrap page" id="${id}" hidden>${(accountPages.some(p=>p[0]===id)||['student-dashboard','student-onboarding','student-checkout'].includes(id))?'':`<h1>${name}</h1>`}${body}</div>`).join('')}
<div class="wrap" id="ground" hidden><div class="course-rail"><div class="course-toolbar"><span class="course-rail-title">Course navigation</span><button id="courseMenu" type="button" aria-label="Toggle course navigation" aria-expanded="false" aria-controls="courseSidebar" hidden>☰</button></div><aside id="courseSidebar" aria-label="Course navigation" hidden></aside></div>${offline?allRoutes.map(route=>`<template id="fragment-${route}">${fragments[route]}</template>`).join(''):''}</div>
</main>
<footer class="site-footer"><div class="wrap"><div class="footer-main shell"><div class="footer-brand"><a class="footer-wordmark" href="#home">${mark}Hazmat Courses</a><p>Practical transportation safety education for individuals and teams.</p></div>
<nav aria-label="Footer learning"><h2>Learning</h2>
<a data-portal="student" href="#student-login">My learning</a><a href="#course-guide">All courses</a></nav>
<nav aria-label="Footer support"><h2>Employers &amp; support</h2>
<a href="#employers">Training for employers</a><a href="#contact">Contact</a></nav>
</div><div class="footer-bottom shell"><span>© 2026 Hazmat Courses</span><div class="footer-utilities"><a class="footer-accessibility" href="#accessibility">Accessibility</a><a class="footer-accessibility" href="#image-credits">Image credits</a></div></div></div></footer>
<script>
${read('src/core/storage.js')}
${read('shared/reading.js')}
const curriculum=${JSON.stringify(curriculum)};
const trainingCatalog=${JSON.stringify(routes.map(([id,name,,availability])=>({id,name,availability})))};

const courseRevision=${JSON.stringify(revision)};
${read('src/core/learners.js')}
${read('src/core/awards.js')}
const courseRoutes=curriculum.groups.flatMap(group=>group.pages);
const pagesByRoute=new Map();
const pageTitles=${JSON.stringify(titles)};
async function loadPage(route){
 if(pagesByRoute.has(route))return pagesByRoute.get(route);
 const template=document.getElementById('fragment-'+route);
 let page;
 if(template)page=template.content.firstElementChild.cloneNode(true);
 else{const response=await fetch('/pages/'+courseRevision+'/'+route+'.html');if(!response.ok){
 if(response.status===404){
  const current=await fetch('/course-revision',{cache:'no-store'});
  if(current.ok&&(await current.text()).trim()!==courseRevision){
   const key='course-refresh-'+courseRevision;
   let attempted=true;
   try{attempted=sessionStorage.getItem(key)==='1';if(!attempted)sessionStorage.setItem(key,'1')}catch{}
   if(!attempted){location.reload();return new Promise(()=>{});}
  }
 }
 throw Error('Lesson unavailable');
}const fragment=document.createElement('template');fragment.innerHTML=await response.text();page=fragment.content.firstElementChild;}
 if(page?.tagName!=='ARTICLE'||page.getAttribute('aria-labelledby')!==curriculum.headings[route])throw Error('Invalid lesson fragment');
 if(pagesByRoute.has(route))return pagesByRoute.get(route);
 page.dataset.route=route;pagesByRoute.set(route,page);return page;
}
${read('src/core/bookmark.js')}
${read('ground/orders.js')}

const preparationSources=${JSON.stringify(preparationSources)};
${read('src/components/preparation.js')}
${read('shared/exam.js')}
${read('src/components/assessment.js')}

${read('ground/navigation.js')}
${read('src/components/workspace.js')}
${read('src/components/contacts.js')}
${read('src/components/local-employer.js')}
${read('src/components/navigation.js')}
${read('src/components/employer.js')}
${read('src/components/final.js')}
${read('src/components/cdl-engine.js')}
${read('src/components/cdl-exams.js').replace('/* EASY_BANK */ []',()=>read('courses/cdl/easy.json')).replace('/* MEDIUM_BANK */ []',()=>read('courses/cdl/medium.json')).replace('/* DIFFICULT_BANK */ []',()=>read('courses/cdl/difficult.json'))}
${read('src/core/router.js')}
${read('src/components/course-filter.js')}

function updatePasswordFeedback(form){
 const first=form.querySelector('[id$="-new-pw"]');
 for(const panel of form.querySelectorAll('[data-password-feedback]')){
  const input=document.getElementById(panel.dataset.passwordFeedback),value=input.value;
  const match=panel.querySelector('[data-password-match]');
  if(match){const same=!!value&&value===first?.value;match.textContent=value?(same?'Passwords match':'Passwords do not match'):'';match.dataset.valid=String(same);input.setCustomValidity(value&&!same?'Passwords do not match.':'');continue;}
  const rules={length:value.length>=8&&value.length<=128,upper:/[A-Z]/.test(value),lower:/[a-z]/.test(value),number:/[0-9]/.test(value),special:/[^A-Za-z0-9\\s]/.test(value)};
  const score=Object.values(rules).filter(Boolean).length;
  const estimate=value?Math.min(score,value.length<8?1:value.length<12?3:5):0;
  const meter=panel.querySelector('meter');meter.value=estimate;meter.dataset.level=estimate===0?'empty':estimate<=2?'weak':estimate===3?'fair':estimate===4?'good':'strong';
  panel.querySelector('[data-strength-label]').textContent=['Not entered','Weak','Weak','Fair','Good','Strong'][estimate];
  for(const item of panel.querySelectorAll('[data-rule]'))item.dataset.met=String(rules[item.dataset.rule]);
  if(input===first)input.setCustomValidity(value&&score<5?'Meet all password requirements.':'');
 }
}
${read('src/components/onboarding.js')}
document.addEventListener('input',event=>{const form=event.target.closest('.account-form');if(form&&event.target.matches('[id$="-pw"]'))updatePasswordFeedback(form);});
document.addEventListener('reset',event=>{if(event.target.matches('.account-form'))queueMicrotask(()=>updatePasswordFeedback(event.target));});
document.addEventListener('click',event=>{const toggle=event.target.closest('[data-password]');if(toggle){const input=document.getElementById(toggle.dataset.password);const show=input.type==='password';input.type=show?'text':'password';toggle.setAttribute('aria-pressed',String(show));toggle.setAttribute('aria-label',show?'Hide password':'Show password');}if(event.target.closest('[data-print-record]'))window.print();});document.addEventListener('submit',event=>{const form=event.target;if(!form.matches('[data-preview-form]'))return;event.preventDefault();if(form.hasAttribute('data-demo-login')){form.reset();form.querySelectorAll('[data-password]').forEach(button=>{document.getElementById(button.dataset.password).type='password';button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','Show password');});demoPortalSessions.add(form.dataset.demoLogin);location.hash=form.dataset.demoLogin==='employer'?'team':'student-dashboard';return;}updatePasswordFeedback(form);if(!form.reportValidity())return;const first=form.querySelector('[id$="-new-pw"]'),confirm=form.querySelector('[id$="-confirm-pw"]');if(first&&confirm&&first.value!==confirm.value){form.querySelector('.form-status').textContent='Passwords do not match.';confirm.focus();return;}if(first&&form.closest('#student-register')){form.reset();demoPortalSessions.add('student');location.hash='student-onboarding';return;}form.reset();form.querySelector('.form-status').textContent='Account services are unavailable. No information was sent or saved.';});
</script>
</body>
</html>`);
