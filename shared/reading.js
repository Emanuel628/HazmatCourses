// The same controls run in the hosted site and self-contained HTML copies.
function focusReadingTarget(element){
 element.tabIndex=-1
 element.focus({preventScroll:true})
 element.scrollIntoView({block:'nearest'})
}
function prepareTables(root){
 for(const table of root.querySelectorAll('table')){
  if(table.closest('.scroll-table'))continue
  const wrapper=document.createElement('div')
  wrapper.className='scroll-table'
  wrapper.setAttribute('role','region')
  // Keep keyboard access even during resize and cached page remounts.
  wrapper.tabIndex=0
  const label=table.caption?.textContent || table.querySelector('th')?.textContent || table.closest('article')?.querySelector('h1')?.textContent || 'Data'
  wrapper.setAttribute('aria-label',label+' table')
  for(const th of table.querySelectorAll('thead th'))if(!th.hasAttribute('scope'))th.scope='col'
  const hint=document.createElement('p')
  hint.className='scroll-hint screen'
  hint.textContent='Scroll sideways or focus the table and use the left and right arrow keys to see more.'
  table.before(hint,wrapper)
  wrapper.append(table)
  function update(){
   const overflow=wrapper.scrollWidth>wrapper.clientWidth
   hint.hidden=!overflow
   // Lesson pages can be temporarily detached and mounted again.
  }
  const observer=new ResizeObserver(update)
  update()
  observer.observe(wrapper)
  observer.observe(table)
 }
}
function setupReading(){
 const root=document.documentElement
 const size=document.querySelector('#textSize')
 const spacing=document.querySelector('#spaced')
 const contrast=document.querySelector('#contrast')
 const enabled=document.querySelector('#readingEnabled')
 const motion=document.querySelector('#reduceMotion')
 const links=document.querySelector('#underlineLinks')
 const preferences=document.querySelector('#displayPreferences')
 const status=document.querySelector('#displayStatus')
 const storageKey='warehouse-reading-settings-v2'
 function applySettings(v){
  if(v.enabled===true && ['large','largest','double'].includes(v.size))root.dataset.size=v.size
  else delete root.dataset.size
  for(const [attribute,key] of [['spaced','spacing'],['contrast','contrast'],['reduced-motion','motion'],['underlined-links','links']])root.toggleAttribute('data-'+attribute,v.enabled===true&&!!v[key])
 }
 document.querySelector('.skip').onclick=e=>{
  e.preventDefault()
  focusReadingTarget(document.getElementById('app'))
  document.getElementById('app').scrollIntoView()
 }
 prepareTables(document)
 if(!enabled){applySettings(readRecord(storageKey,{}));return}
 function apply(){
  if(enabled.checked && size.value)root.dataset.size=size.value
  else delete root.dataset.size
  root.toggleAttribute('data-spaced',enabled.checked && spacing.checked)
  root.toggleAttribute('data-contrast',enabled.checked && contrast.checked)
  root.toggleAttribute('data-reduced-motion',enabled.checked && motion.checked)
  root.toggleAttribute('data-underlined-links',enabled.checked && links.checked)
  preferences.disabled=!enabled.checked
 }
 function load(v){
  enabled.checked=v.enabled===true
  size.value=['large','largest','double'].includes(v.size)?v.size:''
  spacing.checked=!!v.spacing
  contrast.checked=!!v.contrast
  motion.checked=!!v.motion
  links.checked=!!v.links
  apply()
 }
 load(readRecord(storageKey,{}))
 document.querySelector('#displayOptions').onchange=()=>{
  apply()
  const saved=writeRecord(storageKey,{enabled:enabled.checked,size:size.value,spacing:spacing.checked,contrast:contrast.checked,motion:motion.checked,links:links.checked})
  status.textContent=saved?'Display preferences saved.':'Changes applied for now. This browser could not save your preferences.'
 }
 document.querySelector('#resetDisplay').onclick=()=>{
  load({})
  status.textContent=writeRecord(storageKey,{})?'Default display restored.':'Defaults applied for now. This browser could not save the reset.'
 }
}
setupReading()
