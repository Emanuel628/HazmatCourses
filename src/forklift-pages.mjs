import {readdirSync,readFileSync} from 'node:fs';

const base='/courses/forklift/learn';
const root=new URL('../courses/forklift/',import.meta.url);
const lessonStyles=readFileSync(new URL('../shared/ground-interior.css',import.meta.url),'utf8');
const titles={"1.1":"Why Forklift Training Matters","1.2":"OSHA Training and Certification Requirements","1.3":"Refresher Training and Periodic Evaluations","1.4":"Module 1 Review and Assessment","2.1":"Types and Classifications of Powered Industrial Trucks","2.2":"Differences Between Forklifts and Automobiles","2.3":"Forklift Components, Controls and Data Plates","2.4":"Forklift Stability and Load Capacity","2.5":"Engine and Motor Operation","2.6":"Forklift Attachments and Operating Limitations","2.7":"Manufacturer Instructions, Warnings and Precautions","2.8":"Module 2 Review and Assessment","3.1":"Inspection Requirements","3.2":"Motor-Off Inspections","3.3":"Operational Inspections","3.4":"Defects and Maintenance","3.5":"Module 3 Review and Assessment","4.1":"Safe Travel and Maneuvering","4.2":"Safe Load Handling","4.3":"Stacking, Unstacking and Elevated Load Placement","4.4":"Grades, Parking and Leaving the Truck","4.5":"Equipment-Specific Emergency Response","4.6":"Module 4 Review and Assessment","5.1":"Pedestrian Safety and Crushing Hazards","5.2":"Loading Docks, Trailers and Dockboards","5.3":"Hazardous Locations and Equipment Suitability","5.4":"Ramps, Inclines and Surface Conditions","5.5":"Ventilation, Exhaust and Carbon Monoxide","5.6":"Narrow Aisles, Restricted Spaces and Overhead Clearance","5.7":"Workplace Loads, Stacking and Changing Conditions","5.8":"Module 5 Review and Assessment","6.1":"Fueling Safety and Internal Combustion Forklifts","6.2":"LPG Cylinder Handling and Replacement","6.3":"Battery Charging and Electrical Safety","6.4":"Battery Handling, Replacement and Maintenance","6.5":"Module 6 Review and Assessment","7.1":"Comprehensive Course Review","7.2":"Final Knowledge Assessment","7.3":"Practical Evaluation and Employer Handoff","7.4":"Course Summary and Next Steps"};
export function forkliftPages(template){
 const entries=[];
 for(const module of readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()&&/^module-\d+$/.test(e.name)).sort((a,b)=>a.name.localeCompare(b.name))){
  for(const name of readdirSync(new URL(module.name+'/',root)).filter(n=>/^\d+\.\d+-\d+\.html$/.test(n)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))){
   const key=name.slice(0,-5),lesson=key.split('-')[0];
   entries.push({key,lesson,html:readFileSync(new URL(module.name+'/'+name,root),'utf8')});
  }
 }
 const pages=new Map();
 const url=e=>base+'/'+e.key;
 const groups=new Map();
 for(const entry of entries){
  const module=entry.lesson.split('.')[0];
  if(!groups.has(module))groups.set(module,new Map());
  const lessons=groups.get(module);
  if(!lessons.has(entry.lesson))lessons.set(entry.lesson,[]);
  lessons.get(entry.lesson).push(entry);
 }
 function sidebar(active){
  const activeModule=active?.lesson.split('.')[0]||groups.keys().next().value;
  const modules=[...groups].map(([module,lessons])=>{
   const lessonGroups=[...lessons].map(([lesson,pages])=>{
    const links=pages.map((page,index)=>`<a href="${url(page)}"${page===active?' aria-current="page"':''}>Page ${index+1} of ${pages.length}</a>`).join('');
    return `<details class="course-lesson"${lesson===active?.lesson?' open':''}><summary>${lesson} — ${titles[lesson]||'Lesson'}</summary>${links}</details>`;
   }).join('');
   return `<details class="course-module"${module===activeModule?' open':''}><summary>Module ${module}</summary>${lessonGroups}</details>`;
  }).join('');
  return `<div class="course-rail"><div class="course-toolbar"><span class="course-rail-title">Course navigation</span><button id="courseMenu" type="button" aria-label="Toggle course navigation" aria-expanded="true" aria-controls="courseSidebar" hidden>☰</button></div><nav id="courseSidebar" aria-label="Course navigation"><a href="/courses/forklift">Forklift Training</a><a href="${base}"${active?'':' aria-current="page"'}>Course contents</a>${modules}</nav></div>`;
 }
 function wrap(title,body,active){
  const content=body
   .replace(/(<h2>(What you will learn|Key takeaway)<\/h2>)((?:\s*<(p|ul|ol)>[\s\S]*?<\/\4>)+)/g,
    (_,heading,label,copy)=>`<section class="lesson-section ${label==='Key takeaway'?'lesson-takeaway':'lesson-objectives'}">${heading}${copy}</section>`)
   .replace(/<table\b/g,'<div class="scroll-table" role="region" aria-label="Lesson table" tabindex="0"><table')
   .replace(/<\/table>/g,'</table></div>');
  return template.replace(/<title>[^<]*<\/title>/,()=>'<title>'+title+' | Hazmat Courses</title>')
   .replace(/<link rel="canonical"[^>]*>/g,'')
   .replace('data-page="public"','data-page="lesson"')
   .replace('</head>',()=>'<style>'+lessonStyles+forkliftStyles+'</style></head>')
   .replace(/(<main id="app" tabindex="-1">)[\s\S]*?(<\/main>)/,(_,open,close)=>open+'<div class="wrap" id="forkliftCourse">'+sidebar(active)+content+'</div>'+close)
   .replace('</body>',()=>'<script>'+interaction+'</script></body>');
 }
 const lessons=[...new Set([...Object.keys(titles),...entries.map(e=>e.lesson)])].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const index=lessons.map(lesson=>{const first=entries.find(e=>e.lesson===lesson);return '<li>'+ (first?'<a href="'+url(first)+'">'+lesson+' — '+(titles[lesson]||lesson)+'</a>':lesson+' — '+titles[lesson]+' (not yet available)')+'</li>';}).join('');
 pages.set(base,wrap('Forklift Training — Course contents','<article><p class="kicker">Forklift Training</p><h1>Course contents</h1><div class="copy"><p>Available theory lessons are being released in stages. Practical training and workplace evaluation are also required. This course does not yet issue completion certificates.</p>'+(entries.length?'<a class="action" href="'+url(entries[0])+'">Start training</a>':'')+'<h2>Available lessons</h2><ol>'+index+'</ol></div></article>'));
 entries.forEach((entry,i)=>{
  const previous=entries[i-1],next=entries[i+1];
  const link=(e,label)=>e?'<a href="'+url(e)+'">'+label+'</a>':'<a href="'+base+'">Course contents</a>';
  const lessonPages=groups.get(entry.lesson.split('.')[0]).get(entry.lesson);
  const navigation='<nav aria-label="Lesson pages">'+link(previous,previous?.lesson===entry.lesson?'← Previous Page':'← Previous available lesson')+'<span>Page '+(lessonPages.indexOf(entry)+1)+' of '+lessonPages.length+'</span>'+link(next,next?.lesson===entry.lesson?'Next Page →':'Next available lesson →')+'</nav>';
  const body=entry.html.replace(/<nav aria-label="Lesson pages">[\s\S]*?<\/nav>/,()=>navigation);
  pages.set(url(entry),wrap('Forklift Lesson '+entry.lesson,body,entry));
 });
 return pages;
}

