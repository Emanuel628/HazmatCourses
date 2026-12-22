// Ordinary disclosure and toggle buttons, shared between hosted and offline builds.
function focusDestination(target){
 if(!target)return
 const temporary=!target.hasAttribute('tabindex')&&target.tabIndex<0
 if(temporary){
  target.tabIndex=-1
  target.addEventListener('blur',()=>target.removeAttribute('tabindex'),{once:true})
 }
 target.focus({preventScroll:true})
 target.scrollIntoView({block:'nearest'})
}
function panelControls(root,nav,control,panel,prefix){
 const panels=[...root.querySelectorAll('['+panel+']')]
 const buttons=[...root.querySelectorAll('['+control+']')]
 for(const item of panels)item.id=prefix+item.getAttribute(panel)
 function select(key,trigger,silent=false){
  const active=$id(prefix+key)
  for(const item of panels)item.hidden=item!==active
  for(const b of buttons)if(nav.contains(b))b.setAttribute('aria-pressed',String(b.getAttribute(control)===key))
  if(silent)return
  if(trigger&&nav.contains(trigger))trigger.focus({preventScroll:true})
  else focusDestination(trigger?.hasAttribute('data-records')?active.querySelector('#practiceHeading'):
   active.querySelector('h2:not(.ed-sr)')||nav.querySelector('[aria-pressed=true]'))
 }
 for(const b of buttons){
  const key=b.getAttribute(control)
  b.setAttribute('aria-controls',prefix+key)
  b.onclick=()=>select(key,b)
 }
 return select
}
const selectStudentPanel=panelControls($id('student-dashboard'),document.querySelector('.learning-sidebar'),'data-dash-tab','data-dash-panel','student-')
;(()=>{
 const menu=$id('siteMenu'),links=$id('siteLinks'),access=$id('displayOptions')
 const mobile=matchMedia('(max-width:62rem)')
 function close(){
  menu.setAttribute('aria-expanded','false')
  links.hidden=mobile.matches
 }
 close()
 mobile.onchange=()=>{
  const keep=links.contains(document.activeElement)
  close()
  if(keep&&mobile.matches)menu.focus()
 }
 menu.onclick=()=>{
  if(!links.hidden)return close()
  links.hidden=false
  menu.setAttribute('aria-expanded','true')
 }
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){
   close()
   menu.focus()
  }
 })
 document.querySelector('body>header').addEventListener('click',event=>{
  if(event.target.closest('a')){
   if(mobile.matches&&event.target.closest('a').hash===location.hash)menu.focus()
   close()
  }
 })
 window.addEventListener('hashchange',close)
 function reveal(){
  if(!access.open)return
  const summary=access.querySelector('summary')
  const bounds=$id('readingEnabled').getBoundingClientRect()
  if(bounds.bottom>innerHeight-16||summary.getBoundingClientRect().top<0)summary.scrollIntoView({block:'start'})
 }
 access.addEventListener('toggle',reveal)
 const accessJump=$id('accessJump')
 if(accessJump)accessJump.onclick=()=>{
  close()
  access.open=true
  access.querySelector('summary').focus({preventScroll:true})
  reveal()
 }
 for(const img of document.querySelectorAll('.optional-photo')){
  function fallback(){img.hidden=true}
  img.addEventListener('error',fallback)
  if(img.complete&&!img.naturalWidth)fallback()
 }
})()
