const courseMenu=document.getElementById('courseMenu'),courseSidebar=document.getElementById('courseSidebar');
const progressKey=revisionKey('49-course-reviewed-v2');
const prior=readRecord(progressKey,[]);
const reviewed=new Set(Array.isArray(prior)?prior.filter(route=>courseRoutes.includes(route)):[]);
function revealActiveCoursePage(){const a=courseSidebar.querySelector('[aria-current=page]');if(!a||courseSidebar.hidden)return;const r=a.getBoundingClientRect(),s=courseSidebar.getBoundingClientRect();if(r.top<s.top||r.bottom>s.bottom)courseSidebar.scrollTop+=r.top-s.top-(s.height-r.height)/2}
function setCourseMenu(open){courseSidebar.hidden=!open;courseMenu.setAttribute('aria-expanded',String(open));if(!courseMenu.hidden)courseMenu.focus({preventScroll:true});if(open)revealActiveCoursePage()}
courseMenu.onclick=()=>setCourseMenu(courseSidebar.hidden);
// Every module uses the same renderer, hierarchy and progress indicators.
for(const module of curriculum.modules){
 const moduleGroup=document.createElement('details');moduleGroup.className='course-module';moduleGroup.open=module.id===1;
 const summary=document.createElement('summary');summary.textContent=module.title;moduleGroup.append(summary);
 for(const lesson of curriculum.groups.filter(g=>g.module===module.id)){
  const group=document.createElement('details');group.className='course-lesson';
  const heading=document.createElement('summary');heading.textContent=lesson.title;group.append(heading);
  for(const route of lesson.pages){
   const a=document.createElement('a');a.href='#'+route;
   const dot=document.createElement('span');dot.className='course-dot';dot.setAttribute('aria-hidden','true');
   a.append(dot,document.createTextNode(pageTitles[route]));group.append(a);
   a.addEventListener('click',()=>{if(!matchMedia('(min-width:64rem)').matches)setCourseMenu(false)});
  }
  moduleGroup.append(group);
 }
 courseSidebar.append(moduleGroup);
}
const completionRoutes=new Map(curriculum.groups.filter(g=>g.completion).map(g=>[g.completion,g.required]));
const completionTitles=new Map([...completionRoutes.keys()].map(route=>[route,pageTitles[route]]));
function refreshCompletion(route,award=false){
 const required=completionRoutes.get(route);if(!required)return;
 const page=pagesByRoute.get(route),heading=page?.querySelector('h1');
 const missing=required.filter(id=>!reviewed.has(id));
 const complete=missing.length===0&&(award||reviewed.has(route));
 const title=complete?completionTitles.get(route):completionTitles.get(route).replace(/^(?:✓ )?Lesson Complete!?/i,'Lesson recap');
 if(heading){
  heading.textContent=title;
  page.classList.add('lesson-recap');
  page.dataset.completed=String(complete);
 }
 if(page){
  const copy=page.querySelector('.copy')
  let message=copy.querySelector(':scope > p[data-completion-message]')
  if(!message){
   message=copy.firstElementChild?.matches('p')?copy.firstElementChild:document.createElement('p')
   message.dataset.completionMessage=''
   copy.prepend(message)
  }
  message.textContent=complete?"You've successfully completed this lesson.":missing.length?'Review all instructional pages to complete this lesson. '+missing.length+' remaining.':'Open this recap to complete the lesson.';
 }
 if(complete)reviewed.add(route);else reviewed.delete(route);
 const link=courseSidebar.querySelector('a[href="#'+route+'"]');
 if(link)link.lastChild.textContent=title;
 writeRecord(progressKey,[...reviewed]);
}
function markReviewed(route){if(completionRoutes.has(route)){refreshCompletion(route);return;}reviewed.add(route);writeRecord(progressKey,[...reviewed])}
for(const route of completionRoutes.keys())refreshCompletion(route);
function updateCourseNav(activeRoute,award=true){if(award)refreshCompletion(activeRoute,true);courseMenu.hidden=!activeRoute;if(!activeRoute&&!courseSidebar.hidden)setCourseMenu(false);for(const a of courseSidebar.querySelectorAll('a')){const route=a.hash.slice(1),done=reviewed.has(route);a.querySelector('.course-dot').classList.toggle('done',done);a.querySelector('.course-dot').textContent=done?'✓':'';a.setAttribute('aria-label',a.textContent.replace('✓','')+(done?' — reviewed':' — not reviewed'));if(route===activeRoute){a.setAttribute('aria-current','page');a.closest('details').open=true;a.closest('details').parentElement.open=true}else a.removeAttribute('aria-current')}revealActiveCoursePage()}
function setupWorkCase(page,route){
 const box=page.querySelector('.work-case');
 if(!box)return;
 const key=revisionKey('work-case:'+route);
 const solution=box.querySelector('fieldset').dataset.solution;
 const explanation=box.querySelector('template').content.textContent;
 const feedback=box.querySelector('[role="status"]');
 function respond(choice){
  const correct=choice.value===solution;
  feedback.textContent=(correct?'Correct. ':'Try again. ')+explanation;
 }
 const savedChoice=readRecord(key,null);
 for(const input of box.querySelectorAll('input')){
  if(savedChoice===input.value){input.checked=true;respond(input)}
  input.addEventListener('change',()=>{
   respond(input);
   if(!writeRecord(key,input.value))warnStorage();
  });
 }
}
function setupCoursePage(page,route){
 setupWorkCase(page,route);
 compactLessonHeading(page);
 structureLesson(page);
 prepareTables(page);setupBookmark(page,route);setupOrders(page);
 for(const a of page.querySelectorAll('nav a'))if(courseRoutes.indexOf(a.hash.slice(1))>courseRoutes.indexOf(route))a.addEventListener('click',()=>{if(!page.querySelector('form.knowledge-assessment,#module1assessment'))markReviewed(route)});
 for(const form of page.querySelectorAll('.knowledge-assessment,#module1assessment')){
  setupAssessment(form,assessmentRoutes.includes(route));
  function syncAssessment(event){
   const result=event.detail;
   const moduleExam=assessmentRoutes.includes(route);
   if(result && moduleExam)recordAttempt(result,route);
   if(result && (!moduleExam||result.score/result.total>=examPolicy.minimum/100)){
    markReviewed(route);
   }else if(reviewed.delete(route)){
    writeRecord(progressKey,[...reviewed]);
   }
   updateCourseNav(route,false);
  }
  form.addEventListener('assessmentgraded',syncAssessment);
  form.addEventListener('assessmentcleared',syncAssessment);
 }
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!courseSidebar.hidden)setCourseMenu(false)});

