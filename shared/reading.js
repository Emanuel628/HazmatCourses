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
  const label=table.caption?.textContent || table.querySelector('th')?.textContent || table.closest('article').querySelector('h1').textContent
  wrapper.setAttribute('aria-label',label+' table')
  for(const th of table.querySelectorAll('th'))th.scope='col'
  const hint=document.createElement('p')
  hint.className='scroll-hint screen'
  hint.textContent='Scroll sideways or focus the table and use the left and right arrow keys to see more.'
  table.before(hint,wrapper)
  wrapper.append(table)
  function update(){
   const overflow=wrapper.scrollWidth>wrapper.clientWidth
   wrapper.tabIndex=0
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
 const storageKey='warehouse-reading-settings-v2'
 function apply(){
  if(enabled.checked && size.value)root.dataset.size=size.value
  else delete root.dataset.size
  root.toggleAttribute('data-spaced',enabled.checked && spacing.checked)
  root.toggleAttribute('data-contrast',enabled.checked && contrast.checked)
 }
 function load(v){
  enabled.checked=v.enabled===true
  size.value=['large','largest'].includes(v.size)?v.size:''
  spacing.checked=!!v.spacing
  contrast.checked=!!v.contrast
  apply()
 }
 load(readRecord(storageKey,{}))
 document.querySelector('#displayOptions').onchange=()=>{
  apply()
  writeRecord(storageKey,{enabled:enabled.checked,size:size.value,spacing:spacing.checked,contrast:contrast.checked})
 }
 document.querySelector('#resetDisplay').onclick=()=>{
  load({})
  writeRecord(storageKey,{})
 }
 document.querySelector('.skip').onclick=e=>{
  e.preventDefault()
  focusReadingTarget(document.getElementById('app'))
  document.getElementById('app').scrollIntoView()
 }
 prepareTables(document)
}
setupReading()
