const $id=id=>document.getElementById(id)
const lessonGroups=curriculum.groups.filter(g=>g.completion)
const requiredPages=lessonGroups.flatMap(g=>[...g.required,g.completion])
const module1Pages=lessonGroups.filter(g=>g.module===1).flatMap(g=>[...g.required,g.completion])
const assessmentRoutes=curriculum.groups.filter(g=>!g.completion).flatMap(g=>g.pages).filter(r=>/^ground-module\d+-exam$/.test(r))
const assessmentRoute='ground-module1-exam'
const historyKey='ground-module1-attempts'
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
 const latest=done.has(assessmentRoute)?attempts.filter(a=>!a.route||a.route===assessmentRoute).at(-1):null
 const record=module1Pages.every(x=>done.has(x))&&latest&&latest.score/latest.total>=.8?latest:null
 const status=pages===requiredPages.length?(assessmentRoutes.every(r=>done.has(r))?'Preview complete':'Reading complete'):pages||attempts.length?'In progress':'Not started'
 return {done,pages,lessons,percent,attempts,record,status}
}
function recordAttempt(detail,route=assessmentRoute){
 const attempts=stats(learner).attempts
 attempts.push({...detail,route,date:new Date().toISOString(),id:'P-'+localId()})
 if(!writeRecord(revisionKey(historyKey),attempts))warnStorage()
}
function warnStorage(){
 $id('storageWarning').textContent='This browser could not save the change. Check storage settings and try again.'
}
function renderDashboard(){
 const dash=$id('student-dashboard')
 const {pages,lessons,percent,attempts,done,record}=stats(learner)
 $id('previewComplete').hidden=pages!==requiredPages.length||!assessmentRoutes.every(r=>done.has(r))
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
 dash.querySelectorAll('progress').forEach(p=>{p.value=percent;p.textContent=percent+'%'})
 const resume=readRecord(bookmark,null)?.hash?.slice(1)
 const valid=courseRoutes.includes(resume)
 const first=requiredPages.find(route=>!done.has(route))
 const pendingExam=assessmentRoutes.find(r=>!done.has(r))
 const route=first?(valid?resume:first):(pendingExam||requiredPages.at(-1))
 const group=curriculum.groups.find(g=>g.pages.includes(route))
 set('[data-context]',(group.module?'Module '+group.module+' · ':'')+group.title)
 $id('overviewRecord').hidden=!record
 $id('practiceAction').hidden=route===assessmentRoute
 set('[data-resume-title]',pageTitles[route])
 dash.querySelectorAll('[data-resume]').forEach(a=>{
  a.href='#'+route
  a.textContent=route===assessmentRoute?'Open '+group.title+' →':!first?'Review preview →':valid?'Continue learning →':'Start learning →'
 })
 const next=dash.querySelector('[data-next]')
 next.hidden=!first||first===route
 if(first){
  next.href='#'+first
  next.textContent='Next unfinished page · '+pageTitles[first]
 }
 $id('lessonStats').replaceChildren(...lessonGroups.map(g=>{
  const list=[...g.required,g.completion]
  const line=node('p','')
  line.append(routeLink(list.find(x=>!done.has(x))||list[0],g.title),' · '+list.filter(x=>done.has(x)).length+'/'+list.length)
  return line
 }))
 $id('recordLink').hidden=!record
 $id('practiceHistory').replaceChildren(node('p',pages+' of '+requiredPages.length+' reading pages reviewed. '+(record?'Practice record available.':'Review all Module 1 pages and pass its practice assessment for a printable practice record.')),
 ...attempts.slice().reverse().map(a=>node('p',new Date(a.date).toLocaleString()+' · '+a.score+'/'+a.total+' · '+(a.score/a.total>=.8?'Passed':'Below 80%'))))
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
 const {record}=stats(learner)
 const box=$id('localRecord')
 box.replaceChildren(node('strong','Practice only · Not a certificate or verified training record'))
 if(!record)return box.append(node('p','Finish the Module 1 reading and pass its practice assessment first.'))
 const printButton=node('button','Print or save PDF')
 printButton.onclick=()=>window.print()
 box.append(node('h2',learner.name),node('p',curriculum.title),node('p','Practice assessment · '+record.score+'/'+record.total+' · '+new Date(record.date).toLocaleString()),node('p','Local ID · '+record.id),node('p','Revision · '+courseRevision),printButton)
}
