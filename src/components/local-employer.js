// Local practice uses the same learner IDs, revision and scoring rules as My learning.
function localEmployer({table,button,metrics}){
 const companyKey='local-employer-company-v1'
 // Other tabs may be running a different learner in the same browser.
 window.addEventListener('storage',event=>{
  if($id('team').hidden||$id('edMode').value!=='local')return
  if(event.key===null||event.key===companyKey||event.key===rosterKey||
     event.key.startsWith(revisionKeyForTeam('49-course-reviewed-v2'))||
     event.key.startsWith(revisionKeyForTeam(historyKey))){
   if($id('edDialog').open)$id('edDialog').close()
   renderTeam()
  }
 })
 function revisionKeyForTeam(key){return localKey(key,'')}
 function company(){
  const name=readRecord(companyKey,'')
  return typeof name==='string'&&name.trim()?name:'My employer'
 }
 function report(row){
  const {person,record}=row
  const paper=$id('edPaper')
  const heading=node('h2','Module 1 practice record')
  heading.id='edDocTitle'
  paper.replaceChildren(node('strong','Practice only · Not a certificate'),heading,
   node('h3',person.name),node('p',curriculum.title),
   node('p',record.score+'/'+record.total+' · '+new Date(record.date).toLocaleString()),
   node('p','Local ID · '+record.id),node('p','Revision · '+courseRevision))
  $id('edEndorse').replaceChildren()
  $id('edDownload').hidden=true
  $id('edDialog').showModal()
 }
 function roster(id,rows,actions){
  const headers=['Learner','Status','Reading','Latest practice']
  if(actions)headers.push('Learner view')
  table(id,headers,rows.map(({person,status,percent,attempts,record})=>{
   const last=attempts.at(-1)
   const badge=node('span',status)
   badge.className='ed-tag '+(record?'done':percent?'started':'')
   const cells=[node('strong',person.name),badge,percent+'%',last?last.score+'/'+last.total:'No attempts']
   if(actions)cells.push(button(person.id===learner.id?'My learning':'Open as learner',()=>openLocalLearner(person)))
   return cells
  }))
 }
 function directory(){
  const search=$id('edSearch').value.trim().toLowerCase()
  const filter=$id('edStatus').value
  const matches=teamRows().filter(r=>r.person.name.toLowerCase().includes(search)&&(!filter||r.status===filter))
  $id('edResults').textContent='Local learners found · '+matches.length
  roster('edDirectory',matches,true)
 }
 function render(){
  const list=teamRows()
  const completed=list.filter(r=>r.record)
  const started=list.filter(r=>r.percent||r.attempts.length)
  metrics([
   ['Local learners',list.length,'Includes this browser'],
   ['Practice complete',completed.length,'Reading and assessment'],
   ['In progress',started.length-completed.length,'Activity without a record'],
   ['Not started',list.length-started.length,'No recorded activity']
  ])
  roster('localSummary',list.slice(-4).reverse(),false)
  directory()
  if(!completed.length)$id('localRecords').textContent='No current practice records.'
  else table('localRecords',['Learner','Score','Completed','Record'],completed.map(r=>[
   r.person.name,r.record.score+'/'+r.record.total,new Date(r.record.date).toLocaleDateString(),button('View / print',()=>report(r))
  ]))
 }
 return {company,saveCompany:name=>writeRecord(companyKey,name),directory,render}
}