/* Group existing instructional blocks without rewriting lesson content or IDs. */
function structureLesson(page){
 const copy=page.querySelector('.copy');if(!copy||copy.dataset.structured)return;
 copy.dataset.structured='true';
 if(page.querySelector('form.knowledge-assessment,#module1assessment'))return;
 let block=null;
 for(const child of Array.from(copy.children)){
  if(child.matches('h2')){
   block=document.createElement('div');block.className='lesson-section';
   const title=child.textContent.trim().toLowerCase();
   if(/what you will learn|learning objectives/.test(title))block.classList.add('lesson-objectives');
   else if(/key takeaway|key takeaways|remember/.test(title))block.classList.add('lesson-takeaway');
   else if(/federal definition|regulatory definition/.test(title))block.classList.add('lesson-definition');
   copy.insertBefore(block,child);block.append(child);
  }else if(child.matches('nav,section,form')||child.querySelector('form')){block=null;}
  else if(block)block.append(child);
 }
}

function compactLessonHeading(page){
 const heading=page.querySelector('h1');if(!heading)return;
 const kicker=page.querySelector(':scope > .kicker');
 const context=Array.from(page.children).filter(el=>el.tagName==='P'&&el!==kicker&&Boolean(el.compareDocumentPosition(heading)&Node.DOCUMENT_POSITION_FOLLOWING));
 const labels=context.filter(el=>/^(Module|Lesson)\s+\d/i.test(el.textContent.trim()));
 if(kicker){const pageNumber=kicker.textContent.match(/Page\s+\d+\s+of\s+\d+/i);const lesson=labels.find(el=>/^Lesson/i.test(el.textContent.trim()));const module=labels.find(el=>/^Module/i.test(el.textContent.trim()));const label=lesson||module;if(label){kicker.textContent=[label.textContent.trim(),pageNumber?.[0]].filter(Boolean).join(' · ');labels.forEach(el=>el.remove());}kicker.classList.add('lesson-context');}
 if(kicker&&/Page\s+\d+/i.test(kicker.textContent))heading.textContent=heading.textContent.replace(/^Page\s+\d+[A-Z]?\s*[—–-]\s*/i,'');
}
