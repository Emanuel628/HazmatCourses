// Standalone course: share lesson state and assessment logic with the application.
let activeRoute=null,routeSequence=0,saveTimer;
const publicPathRoutes={'/courses/ground':'ground'};
const menu=document.getElementById('siteMenu'),links=document.getElementById('siteLinks');
const mobile=matchMedia('(max-width:62rem)');
function closeMenu(){menu.setAttribute('aria-expanded','false');links.hidden=mobile.matches}
closeMenu();
mobile.addEventListener('change',closeMenu);
menu.onclick=()=>{if(!links.hidden)return closeMenu();links.hidden=false;menu.setAttribute('aria-expanded','true')};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){closeMenu();menu.focus()}});
async function showRoute(){
 const route=location.hash.slice(1)||'ground';
 if(route==='app')return;
 if(!courseRoutes.includes(route)){location.replace('/app'+location.search+'#'+route);return}
 const sequence=++routeSequence;
 clearTimeout(saveTimer);activeRoute=null;closeMenu();
 if(location.hash&&location.pathname!=='/')history.replaceState(history.state,'','/'+location.search+location.hash);
 const ground=document.getElementById('ground');
 let page;
 try{page=await loadPage(route)}catch(error){
  if(sequence!==routeSequence)return;
  for(const old of ground.querySelectorAll('article'))old.remove();
  let notice=document.getElementById('loadError');
  if(!notice){notice=document.createElement('p');notice.id='loadError';notice.setAttribute('role','alert');ground.append(notice)}
  notice.textContent=error.accessRequired?'Sign in with an active training assignment to continue. ':'Unable to load this lesson. ';if(error.accessRequired){const link=document.createElement('a');link.href='/student-account';link.textContent='My learning';notice.append(link,' ');}
  const retry=document.createElement('button');retry.textContent='Retry lesson';retry.onclick=showRoute;notice.append(retry);
  const refresh=document.createElement('button');refresh.textContent='Refresh course';refresh.onclick=()=>location.reload();notice.append(' ',refresh);retry.focus();return;
 }
 if(sequence!==routeSequence)return;
 document.getElementById('loadError')?.remove();
 for(const old of ground.querySelectorAll('article'))if(old!==page)old.remove();
 page.hidden=false;ground.append(page);
 if(!page.dataset.initialized){setupCoursePage(page,route);page.dataset.initialized='true'}
 updateCourseNav(route);
 if(sequence>1){document.title=page.querySelector('h1').textContent+' | Hazmat Courses';focusReadingTarget(page.querySelector('h1'))}
 activeRoute=route;window.scrollTo(0,positions.get(route)||0);savePage();
}
window.addEventListener('scroll',()=>{if(!activeRoute||(location.hash.slice(1)||'ground')!==activeRoute)return;positions.set(activeRoute,scrollY);clearTimeout(saveTimer);saveTimer=setTimeout(savePage,150)},{passive:true});
window.addEventListener('pagehide',savePage);
document.addEventListener('click',e=>{if(activeRoute&&e.target.closest('a[href]'))savePage()},true);
window.addEventListener('hashchange',showRoute);
window.addEventListener('popstate',()=>{if(!location.hash)showRoute()});
showRoute();
