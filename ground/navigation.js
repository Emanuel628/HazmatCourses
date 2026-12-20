const courseMenu=document.getElementById('courseMenu'),courseSidebar=document.getElementById('courseSidebar');
const progressKey='49-course-reviewed-v2';
const prior=readRecord(progressKey,readRecord('49-course-reviewed-v1',[]));
const reviewed=new Set(Array.isArray(prior)?prior.filter(route=>courseRoutes.includes(route)&&route!=='ground-module1-exam'):[]);
if(Array.isArray(prior)&&readRecord(progressKey,null)?.includes('ground-module1-exam'))reviewed.add('ground-module1-exam');
function alignCourseSidebar(){const header=document.querySelector('body > header');document.documentElement.style.setProperty('--course-menu-top',((header?.offsetHeight||0)+12)+'px')}
window.addEventListener('resize',alignCourseSidebar);
function setCourseMenu(open){courseSidebar.hidden=!open;courseMenu.setAttribute('aria-expanded',String(open));document.body.classList.toggle('course-nav-open',open);alignCourseSidebar();if(!courseMenu.hidden)courseMenu.focus({preventScroll:true})}
courseMenu.onclick=()=>setCourseMenu(courseSidebar.hidden);
const moduleGroup=document.createElement('details');moduleGroup.open=true;const moduleSummary=document.createElement('summary');moduleSummary.textContent=curriculum.title;moduleGroup.append(moduleSummary);courseSidebar.append(moduleGroup);
for(const {title,pages} of curriculum.groups){const group=document.createElement('details');group.open=true;const summary=document.createElement('summary');summary.textContent=title;group.append(summary);for(const route of pages){const a=document.createElement('a');a.href='#'+route;const dot=document.createElement('span');dot.className='course-dot';dot.setAttribute('aria-hidden','true');a.append(dot,document.createTextNode(pagesByRoute.get(route).querySelector('h1').textContent));group.append(a);a.addEventListener('click',()=>{if(innerWidth<1100)setCourseMenu(false)})}moduleGroup.append(group)}
const future=document.createElement('p');future.textContent='Modules 2–16 — not yet available';courseSidebar.append(future);
const completionRoutes=new Map(curriculum.groups.filter(g=>g.completion).map(g=>[g.completion,g.required]));
const completionTitles=new Map([...completionRoutes.keys()].map(route=>[route,pagesByRoute.get(route).querySelector('h1').textContent]));
function refreshCompletion(route,award=false){
 const required=completionRoutes.get(route);if(!required)return;
 const page=pagesByRoute.get(route),heading=page.querySelector('h1');
 const missing=required.filter(id=>!reviewed.has(id));
 const complete=missing.length===0&&(award||reviewed.has(route));
 heading.textContent=complete?completionTitles.get(route):completionTitles.get(route).replace('✓ Lesson Complete!','Lesson recap');
 page.querySelector('.copy > p').textContent=complete?"You've successfully completed this lesson.":missing.length?'Review all instructional pages to complete this lesson. '+missing.length+' remaining.':'Open this recap to complete the lesson.';
 if(complete)reviewed.add(route);else reviewed.delete(route);
 const link=courseSidebar.querySelector('a[href="#'+route+'"]');
 if(link)link.lastChild.textContent=heading.textContent;
 writeRecord(progressKey,[...reviewed]);
}
function markReviewed(route){if(completionRoutes.has(route)){refreshCompletion(route);return;}reviewed.add(route);writeRecord(progressKey,[...reviewed])}
for(const route of completionRoutes.keys())refreshCompletion(route);
function updateCourseNav(activeRoute){refreshCompletion(activeRoute,true);courseMenu.hidden=!activeRoute;alignCourseSidebar();if(!activeRoute&&!courseSidebar.hidden)setCourseMenu(false);for(const a of courseSidebar.querySelectorAll('a')){const route=a.hash.slice(1),done=reviewed.has(route);a.querySelector('.course-dot').classList.toggle('done',done);a.querySelector('.course-dot').textContent=done?'✓':'';a.setAttribute('aria-label',a.textContent.replace('✓','')+(done?' — reviewed':' — not reviewed'));if(route===activeRoute){a.setAttribute('aria-current','page');a.closest('details').open=true;moduleGroup.open=true}else a.removeAttribute('aria-current')}}
for(const [route,page] of pagesByRoute){for(const a of page.querySelectorAll('nav a'))if(courseRoutes.indexOf(a.hash.slice(1))>courseRoutes.indexOf(route))a.addEventListener('click',()=>{if(!page.querySelector('form.knowledge-assessment,#module1assessment'))markReviewed(route)})}
for(const form of document.querySelectorAll('.knowledge-assessment'))form.addEventListener('assessmentgraded',()=>{markReviewed(form.closest('article').dataset.route);updateCourseNav(location.hash.slice(1))})
moduleExam.addEventListener('assessmentgraded',e=>{if(e.detail.score/e.detail.total>=.8)markReviewed('ground-module1-exam');updateCourseNav(location.hash.slice(1))});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!courseSidebar.hidden)setCourseMenu(false)});