const $id=id=>document.getElementById(id)
const lessonGroups=curriculum.groups.filter(g=>g.completion)
const requiredPages=lessonGroups.flatMap(g=>[...g.required,g.completion])
const assessmentRoute=curriculum.groups.at(-1).pages[0]
const historyKey='ground-module1-attempts'
const notesKey=revisionKey('ground-page-notes')
const pageNotes=readRecord(notesKey,{})
function node(tag,text){
 const el=document.createElement(tag)
 el.textContent=text
 return el
}
function routeLink(route,label){
 const el=node('a',label)
 el.href='#'+route
 return el
}
function stats(person){
 const stored=readRecord(localKey('49-course-reviewed-v2',person.id),[])
 const done=person.id===learner.id?reviewed:new Set(Array.isArray(stored)?stored:[])
 const pages=requiredPages.filter(x=>done.has(x)).length
 const percent=Math.round(100*pages/requiredPages.length)
 const lessons=lessonGroups.filter(g=>done.has(g.completion)).length
 const history=readRecord(localKey(historyKey,person.id),[])
 const attempts=Array.isArray(history)?history.filter(a=>a&&a.total>0&&Number.isInteger(a.score)&&a.score<=a.total):[]
 const latest=done.has(assessmentRoute)?attempts.at(-1):null
 const record=pages===requiredPages.length&&latest&&latest.score/latest.total>=.8?latest:null
 const status=record?'Practice complete':pages===requiredPages.length?'Reading complete':pages?'In progress':'Not started'
 return {done,pages,lessons,percent,attempts,record,status}
}
function recordAttempt(detail){
 const attempts=stats(learner).attempts
 attempts.push({...detail,date:new Date().toISOString(),id:'P-'+localId()})
 if(!writeRecord(revisionKey(historyKey),attempts))warnStorage()
}
function warnStorage(){
 $id('storageWarning').textContent='This browser could not save the change. Check storage settings and try again.'
}
function renderDashboard(){
 const dash=$id('student-dashboard')
 const {pages,lessons,percent,attempts,done,record}=stats(learner)
 const latest=attempts.at(-1)
 const set=(selector,value)=>dash.querySelectorAll(selector).forEach(el=>el.textContent=value)
 set('[data-learner]',learner.name)
 set('[data-percent]',percent+'%')
 set('[data-pages]',pages+' / '+requiredPages.length)
 set('[data-lessons]',lessons+' / '+lessonGroups.length)
 set('[data-score]',latest?latest.score+' / '+latest.total:done.has(assessmentRoute)?'Passed':'—')
 set('.metric-amber small',latest?attempts.length+' practice attempt'+(attempts.length===1?'':'s')+' · 80% to pass':'80% to pass')
 renderFinal()
 const ring=dash.querySelector('.learning-ring')
 ring.style.setProperty('--progress',percent+'%')
 ring.setAttribute('aria-label','Module 1 progress '+percent+' percent')
 dash.querySelectorAll('progress').forEach(p=>{p.value=percent;p.textContent=percent+'%'})
 const resume=readRecord(bookmark,null)?.hash?.slice(1)
 const valid=courseRoutes.includes(resume)
 const first=requiredPages.find(route=>!done.has(route))
 const route=valid?resume:first||assessmentRoute
 set('[data-resume-title]',pageTitles[route])
 dash.querySelectorAll('[data-resume]').forEach(a=>{
  a.href='#'+route
  a.textContent=valid?'Continue learning →':'Start learning →'
 })
 const next=dash.querySelector('[data-next]')
 next.textContent=first?'Next unfinished page · '+pageTitles[first]:'Open practice assessment'
 next.href='#'+(first||assessmentRoute)
 $id('lessonStats').replaceChildren(...lessonGroups.map(g=>{
  const list=[...g.required,g.completion]
  const line=node('p','')
  line.append(routeLink(list.find(x=>!done.has(x))||list[0],g.title),' · '+list.filter(x=>done.has(x)).length+'/'+list.length)
  return line
 }))
 const savedPages=courseRoutes.filter(r=>pageNotes[r]?.pinned||pageNotes[r]?.note)
 $id('savedPages').replaceChildren(...savedPages.map(r=>{
  const item=node('p','')
  item.append(routeLink(r,pageTitles[r]),node('br',''),node('span',pageNotes[r].note||'Bookmarked'))
  return item
 }))
 if(!savedPages.length)$id('savedPages').textContent='Bookmark a lesson page or add a note while reading.'
 $id('recordLink').hidden=!record
 $id('practiceHistory').replaceChildren(node('p',pages+' of '+requiredPages.length+' reading pages reviewed. '+(record?'Practice record available.':'Review all pages and pass the module assessment for a printable practice record.')),
 ...attempts.slice().reverse().map(a=>node('p',new Date(a.date).toLocaleString()+' · '+a.score+'/'+a.total+' · '+(a.score/a.total>=.8?'Passed':'Below 80%'))))
}
function lessonTools(route){
 const box=$id('lessonTools')
 box.replaceChildren()
 if(!route)return
 const {percent}=stats(learner)
 const entry=pageNotes[route]??={note:'',pinned:false}
 const pin=node('button','Bookmark')
 const details=node('details','')
 const label=node('label','Personal notes · Saved in this browser')
 const notes=node('textarea','')
 notes.maxLength=4000
 notes.value=entry.note
 notes.oninput=()=>{entry.note=notes.value;if(!writeRecord(notesKey,pageNotes))warnStorage()}
 label.append(notes)
 details.append(node('summary','Notes'),label)
 pin.setAttribute('aria-pressed',entry.pinned)
 pin.textContent=entry.pinned?'Bookmarked ✓':'Bookmark'
 pin.onclick=()=>{
  entry.pinned=!entry.pinned
  pin.setAttribute('aria-pressed',entry.pinned)
  pin.textContent=entry.pinned?'Bookmarked ✓':'Bookmark'
  if(!writeRecord(notesKey,pageNotes))warnStorage()
 }
 box.append(routeLink('student-dashboard','My learning'),node('span',learner.name+' · Module 1 · '+percent+'% read'),pin,details)
}
function teamRows(){
 return learners().map(person=>({person,...stats(person)}))
}
function renderTeam(){
 $id('match').textContent=''
 $id('roster').replaceChildren(...teamRows().map(({person,percent,lessons,status,record,attempts})=>{
  const card=node('section','')
  card.className='learning-card'
  const open=node('button',person.id===learner.id?'My learning':'Open as learner')
  open.onclick=()=>{
   if(person.id===learner.id){location.hash='student-dashboard';return}
   try{sessionStorage.setItem(tabKey,person.id)}catch{warnStorage();return}
   history.replaceState(null,'','#student-dashboard')
   location.reload()
  }
  const last=attempts.at(-1)
  card.append(node('h2',person.name),node('p',status+' · '+percent+'% read · '+lessons+' of '+lessonGroups.length+' lessons'),
   node('p',last?'Last submission · '+last.score+'/'+last.total:'No local submission history'),open)
  if(record)card.append(node('p','Practice ID · '+record.id))
  return card
 }))
}
$id('assignment').onsubmit=e=>{
 e.preventDefault()
 const input=e.target.elements.alias,name=input.value.trim()
 const group=learners()
 if(!aliasPattern.test(name)||group.some(x=>x.name.toLowerCase()===name.toLowerCase())){
  $id('teamStatus').textContent='Use a unique alias beginning with a letter or number.';return
 }
 if(!writeRecord(rosterKey,[...group.slice(1),{name,id:localId()}]))return warnStorage()
 input.value=''
 $id('teamStatus').textContent='Module 1 assigned locally to '+name+'.'
 renderTeam()
}
$id('exportTeam').onclick=()=>{
 const rows=teamRows().map(t=>[t.person.name,t.percent,t.lessons,t.status,t.attempts.at(-1)?.score??'',t.attempts.at(-1)?.total??'',t.record?.id||''])
 rows.unshift(['Test alias','Module 1 read (%)','Lessons completed','Practice status','Last score','Total questions','Local practice ID'])
 const a=document.createElement('a')
 a.download='module-1-preview.csv'
 a.href=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}))
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$id('lookup').onsubmit=e=>{
 e.preventDefault()
 const id=e.target.elements.reference.value.trim().toLowerCase()
 const match=teamRows().find(t=>t.record?.id.toLowerCase()===id)
 $id('match').textContent=match?'Local practice match · '+match.person.name+' · '+new Date(match.record.date).toLocaleString():'No matching current practice record in this browser.'
}
function renderRecord(){
 const {record}=stats(learner)
 const box=$id('localRecord')
 box.replaceChildren(node('strong','Practice only · Not a certificate or verified training record'))
 if(!record)return box.append(node('p','Finish the Module 1 reading and pass its practice assessment first.'))
 const printButton=node('button','Print or save PDF')
 printButton.onclick=()=>window.print()
 box.append(node('h2',learner.name),node('p',curriculum.title),node('p','Practice assessment · '+record.score+'/'+record.total+' · '+new Date(record.date).toLocaleString()),node('p','Local ID · '+record.id),node('p','Revision · '+courseRevision),printButton)
}
