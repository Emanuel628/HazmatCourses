// Each module lists its required lesson recap routes. Reject partial manifests.
function finalAvailable(exam){
 const modules=exam?.modules
 if(!Array.isArray(modules)||modules.length!==16||
    !modules.every(m=>Array.isArray(m)&&m.length))return false
 const routes=new Set(modules.flat())
 if(routes.size!==modules.flat().length||routes.size!==completionRoutes.size)return false
 for(const route of routes){
  const pages=completionRoutes.get(route)
  if(!pages?.length||!reviewed.has(route)||!pages.every(p=>reviewed.has(p)))return false
 }
 return Array.isArray(exam.questions)&&exam.questions.length>0&&exam.questions.every(q=>
  q?.prompt&&q.explanation&&Number.isInteger(q.module)&&modules[q.module]&&
  Array.isArray(q.choices)&&q.choices.length>=2&&q.choices.every(c=>typeof c==='string'&&c.trim())&&
  new Set(q.choices).size===q.choices.length&&q.choices.includes(q.correct))
}

function renderFinal(showReview=false){
 const exam=curriculum.finalExam
 const ready=finalAvailable(exam)
 const questions=ready?exam.questions:[]
 const key=questions.map(q=>q.correct)
 const storage=revisionKey('49-final-v1')
 const saved=readRecord(storage,[])
 const rounds=[],scores=[]
 const history=$id('finalHistory')
 const list=history.querySelector('ol')
 list.replaceChildren()
 if(ready&&Array.isArray(saved)){
  for(const entry of saved){
   const expected=examPolicy.next(key,rounds)
   if(!expected.length||!Array.isArray(entry?.answers)||entry.answers.length!==expected.length||
      !expected.every((id,i)=>entry.answers[i]?.[0]===id&&questions[id].choices.includes(entry.answers[i][1])))break
   rounds.push(entry.answers)
   const score=examPolicy.score(key,rounds)
   scores.push(score.percent)
   list.prepend(node('li','Attempt '+rounds.length+' · '+score.correct+'/'+score.total+' ('+score.percent+'%) · '+new Date(entry.date).toLocaleString()))
  }
 }
 history.hidden=!scores.length
 const result=examPolicy.score(key,rounds)
 if(result.passed)saveCourseAward('ground',courseRevision,saved[rounds.length-1].date.slice(0,10))
 const start=$id('finalStart')
 const panel=$id('finalPanel')
 panel.hidden=true
 panel.replaceChildren()
 const stats=$id('finalStats')
 stats.replaceChildren()
 for(const [label,value] of [['Attempts',scores.length],['Latest score',scores.length?scores.at(-1)+'%':'—'],['Best score',scores.length?Math.max(...scores)+'%':'—']]){
  const group=node('div','')
  group.append(node('dt',label),node('dd',value))
  stats.append(group)
 }
 $id('finalState').textContent=!ready?'In development':result.passed?'Passed':scores.length?'Retry available':'Ready'
 $id('finalHint').textContent=!ready?'The full course and final exam are in development. Module assessments are available now.':
  result.passed?'You passed the final exam.':scores.length?'Answer the questions you missed. Your previous correct answers still count toward the 80% passing score.':'Score 80% or higher to pass.'
 start.closest('.final-card').hidden=!ready
 $id('examNotice').hidden=ready
 start.disabled=!ready
 start.textContent=scores.length?'Review results':'Take final exam'
 function open(title){
  panel.hidden=false
  const heading=node('h3',title)
  heading.tabIndex=-1
  panel.replaceChildren(heading)
  heading.focus()
 }
 function take(){
  const ids=examPolicy.next(key,rounds)
  if(!finalAvailable(exam)||!ids.length)return
  open('Attempt '+(rounds.length+1))
  const form=node('form','')
  for(const id of ids){
   const q=questions[id]
   const field=node('fieldset','')
   field.append(node('legend',(id+1)+'. '+q.prompt))
   for(const choice of q.choices){
    const label=node('label','')
    const radio=document.createElement('input')
    Object.assign(radio,{type:'radio',name:'question'+id,value:choice,required:true})
    label.append(radio,' '+choice)
    field.append(label)
   }
   form.append(field)
  }
  const alert=node('p','')
  alert.setAttribute('role','alert')
  form.append(node('button','Submit final exam'),alert)
  panel.append(form)
  form.onsubmit=e=>{
   e.preventDefault()
   if(!form.isConnected||!finalAvailable(exam))return
   if(!Array.isArray(saved)||saved.length!==rounds.length||JSON.stringify(readRecord(storage,[]))!==JSON.stringify(saved)){
    alert.textContent='Exam history changed or could not be read. Reload to check your results.'
    return
   }
   const data=new FormData(form)
   const answers=ids.map(id=>[id,data.get('question'+id)])
   if(!writeRecord(storage,[...saved,{date:new Date().toISOString(),answers}])){
    alert.textContent='Attempt could not be saved. Check browser storage and submit again.'
    return
   }
   renderFinal(true)
  }
 }
 function review(){
  open('Attempt '+scores.length+' · '+result.percent+'% · '+(result.passed?'Passed':'Below 80%'))
  if(!result.passed){
   const retry=node('button','Retry missed questions')
   retry.onclick=take
   panel.append(retry)
  }
  renderReview(panel,questions,rounds,index=>{
   location.hash=completionRoutes.get(exam.modules[index][0])[0]
  })
 }
 start.onclick=scores.length?review:take
 if(showReview&&scores.length)review()
}
