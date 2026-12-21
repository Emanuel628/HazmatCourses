const $id=id=>document.getElementById(id)
const lessonGroups=curriculum.groups.filter(g=>g.completion)
const requiredPages=lessonGroups.flatMap(g=>[...g.required,g.completion])
const assessmentRoute=curriculum.groups.at(-1).pages[0]
const historyKey='ground-module1-attempts'
const pinsKey=revisionKey('ground-page-notes')
const pagePins=readRecord(pinsKey,{})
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
function stats(person,fromStorage=false){
 const stored=readRecord(localKey('49-course-reviewed-v2',person.id),[])
 const done=!fromStorage&&person.id===learner.id?reviewed:new Set(Array.isArray(stored)?stored:[])
 const pages=requiredPages.filter(x=>done.has(x)).length
 const percent=Math.round(100*pages/requiredPages.length)
 const lessons=lessonGroups.filter(g=>done.has(g.completion)).length
 const history=readRecord(localKey(historyKey,person.id),[])
 const attempts=Array.isArray(history)?history.filter(a=>a&&a.total>0&&Number.isInteger(a.score)&&a.score<=a.total):[]
 const latest=done.has(assessmentRoute)?attempts.at(-1):null
 const record=pages===requiredPages.length&&latest&&latest.score/latest.total>=.8?latest:null
 const status=record?'Practice complete':pages===requiredPages.length?'Reading complete':pages||attempts.length?'In progress':'Not started'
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
 renderPreparation()
 renderFinal()
 const person=learners().find(p=>p.id===learner.id)||learner
 $id('myAssignments').replaceChildren(...assignedCourses(person).map(c=>
  routeLink(c.id==='ground'?'ground-overview':c.id,c.name+' - '+c.availability)))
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
 const savedPages=courseRoutes.filter(r=>pagePins[r]?.pinned)
 $id('savedPages').replaceChildren(...savedPages.map(r=>{
  const item=node('p','')
  item.append(routeLink(r,pageTitles[r]))
  return item
 }))
 if(!savedPages.length)$id('savedPages').textContent='Bookmark a lesson page to find it here.'
 $id('recordLink').hidden=!record
 $id('practiceHistory').replaceChildren(node('p',pages+' of '+requiredPages.length+' reading pages reviewed. '+(record?'Practice record available.':'Review all pages and pass the module assessment for a printable practice record.')),
 ...attempts.slice().reverse().map(a=>node('p',new Date(a.date).toLocaleString()+' · '+a.score+'/'+a.total+' · '+(a.score/a.total>=.8?'Passed':'Below 80%'))))
}
function lessonTools(route){
 const box=$id('lessonTools')
 box.replaceChildren()
 if(!route)return
 const {percent}=stats(learner)
 const entry=pagePins[route]??={pinned:false}
 const pin=node('button','Bookmark')
 pin.setAttribute('aria-pressed',entry.pinned)
 pin.textContent=entry.pinned?'Bookmarked ✓':'Bookmark'
 pin.onclick=()=>{
  entry.pinned=!entry.pinned
  pin.setAttribute('aria-pressed',entry.pinned)
  pin.textContent=entry.pinned?'Bookmarked ✓':'Bookmark'
  if(!writeRecord(pinsKey,pagePins))warnStorage()
 }
 box.append(routeLink('student-dashboard','My learning'),node('span',learner.name+' · Module 1 · '+percent+'% read'),pin)
}
function teamRows(){
 return learners().map(person=>({person,...stats(person,true)}))
}
function openLocalLearner(person){
 if(person.id===learner.id){location.hash='student-dashboard';return}
 try{sessionStorage.setItem(tabKey,person.id)}catch{warnStorage();return}
 history.replaceState(null,'','#student-dashboard')
 location.reload()
}
function renderTeam(){
 renderEmployer()
 const people=learners()
 $id('localNames').replaceChildren(...people.map(p=>new Option(p.name,p.name)))
 $id('roster').replaceChildren(...people.map(person=>{
  const card=node('section','')
  card.className='learning-card'
  const open=node('button',person.id===learner.id?'My learning':'Open as learner')
  open.onclick=()=>openLocalLearner(person)
  card.append(node('h3',person.name),node('p',assignedCourses(person).map(c=>c.name).join(', ')),open)
  return card
 }))
}
for(const course of trainingCatalog){
 $id('localProgram').add(new Option(course.name+' - '+course.availability,course.id))
}
$id('assignment').onsubmit=e=>{
 e.preventDefault()
 const input=e.target.elements.alias
 const name=input.value.trim().replace(/\s+/g,' ')
 const course=trainingCatalog.find(c=>c.id===e.target.elements.course.value)
 const group=learners()
 const message=$id('teamStatus')
 if(!aliasPattern.test(name)||!course){
  message.textContent='Use a test name starting with a letter or number. Spaces, dots, underscores and hyphens are allowed.';return
 }
 let person=group.find(p=>p.name.toLowerCase()===name.toLowerCase())
 if(!person){
  person={id:localId(),name,courses:[]}
  group.push(person)
 }
 const ids=assignedIds(person)
 if(ids.includes(course.id)){
  message.textContent=person.name+' is already assigned to '+course.name+'.';return
 }
 person.courses=[...ids,course.id]
 if(!writeRecord(rosterKey,group)){
  message.textContent='Assignment could not be saved. Please try again.'
  return warnStorage()
 }
 input.value=''
 message.textContent=course.name+' assigned to '+person.name+'. '+course.availability+'.'
 renderTeam()
}
$id('exportTeam').onclick=()=>{
 const rows=localAssignments().map(t=>[t.person.name,t.course.name,t.percent??'',t.status,t.attempts.at(-1)?.score??'',t.attempts.at(-1)?.total??''])
 rows.unshift(['Learner','Course','Reading (%)','Status','Last score','Total questions'])
 const a=document.createElement('a')
 a.download='course-assignments.csv'
 a.href=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}))
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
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
