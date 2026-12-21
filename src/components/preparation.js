// Keep the last submission visible through edits and retries. Never grade drafts.
function renderPreparation(){
 const box=$id('preparation')
 const missed=new Set()
 let submitted=0
 for(const {id,topics,key} of preparationSources){
  const storage=revisionKey('49-preview-assessment-v1:'+id)
  const current=readRecord(storage,null)
  const answers=current?.graded?current.answers:readRecord(storage+':submitted',null)
  if(!Array.isArray(answers)||answers.length!==key.length||
    !answers.every(answer=>typeof answer==='string'&&/^[0-3]$/.test(answer)))continue
  submitted++
  key.forEach((value,i)=>{if(answers[i]!==value)missed.add(topics[i])})
 }
 box.replaceChildren()
 if(!submitted){
  box.append(node('p','Complete an optional knowledge check or the Module 1 practice assessment to see which subjects to review.'))
  return
 }
 box.append(node('p',missed.size?'Review these subjects based on your latest submissions.':'You answered every question correctly on your latest submissions.'))
 if(missed.size){
  const list=node('ul','')
  for(const topic of missed)list.append(node('li',topic))
  box.append(list)
 }
 box.append(node('small','Based on '+submitted+' of '+preparationSources.length+' available practice activities. Skipped activities do not count.'))
}
