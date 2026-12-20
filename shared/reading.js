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
   const overflow=wrapper.scrollWidth>Math.ceil(wrapper.clientWidth)+1
   wrapper.tabIndex=overflow?0:-1
   hint.hidden=!overflow
   if(!wrapper.isConnected)observer.disconnect()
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
 const storageKey='warehouse-reading-settings'
 function apply(){
  if(size.value)root.dataset.size=size.value
  else delete root.dataset.size
  root.toggleAttribute('data-spaced',spacing.checked)
  root.toggleAttribute('data-contrast',contrast.checked)
 }
 function load(v){
  size.value=['large','largest'].includes(v.size)?v.size:''
  spacing.checked=!!v.spacing
  contrast.checked=!!v.contrast
  apply()
 }
 try{load(JSON.parse(localStorage.getItem(storageKey))||{})}catch{load({})}
 document.querySelector('#displayOptions').onchange=()=>{
  apply()
  try{localStorage.setItem(storageKey,JSON.stringify({size:size.value,spacing:spacing.checked,contrast:contrast.checked}))}catch{}
 }
 document.querySelector('#resetDisplay').onclick=()=>{
  load({})
  try{localStorage.removeItem(storageKey)}catch{}
 }
 document.querySelector('.skip').onclick=e=>{
  e.preventDefault()
  focusReadingTarget(document.getElementById('app'))
  document.getElementById('app').scrollIntoView()
 }
 prepareTables(document)
}
setupReading()