const forkliftStyles=`
#forkliftCourse #courseSidebar{display:block}
#forkliftCourse #courseSidebar[hidden]{display:none}
#forkliftCourse .course-rail:has(#courseMenu[hidden]) .course-rail-title{display:block;padding:.5rem}
#forkliftCourse nav[aria-label="Lesson pages"]{display:flex;align-items:center;gap:.625rem;flex-wrap:wrap}
#forkliftCourse #courseSidebar :is(a,summary){min-height:44px;padding-block:.65rem}
#forkliftCourse figure[data-photo-assignment] img{display:block;max-width:100%;height:auto;border-radius:.25rem}
#forkliftCourse .pick fieldset{min-inline-size:0}
#forkliftCourse .pick label{display:flex;align-items:baseline;gap:.55rem;padding:.45rem .5rem;min-height:44px}
#forkliftCourse :is(.ft-quiz,.pick) input{flex:none}
@media print{#forkliftCourse nav[aria-label="Lesson pages"]{display:none}}
`;

const interaction=String.raw`
{
 const button=document.getElementById('courseMenu');
 const sidebar=document.getElementById('courseSidebar');
 const desktop=matchMedia('(min-width:64rem)');
 function setCourseNavigation(open){
  if(!open&&sidebar.contains(document.activeElement))button.focus();
  sidebar.hidden=!open;
  button.setAttribute('aria-expanded',String(open));
 }
 button.hidden=false;
 setCourseNavigation(desktop.matches);
 button.addEventListener('click',()=>setCourseNavigation(sidebar.hidden));
 desktop.addEventListener('change',()=>setCourseNavigation(desktop.matches));
 document.querySelector('#forkliftCourse .course-rail').addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!event.defaultPrevented&&!sidebar.hidden){
   event.preventDefault();
   setCourseNavigation(false);
   button.focus();
  }
 });
}

const assignment=new URLSearchParams(location.search).get('assignment');
const assigned=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(assignment||'');
if(assigned){
 for(const link of document.querySelectorAll('#forkliftCourse a')){
  const to=new URL(link.href,location.href);
  if(to.origin===location.origin&&(to.pathname==='/courses/forklift/learn'||to.pathname.startsWith('/courses/forklift/learn/'))){
   to.searchParams.set('assignment',assignment);link.href=to.href;
  }
 }
}
for(const form of document.querySelectorAll('form.pick,form.ft-quiz')){
 const feedback=new Map([...form.querySelectorAll('.answer')].map(p=>[p,p.textContent]));
 let submission=null,saving=false;
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(form.matches('.pick')){
   const selected=form.querySelector('input:checked');if(!selected)return;
   const correct=selected.value===form.dataset.answer;
   const answer=form.querySelector('.answer');
   if(answer){answer.hidden=false;answer.setAttribute('role','status');const strong=answer.querySelector('strong');if(strong)strong.textContent=correct?'Correct!':'Incorrect.';else answer.textContent=(correct?'Correct. ':'Incorrect. ')+(feedback.get(answer)||'');}
   else form.querySelector('[role=status]').textContent=correct?'Correct.':'Incorrect. Correct answer: '+form.dataset.answer+'.';
   form.dispatchEvent(new Event('reviewed',{bubbles:true}));return;
  }
  const fields=[...form.querySelectorAll('fieldset[data-answer]')];
  const choices=fields.map(f=>[...f.querySelectorAll('input:checked')].map(x=>x.value).sort().join(''));
  const status=form.querySelector('[data-score]')||form.querySelector(':scope > [role=status]');
  if(choices.some(c=>!c)){status.textContent='Please answer every question.';fields[choices.findIndex(c=>!c)]?.querySelector('input')?.focus();return;}
  const version=form.dataset.finalAssessment==='true'?'forklift-final-v1':/^[1-6]$/.test(form.dataset.moduleAssessment||'')?'forklift-module-'+form.dataset.moduleAssessment+'-v1':null;
  if(assigned&&version&&version!=='forklift-final-v1'){
   if(saving)return;
   const button=form.querySelector('button[type=submit],button:not([type]),input[type=submit]');
   if(!submission||JSON.stringify(submission.answers)!==JSON.stringify(choices))submission={assignment,requestId:crypto.randomUUID(),version,answers:choices};
   saving=true;if(button)button.disabled=true;status.textContent='Saving assessment result…';
   try{
    const response=await fetch('/api/student/forklift-assessment-submit',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(submission)});
    if(!response.ok){status.textContent=response.status===401||response.status===403?'Sign in with an active forklift training assignment to save your result.':'Result could not be confirmed. Submit again to retry without duplicating the attempt.';return;}
    const result=await response.json();
    status.textContent=result.correct+' of '+result.total+' correct — '+(result.passed?'Passed':'Not passed')+'. Result saved.'+(result.criticalMissed.length?' Missed critical objectives: '+result.criticalMissed.join(', ')+'.':'')+(version==='forklift-final-v1'?' Practical training and workplace evaluation remain required.':'');
    submission=null;
   }catch{status.textContent='Result could not be confirmed. Submit again to retry without duplicating the attempt.';}
   finally{saving=false;if(button)button.disabled=false;}
   return;
  }
  let score=0;fields.forEach((f,i)=>{const ok=choices[i]===f.dataset.answer;score+=Number(ok);const p=f.querySelector('.answer,[role=status]');p.hidden=false;p.textContent=(ok?'Correct. ':'Incorrect. Correct answer: '+f.dataset.answer.split('').join(', ')+'. ')+(feedback.get(p)||'');});
  status.textContent=score+' of '+fields.length+' correct';
  if(form.dataset.finalAssessment==='true'){
   const required=Array.from({length:13},(_,i)=>'SC'+String(i+1).padStart(2,'0'));
   const critical=fields.filter(f=>f.hasAttribute('data-critical'));
   const valid=fields.length===40&&critical.length===13&&required.every(k=>critical.filter(f=>f.dataset.critical===k).length===1);
   const missed=fields.filter((f,i)=>f.hasAttribute('data-critical')&&choices[i]!==f.dataset.answer).map(f=>f.dataset.critical);
   status.textContent+=' — Practice only; not saved to a training record. '+(!valid?'Assessment configuration error.':score>=32&&!missed.length?'Passed final theory assessment. Practical training and workplace evaluation remain required.':'Review and retry. Minimum 32 of 40 and all 13 safety-critical objectives correct.')+(missed.length?' Missed critical objectives: '+missed.join(', '):'');
  }
  if(['1','2','3','4','5','6'].includes(form.dataset.moduleAssessment)){
   const expected={'1':['SC01'],'2':['SC02'],'3':['SC03'],'4':['SC04','SC05','SC06'],'5':['SC07','SC08','SC09','SC10','SC11'],'6':['SC12','SC13']}[form.dataset.moduleAssessment];
   const marked=fields.filter(f=>f.hasAttribute('data-critical'));
   const valid=fields.length===10&&marked.length===expected.length&&expected.every(k=>marked.filter(f=>f.dataset.critical===k).length===1);
   const critical=fields.every((f,i)=>!f.hasAttribute('data-critical')||choices[i]===f.dataset.answer);
   status.textContent+=' — Practice only; not saved to a training record. '+(!valid?'Assessment configuration error.':score>=8&&critical?'Passed this module knowledge assessment.':'Review and retry. At least 8 of 10 and '+(form.dataset.moduleAssessment==='1'?'the training safety question (1) must be correct.':form.dataset.moduleAssessment==='6'?'both safety-critical questions (1 and 6) must be correct.':form.dataset.moduleAssessment==='5'?'all five safety-critical questions (1–5) must be correct.':form.dataset.moduleAssessment==='4'?'all three safety-critical questions (3, 6 and 9) must be correct.':'the '+(form.dataset.moduleAssessment==='3'?'unsafe equipment':'capacity')+' safety question must be correct.'));
  }
 });
 form.addEventListener('reset',event=>{if(saving){event.preventDefault();return;}submission=null;for(const p of form.querySelectorAll('.answer,[role=status]')){if(feedback.has(p)){p.hidden=true;p.textContent=feedback.get(p);}else if(!p.contains(form.querySelector('.answer')))p.textContent='';}});
}
for(const el of document.querySelectorAll('[data-timeline]')){
 const descriptions=[el.querySelector('[data-description]').textContent,'Michael continues to operate safely.','Michael continues to operate safely.','The next performance evaluation is due by this date, assuming no intervening qualifying evaluation.'];
 el.querySelector('input').addEventListener('input',e=>{const i=Number(e.target.value);el.querySelector('[data-date]').textContent='January 15, '+(2027+i)+' — '+['Initial evaluation','Year one','Year two','Evaluation deadline'][i];el.querySelector('[data-description]').textContent=descriptions[i];});
}
for(const el of document.querySelectorAll('[data-employees]')){
 let i=0;const reviewed=new Set(),panels=[...el.querySelectorAll('[data-employee]')];
 const show=()=>{panels.forEach((p,j)=>p.hidden=i!==j);el.querySelector('[data-counter]').textContent='Employee '+(i+1)+' of '+panels.length;el.querySelector('[data-prev]').disabled=i===0;el.querySelector('[data-next]').disabled=i===panels.length-1;};
 el.querySelector('[data-prev]').onclick=()=>{i--;show();};el.querySelector('[data-next]').onclick=()=>{i++;show();};
 el.addEventListener('reviewed',e=>{reviewed.add(e.target.closest('[data-employee]').dataset.employee);el.querySelector('[data-reviewed]').textContent=reviewed.size+' reviewed';});show();
}
`;
