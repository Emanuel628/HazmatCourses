const $id=id=>document.getElementById(id)
const lessonGroups=curriculum.groups.filter(g=>g.completion)
const requiredPages=lessonGroups.flatMap(g=>[...g.required,g.completion])
const moduleExams=curriculum.groups.filter(g=>!g.completion).map(group=>({
 title:group.title,route:group.pages[0],module:group.module,
 reading:lessonGroups.filter(g=>g.module===group.module).flatMap(g=>[...g.required,g.completion])
}))
const assessmentRoutes=moduleExams.map(exam=>exam.route)
// Preserve earlier saves. Attempts without a route predate the second assessment.
const historyKey='ground-module1-attempts'
const passing=attempt=>attempt.score/attempt.total>=examPolicy.minimum/100
function resultText(attempt){
 return (passing(attempt)?'Passed':'Failed')+' · '+attempt.score+'/'+attempt.total+' ('+Math.round(100*attempt.score/attempt.total)+'%)'
}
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
 const attempts=Array.isArray(history)?history.filter(a=>Number.isInteger(a?.total)&&a.total>0&&Number.isInteger(a.score)&&a.score>=0&&a.score<=a.total):[]
 const exams=moduleExams.map(exam=>{
  const history=attempts.filter(a=>(a.route||'ground-module1-exam')===exam.route)
  const latest=history.at(-1)
  const passed=Boolean(done.has(exam.route)&&latest&&passing(latest))
  const record=passed&&exam.reading.every(r=>done.has(r))?{...latest,title:exam.title}:null
  return {...exam,latest,passed,history,record}
 })
 const records=exams.flatMap(e=>e.record?[e.record]:[])
 const status=pages===requiredPages.length?(exams.every(e=>e.passed)?'Available training complete':'Reading complete'):pages||attempts.length?'In progress':'Not started'
 return {done,pages,lessons,percent,attempts,exams,records,status}
}
function recordAttempt(detail,route){
 const attempts=stats(learner).attempts
 attempts.push({...detail,route,date:new Date().toISOString(),id:'P-'+localId()})
 if(!writeRecord(revisionKey(historyKey),attempts))warnStorage()
}
function warnStorage(){
 $id('storageWarning').textContent='This browser could not save the change. Check storage settings and try again.'
}
// Renewal dates come from issued records, not purchases or practice assessments.
function renewalDays(due,now=new Date()){
 const parts=due.split('-').map(Number)
 const date=new Date(Date.UTC(parts[0],parts[1]-1,parts[2]))
 if(date.toISOString().slice(0,10)!==due)return null
 return Math.round((date.getTime()-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000)
}
function renewalStatus(days){
 return days<0?['red','Overdue']:days<=7?['red',days===0?'Due today':'Urgent']:days<=30?['yellow','Renew soon']:['green','Current']
}
function renderRenewals(){
 const box=$id('student-renewals')
 const latest=new Map()
 for(const award of courseAwards().filter(a=>a.person===learner.id&&['ground','air','sea'].includes(a.courseId))){
  if(!latest.has(award.courseId)||latest.get(award.courseId).completed<=award.completed)latest.set(award.courseId,award)
 }
 const entries=[...latest.values()].filter(a=>a.due&&renewalDays(a.due)!==null).sort((a,b)=>a.due.localeCompare(b.due))
 box.replaceChildren()
 if(!entries.length){const empty=node('p','No recorded renewal dates');empty.className='renewal-empty';box.append(empty,node('p','You can review renewal dates here when they are recorded.'));return}
 for(const award of entries){
  const days=renewalDays(award.due),[color,status]=renewalStatus(days)
  const row=node('article','');row.className='renewal-row'
  const badge=node('div','');badge.className='renewal-status renewal-'+color
  badge.append(node('strong',status),node('span',days<0?Math.abs(days)+(days===-1?' day overdue':' days overdue'):days===0?'Due today':days+(days===1?' day remaining':' days remaining')))
  const link=routeLink('student-browse','Renew training');link.className='action';link.dataset.renewCourse=award.courseId
  row.append(node('h3',trainingCatalog.find(c=>c.id===award.courseId)?.name||award.course),badge,node('p','Renewal due: '+new Date(award.due+'T00:00:00').toLocaleDateString('en-US',{dateStyle:'medium'})),link)
  box.append(row)
 }
}
function renderDashboard(){
 renderRenewals()
 const certificates=$id('student-certificates')
 certificates.replaceChildren(node('p','Verified certificate history is not available in this workspace yet. Local course progress is not an issued certificate.'))
 const dash=$id('student-dashboard')
 const {pages,lessons,percent,exams,done,records,status}=stats(learner)
 $id('previewComplete').hidden=status!=='Available training complete'
 const pending=exams.find(e=>!e.passed)
 const set=(selector,value)=>dash.querySelectorAll(selector).forEach(el=>el.textContent=value)
 set('[data-percent]',percent+'%')
 set('[data-pages]',pages+' / '+requiredPages.length)
 set('[data-lessons]',lessons+' / '+lessonGroups.length)
 set('[data-score]',exams.filter(e=>e.passed).length+' / '+exams.length)
 set('.metric-amber small',examPolicy.minimum+'% to pass each assessment')
 renderPreparation()
 renderFinal()
 const person=learners().find(p=>p.id===learner.id)||learner
 const identity=dash.querySelector('[data-learner]')
 identity.textContent=person.name
 identity.hidden=!person.id
 dash.querySelectorAll('progress').forEach(p=>{p.value=percent;p.textContent=percent+'%'})
 const first=requiredPages.find(route=>!done.has(route))
 const pendingExam=pending?.route
 const readyExam=exams.find(e=>!e.passed&&e.reading.every(r=>done.has(r)))
 const savedRoute=readRecord(bookmark,null)?.hash?.slice(1)
 const nextRoute=readyExam?.route||first||pendingExam||requiredPages.at(-1)
 const route=first&&courseRoutes.includes(savedRoute)?savedRoute:nextRoute
 const next=dash.querySelector('[data-next]')
 next.hidden=route===nextRoute
 next.href='#'+nextRoute
 next.textContent=assessmentRoutes.includes(nextRoute)?'Next assessment · '+pageTitles[nextRoute]:'Next unread page · '+pageTitles[nextRoute]
 const group=curriculum.groups.find(g=>g.pages.includes(route))
 const context=group.title.split(' — ')[0]
 set('[data-context]',group.completion?'Module '+group.module+' · '+context:'Module '+group.module)
 set('[data-resume-title]',pageTitles[route])
 dash.querySelectorAll('[data-resume]').forEach(a=>{
  a.href='#'+route
  a.textContent=assessmentRoutes.includes(route)?'Open '+group.title+' →':!first?'Review training →':pages?'Continue learning →':'Start learning →'
 })
 renderCourseList(person,{pages,lessons,percent,exams,status,route,first})
 $id('recordLink').hidden=!records.length
 const table=node('table','');table.className='records-table'
 const head=table.createTHead().insertRow()
 for(const label of ['Module','Latest result','Attempts']){const th=node('th',label);th.scope='col';head.append(th)}
 const tbody=table.createTBody()
 for(const e of exams){
  const row=tbody.insertRow()
  row.insertCell().textContent=e.title
  row.insertCell().textContent=e.latest?resultText(e.latest):'Pending'
  const attempts=row.insertCell();attempts.textContent=String(e.history.length)
  if(e.history.length){const history=node('details','');history.append(node('summary','History'));for(const a of [...e.history].reverse())history.append(node('p',new Date(a.date).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})+' · '+resultText(a)));attempts.append(history)}
  if(e.passed&&!e.record)attempts.append(node('small','Finish reading to unlock record.'))
 }
 $id('practiceHistory').replaceChildren(table)

}
function renderCourseList(person,state){
 const list=$id('myAssignments')
 const assigned=assignedCourses(person)
 const courses=[{id:'ground',name:'49 CFR — Ground Transportation',availability:'Training available'},...assigned.filter(c=>c.id!=='ground')]
 list.replaceChildren(...courses.map(c=>{
  const row=node('article','');row.className='course-list-row'
  const info=node('div','');info.className='course-list-info'
  const ground=c.id==='ground'
  info.append(node('h3',c.name),node('p',ground?state.status:c.availability))
  const progress=node('div','');progress.className='course-list-progress'
  if(ground){
   const label=node('div','');label.className='course-list-label'
   label.append(node('span','Reading progress'),node('strong',state.percent+'%'))
   const bar=node('progress','');bar.max=100;bar.value=state.percent;bar.setAttribute('aria-label','49 CFR reading progress')
   progress.append(label,bar,node('small',state.lessons+' of '+lessonGroups.length+' lessons completed · '+state.exams.filter(e=>e.passed).length+' of '+state.exams.length+' assessments passed'))
  }else progress.append(node('span','Training not yet available'))
  const actions=node('div','');actions.className='course-list-actions'
  const link=routeLink(ground?state.route:c.id,ground?(state.status==='Available training complete'?'Review training':state.status==='Not started'?'Start learning':'Continue learning'):'View course')
  link.className=ground?'course-list-primary':'course-list-secondary'
  actions.append(link)

  row.append(info,progress,actions)
  if(ground){
   const outline=node('details','')
   outline.className='student-outline'
   outline.append(node('summary','Browse modules and lessons'))
   for(const module of curriculum.modules){
    const section=node('details','')
    const groups=lessonGroups.filter(g=>g.module===module.id)
    const completed=groups.filter(g=>reviewed.has(g.completion)).length
    section.append(node('summary',module.title+' · '+completed+' of '+groups.length+' lessons complete'))
    const links=node('ul','')
    for(const group of groups){
     const item=node('li','')
     item.append(routeLink(group.pages[0],group.title))
     if(reviewed.has(group.completion))item.append(' · Complete')
     links.append(item)
    }
    const exam=state.exams.find(e=>e.module===module.id)
    if(exam){
     const item=node('li','')
     item.append(routeLink(exam.route,exam.title))
     if(exam.passed)item.append(' · Passed')
     links.append(item)
    }
    section.append(links)
    outline.append(section)
   }
   row.append(outline)
  }
  return row
 }))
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
 refreshContacts(people)
 $id('roster').replaceChildren(...people.map(person=>{
  const card=node('section','')
  card.className='learning-card'
  const open=node('button',person.id===learner.id?'My learning':'Open as student')
  open.onclick=()=>openLocalLearner(person)
  card.append(node('h3',person.name),node('p',assignedCourses(person).map(c=>c.name).join(', ')),open)
  return card
 }))
}
function renderRecord(){
 const {records}=stats(learner)
 const box=$id('localRecord')
 box.replaceChildren(node('strong','Practice only · Not a certificate or verified training record'))
 if(!records.length)return box.append(node('p','Finish a module’s reading and pass its assessment first.'))
 box.append(node('h2',learner.name),node('p','Revision · '+courseRevision))
 for(const record of records){
  box.append(node('h3',record.title),node('p',resultText(record)+' · '+new Date(record.date).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})),node('p','Local ID · '+record.id))
 }
 const printButton=node('button','Print or save PDF')
 printButton.onclick=()=>window.print()
 box.append(printButton)
}
