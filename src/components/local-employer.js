// Local practice uses the same learner IDs, revision and scoring rules as My learning.
function localAssignments(){
 return teamRows().flatMap(row=>assignedCourses(row.person).map(course=>
  course.id==='ground'?{...row,course}:{course,person:row.person,percent:null,attempts:[],status:'Awaiting release'}))
}
function localEmployer({table,button,metrics}){
 const companyKey='local-employer-company-v1'
 // Other tabs may be running a different learner in the same browser.
 window.addEventListener('storage',event=>{
  if($id('team').hidden||$id('edMode').value!=='local')return
  if(event.key===null||event.key===companyKey||event.key===rosterKey||event.key===awardKey||
     event.key.startsWith(revisionKeyForTeam('49-course-reviewed-v2'))||
     event.key.startsWith(revisionKeyForTeam(historyKey))){
   if($id('edDialog').open)$id('edDialog').close()
   renderTeam()
  }
 })
 function revisionKeyForTeam(key){return localKey(key,'')}
 function profile(){
  const saved=readRecord(companyKey,'')
  if(typeof saved==='string')return {company:saved||'My employer'}
  return saved?.company?saved:{company:'My employer'}
 }
 function report(row){
  const {person,record}=row
  const paper=$id('edPaper')
  const heading=node('h2',record.title+' · Practice record')
  heading.id='edDocTitle'
  paper.replaceChildren(node('strong','Practice only · Not a certificate'),heading,
   node('h3',person.name),
   node('p',record.score+'/'+record.total+' · '+new Date(record.date).toLocaleString()),
   node('p','Local ID · '+record.id),node('p','Revision · '+courseRevision))
  $id('edEndorse').replaceChildren()
  $id('edDownload').hidden=true
  $id('edDialog').showModal()
 }
 function roster(id,rows,actions){
  const headers=['Student','Course','Status','Reading progress','Assessments']
  if(actions)headers.push('Student view')
  table(id,headers,rows.map(({person,course,status,percent,exams})=>{
   const results=exams?.filter(e=>e.latest).map(e=>'M'+e.module+' · '+(e.passed?resultText(e.latest):passing(e.latest)?'Retry started':resultText(e.latest)))
   const badge=node('span',status)
   badge.className='ed-tag '+(percent===100?'done':percent?'started':'')
   const cells=[node('strong',person.name),course.name,badge,percent===null?'—':percent+'%',results?.join(' / ')||'—']
   if(actions)cells.push(button(person.id===learner.id?'My learning':'Open as student',()=>openLocalLearner(person)))
   return cells
  }))
 }
 function directory(){
  const search=$id('edSearch').value.trim().toLowerCase()
  const filter=$id('edStatus').value
  const course=$id('edCourse').value
  const matches=localAssignments().filter(r=>r.person.name.toLowerCase().includes(search)&&(!filter||r.status===filter||(filter==='With practice records'&&r.records?.length))&&(!course||r.course.name===course))
  $id('edResults').textContent='Assignments found · '+matches.length
  roster('edDirectory',matches,true)
  const completed=matches.flatMap(r=>(r.records||[]).map(record=>({...r,record})))
  if(!completed.length)$id('localRecords').textContent='No matching practice records.'
  else table('localRecords',['Student','Course','Score','Completed','Record'],completed.map(r=>[
   r.person.name,r.course.name+' · '+r.record.title,r.record.score+'/'+r.record.total,new Date(r.record.date).toLocaleDateString(),button('View / print',()=>report(r))
  ]))
 }
 function render(){
  const list=localAssignments()
  const count=status=>list.filter(row=>row.status===status).length
  metrics([
   ['Students',learners().length,list.length+(list.length===1?' assignment':' assignments')],
   ['With practice records',list.filter(row=>row.records?.length).length,'Assignments'],
   ['In progress',count('In progress'),'Assignments'],
   ['Not started',count('Not started'),'Available assignments'],
   ['Awaiting release',count('Awaiting release'),'Planned assignments']
  ])
  roster('localSummary',list.slice(-4).reverse(),false)
  directory()
 }
 return {profile,company:()=>profile().company,saveProfile:value=>writeRecord(companyKey,value),directory,render}
}
