function showRoute(){
 clearTimeout(saveTimer);
 const hash=location.hash.slice(1)
 const main=document.querySelector('main')
 const activePage=pagesByRoute.get(hash)
 const target=activePage?document.getElementById('ground'):Array.from(main.children).find(el=>el.id===hash)||main.firstElementChild
 // Keep initialized page objects in memory, but mount only the active lesson.
 for(const page of pagesByRoute.values())if(page!==activePage)page.remove()
 if(activePage){activePage.hidden=false;target.append(activePage)}
 const heading=(activePage||target).querySelector('h1')
 for(const page of main.children)page.hidden=page!==target
 for(const a of document.querySelectorAll('nav a')){
  if(a.hash==='#'+target.id)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 updateCourseNav(activePage?hash:null);
 document.title=heading.textContent+' | Hazmat Courses'
 if(hash==='courses')document.getElementById('courses').focus()
 else if(hash==='app')main.focus()
 else{window.scrollTo(0,0);if(hash)focusReadingTarget(heading)}
 if(activePage){
  if(saved?.hash===location.hash)window.scrollTo(0,saved.scroll)
  saved=null
  savePage()
 }
}
let saveTimer;window.addEventListener('scroll',()=>{clearTimeout(saveTimer);if(!document.getElementById('ground').hidden)saveTimer=setTimeout(savePage,150)},{passive:true});window.addEventListener('pagehide',()=>{if(!document.getElementById('ground').hidden)savePage()})
window.addEventListener('hashchange',showRoute)
showRoute()
