const refreshContacts=(()=>{
 const assignment=$id('assignment')
 const contacts=$id('edContact')
 const actions=$id('inviteActions')
 const message=$id('teamStatus')
 const access=$id('inviteCode')
 const normalize=value=>value.trim().replace(/\s+/g,' ')
 const byName=(group,name)=>group.find(p=>p.name.toLowerCase()===normalize(name).toLowerCase())
 const hosted=['http:','https:'].includes(location.protocol)
 let delivery=false
 if(hosted)fetch('/api/invitations').then(response=>response.ok?response.json():null).then(config=>{
  delivery=!!config?.enabled
  if(delivery){
   $id('inviteAccess').hidden=false
   $id('inviteHint').textContent='Enter your invitation access code before assigning to send automatically. Leave blank to use your email app.'
  }
 }).catch(()=>{})
 for(const c of trainingCatalog)$id('localProgram').add(new Option(c.name+' - '+c.availability,c.id))
 for(const [form,field] of [[assignment,'alias'],[contacts,'student']]){
  const input=form.elements[field]
  input.oninput=()=>{
   const match=byName(learners(),input.value)
   form.elements.email.value=match?.email||''
  }
 }
 function save(form,course){
  const group=learners()
  const status=course?message:$id('contactMessage')
  const name=normalize(form.elements[course?'alias':'student'].value)
  const email=form.elements.email.value.trim()
  if(!aliasPattern.test(name)){
   status.textContent='Enter a student name starting with a letter or number.'
   return
  }
  let person=byName(group,name)
  if(group.some(p=>p!==person&&p.email?.toLowerCase()===email.toLowerCase())){
   status.textContent='That email is already saved under another student name.'
   return
  }
  if(!person){
   person={name,id:localId(),courses:[]}
   group.push(person)
  }
  if(course&&person.email&&person.email.toLowerCase()!==email.toLowerCase()){
   status.textContent='This name has a different saved email. Update the address in Employees or use a distinct student name.'
   return
  }
  person.email=email
  if(course){
   const ids=assignedIds(person)
   if(ids.includes(course.id)){
    status.textContent=person.name+' is already assigned to '+course.name+'.'
    offerEmail(person,course,false)
    return
   }
   person.courses=[...ids,course.id]
  }
  if(!writeRecord(rosterKey,group)){
   status.textContent='Could not save changes. Check browser storage.'
   warnStorage()
   return
  }
  form.reset()
  renderTeam()
  return person
 }
 contacts.onsubmit=e=>{
  e.preventDefault()
  const person=save(contacts)
  if(person){
   $id('contactMessage').textContent='Saved contact for '+person.name+'.'
   if(byName([person],assignment.elements.alias.value))assignment.elements.email.value=person.email
   actions.replaceChildren()
   message.textContent=''
  }
 }
 function offerEmail(person,course,auto){
  if(!hosted){
   message.textContent+=' Open the hosted site to invite a student.'
   return
  }
  const start=course.id==='ground'
  const url=location.origin+'/#'+course.id
  const subject='Training assignment: '+course.name
  const text='Hello '+person.name+',\n\n'+(start?'Start the available Module 1 preview':'This course is planned. View its details')+' here:\n'+url
  const draft=node('a','Open email draft')
  draft.href='mailto:'+encodeURIComponent(person.email).replace('%40','@')+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(text)
  const link=node('a',start?'Preview start link':'View course details')
  link.href=url
  actions.replaceChildren(draft,link)
  if(!delivery||!access.value){
   message.textContent+=' Open the draft and send it to '+person.email+' from your email app.'
   return
  }
  const send=node('button','Send invitation')
  actions.append(send)
  send.onclick=async()=>{
   send.disabled=true
   const submit=assignment.querySelector('button')
   submit.disabled=true
   message.textContent=course.name+' assigned. Sending invitation…'
   try{
    const result=await fetch('/api/invitations',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+access.value},
     body:JSON.stringify({email:person.email,course:course.id})})
    if(!result.ok)throw Error()
    message.textContent=course.name+' assigned. Accepted for delivery to '+person.email+'.'
    actions.replaceChildren(link)
   }catch{
    message.textContent='Saved on this device. Delivery unconfirmed. Check your code or use the email draft.'
    send.disabled=false
   }finally{submit.disabled=false}
  }
  if(auto)send.click()
 }
 window.addEventListener('hashchange',()=>{access.value=''})
 assignment.onsubmit=e=>{
  e.preventDefault()
  actions.replaceChildren()
  const course=trainingCatalog.find(c=>c.id===assignment.elements.course.value)
  if(!course)return
  const person=save(assignment,course)
  if(!person)return
  message.textContent='Saved on this device. '+course.name+' assigned to '+person.name+'.'
  offerEmail(person,course,true)
 }
 return people=>{
  $id('localNames').replaceChildren(...people.map(p=>new Option(p.name,p.name)))
  const list=$id('contactList')
  list.replaceChildren()
  for(const person of people.filter(p=>p.email)){
   const edit=node('button',person.name+' · '+person.email)
   edit.type='button'
   edit.onclick=()=>{
    contacts.elements.student.value=person.name
    contacts.elements.email.value=person.email
    contacts.elements.email.focus()
   }
   list.append(edit)
  }
 }
})()
