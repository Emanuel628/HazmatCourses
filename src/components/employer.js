const renderEmployer=(()=>{
 const root=$id('team')
 const programs=trainingCatalog.map(c=>c.name)
 const courseName=id=>trainingCatalog.find(c=>c.id===id)?.name
 const legacyCourseNames={'49 CFR':courseName('ground'),'IATA':courseName('air'),'IATA / ICAO':courseName('air'),'IMDG':courseName('sea'),'CDL Hazmat crash course':courseName('cdl-prep'),'CDL Hazmat practice exams':courseName('cdl-practice'),'Forklift operator theory':courseName('forklift')}
 const snapshot='2026-12-21'
 const names=['Michael Rivera','Sarah Miller','James Taylor','Lisa Chen','Amir Patel','Rosa Diaz','Owen Blake','Emma Brooks','Noah Hall','Zoe Young','Eli Davis','Ana Silva','Leo James','Jade Lopez','Ian West','Nina Scott','Sam Bell','Ella Reed','Ravi Rao','Mia Lane','Ava Park','Max Stone','Ada King','Paul Lee']
 const remaining={1:72,2:0,20:45,21:80,22:35,23:62}
 const renewals={0:'2027-01-15',3:'2027-01-29',4:'2027-02-12'}
 const samples=names.map((name,i)=>({
  name,personId:'sample-'+i,course:programs[i%3],progress:remaining[i]??100,due:renewals[i]||'2028-11-'+String(i+1).padStart(2,'0'),
  completed:['2024-01-15',null,null,'2024-01-29','2025-02-12'][i]||'2026-11-'+String(i+1).padStart(2,'0')
 }))
 const sampleAwards=[...samples,{name:'Lisa Chen',personId:'sample-3',course:courseName('sea'),progress:100,completed:'2026-09-10',due:'2028-09-10'}]
 const key='employer-demo-v1'
 const saved=readRecord(key,{})||{}
 let state={
  fullName:saved.fullName||'',email:saved.email||'',
  company:typeof saved.company==='string'?saved.company:'Atlantic Distribution',
  orders:Array.isArray(saved.orders)?saved.orders.map(o=>o&&Object.hasOwn(legacyCourseNames,o.course)?{...o,course:legacyCourseNames[o.course]}:o).filter(o=>typeof o?.name==='string'&&programs.includes(o.course)):[],
  endorsements:Array.isArray(saved.endorsements)?saved.endorsements.filter(Number.isInteger):[]
 }
 const date=iso=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
 const status=row=>row.progress===100?'Completed':row.progress?'In progress':'Not started'
 const rows=()=>[...samples,...state.orders.map(o=>({...o,progress:0}))]
 const unique=list=>[...new Set(list.map(r=>r.personId||'legacy:'+r.name.toLowerCase()))]
 function save(change){
  const next={...state,...change}
  if(!writeRecord(key,next)){warnStorage();return false}
  state=next
  render()
  return true
 }
 function button(label,click){
  const b=node('button',label)
  b.type='button'
  b.onclick=click
  return b
 }
 const show=panelControls(root,$id('edNav'),'data-view','data-panel','employer-')
 const filters=$id('edFilters')
 const wide=matchMedia('(min-width:56rem)')
 filters.open=wide.matches
 wide.onchange=()=>filters.open=wide.matches
 $id('contactEditor').ontoggle=e=>{
  if(e.target.open)focusDestination($id('edContact').elements.student)
 }
 function clearFilters(){
  for(const id of ['edSearch','edCourse','edStatus','edTrainingDepartment','edTrainingLocation'])$id(id).value=''
  directory()
 }
 $id('edClear').onclick=()=>{clearFilters();focusDestination($id('edSearch'))}
 root.querySelector('[data-records]').addEventListener('click',()=>{
  clearFilters()
  focusDestination($id('practiceHeading'))
 })
 for(const program of programs){
  $id('edProgram').add(new Option(program))
  $id('edCourse').add(new Option(program))
 }
 function table(id,headers,items){
  const box=$id(id)
  if(id==='edDirectory')$id('edClear').hidden=items.length>0
  if(!items.length){box.replaceChildren(node('p','No matching records.'));return}
  const t=node('table','')
  const caption=t.createCaption()
  caption.className='ed-sr'
  caption.textContent=box.parentElement.querySelector('h2,h3').textContent
  // Preserve native table semantics when rows reflow as blocks.
  t.setAttribute('role','table')
  const head=t.createTHead().insertRow()
  head.setAttribute('role','row')
  headers.forEach(label=>{
   const th=node('th',label)
   th.setAttribute('role','columnheader')
   th.scope='col'
   if(['Progress','Reading progress','Paid','Score'].includes(label))th.className='numeric'
   head.append(th)
  })
  const body=t.createTBody()
  body.setAttribute('role','rowgroup')
  for(const cells of items){
   const line=body.insertRow()
   line.setAttribute('role','row')
   cells.forEach((value,i)=>{
    const cell=line.insertCell()
    cell.setAttribute('role','cell')
    const label=node('span',headers[i])
    label.className='cell-key'
    label.setAttribute('aria-hidden','true')
    cell.append(label)
    if(['Progress','Reading progress','Paid','Score'].includes(headers[i]))cell.className='numeric'
    cell.append(value)
   })
  }
  box.replaceChildren(t)
 }

 // Separate, session-only fictional contacts; never mutate enrollment or learner records.
 const contactForm=$id('edDirectoryForm')
 const contactFields=['first','last','email','department','location']
 let contacts=names.map((name,i)=>({id:'sample-'+i,first:name.split(' ')[0],last:name.split(' ').slice(1).join(' '),email:'',department:['Warehouse','Shipping','Receiving'][i%3],location:''}))
 const sessionIdentities=new Map()
 const identityKey=c=>JSON.stringify([contactName(c).toLowerCase(),c.email.toLowerCase()])
 let editing=null
 const selected=new Set()
 const contactName=c=>c.first+' '+c.last
 const contactStatus=message=>$id('edDirectoryStatus').textContent=message
 const normalizeContact=value=>value.trim().replace(/\s+/g,' ')
 function visibleContacts(){
  const q=$id('edContactSearch').value.trim().toLowerCase()
  const dept=$id('edDepartmentFilter').value,loc=$id('edLocationFilter').value
  return contacts.filter(c=>(contactName(c)+' '+c.email).toLowerCase().includes(q)&&(!dept||c.department===dept)&&(!loc||c.location===loc))
 }
 function selectionState(){
  const visible=visibleContacts()
  $id('edSelectionCount').textContent=selected.size?selected.size+' selected':''
  for(const id of ['edClearSelection','edDeleteContacts','edAssignSelected'])$id(id).hidden=!selected.size
  const all=$id('edSelectAll')
  if(all){all.checked=visible.length>0&&visible.every(c=>selected.has(c.id));all.indeterminate=selected.size>0&&!all.checked}
 }
 function checkbox(label,checked,change){
  const input=document.createElement('input')
  input.type='checkbox';input.checked=checked;input.setAttribute('aria-label',label)
  input.onchange=()=>change(input.checked)
  return input
 }
 function downloadCSV(filename,headers,records){
  const cell=value=>{
   let text=String(value??'')
   if(/^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(text))text="'"+text
   return '"'+text.replace(/"/g,'""')+'"'
  }
  const content=[headers,...records].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
  const a=document.createElement('a');a.download=filename
  a.href=URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/csv;charset=utf-8'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 }
 $id('edExportContacts').onclick=()=>downloadCSV('fictional-contacts.csv',['First name','Last name','Email','Department'],visibleContacts().map(c=>[c.first,c.last,c.email,c.department]))
 function renderContacts(){
  $id('edDeleteCount').textContent=contacts.length+' reusable fictional contacts.'
  $id('edDeleteAll').disabled=!contacts.length
  $id('edExportContacts').disabled=!visibleContacts().length
  for(const [field,id,label] of [['department','edDepartmentFilter','All departments'],['location','edLocationFilter','All locations']]){
   const select=$id(id),previous=select.value
   const values=[...new Set(contacts.map(c=>c[field]).filter(Boolean))].sort()
   select.replaceChildren(new Option(label,''),...values.map(v=>new Option(v,v)))
   if(values.includes(previous))select.value=previous
  }
  $id('edDepartments').replaceChildren(...[...new Set(contacts.map(c=>c.department).filter(Boolean))].sort().map(v=>new Option(v,v)))
  const department=$id('edDepartmentFilter').value
  $id('edDepartmentActions').hidden=!department
  $id('edDepartmentName').value=department
  const visible=visibleContacts()
  const allowed=new Set(visible.map(c=>c.id))
  for(const id of selected)if(!allowed.has(id))selected.delete(id)
  $id('edContactCount').textContent=visible.length+' contacts'
  table('edContactRows',['Select','First name','Last name','Email','Department','Location','Actions'],visible.map(c=>[
   checkbox('Select '+contactName(c),selected.has(c.id),checked=>{if(checked)selected.add(c.id);else selected.delete(c.id);selectionState()}),
   c.first,c.last,c.email||'—',c.department||'—',c.location||'—',button('Edit',()=>editContact(c))
  ]))
  const head=$id('edContactRows').querySelector('th')
  if(head){
   const all=checkbox('Select all displayed contacts',false,checked=>{
    selected.clear();if(checked)for(const c of visible)selected.add(c.id)
    renderContacts();$id('edSelectAll')?.focus()
   })
   all.id='edSelectAll';head.replaceChildren(all)
  }
  selectionState()
 }
 function editContact(c){
  editing=c?.id||null
  contactForm.reset()
  for(const field of contactFields)contactForm.elements[field].value=c?.[field]||''
  contactForm.hidden=false
  contactForm.elements.first.focus()
 }
 function closeContact(){
  editing=null;contactForm.reset();contactForm.hidden=true
  $id('edAddContact').focus()
 }
 $id('edAddContact').onclick=()=>editContact(null)
 $id('edCancelContact').onclick=closeContact
 contactForm.onsubmit=e=>{
  e.preventDefault()
  const next=Object.fromEntries(contactFields.map(field=>[field,normalizeContact(contactForm.elements[field].value)]))
  if(!next.first||!next.last){contactStatus('Enter both first and last names.');return}
  if(contacts.some(c=>c.id!==editing&&contactName(c).toLowerCase()===contactName(next).toLowerCase()&&c.email.toLowerCase()===next.email.toLowerCase())){
   contactStatus('A matching contact already exists. Edit that contact instead.');return
  }
  if(editing)contacts=contacts.map(c=>c.id===editing?{...next,id:editing}:c)
  else contacts.push({...next,id:localId()})
  selected.clear();closeContact();renderContacts();contactStatus('Fictional contact saved for this session.')
 }
 for(const id of ['edContactSearch','edDepartmentFilter','edLocationFilter'])$id(id).oninput=()=>{selected.clear();renderContacts()}
 $id('edContactClear').onclick=()=>{
  for(const id of ['edContactSearch','edDepartmentFilter','edLocationFilter'])$id(id).value=''
  selected.clear();renderContacts()
 }
 function changeDepartment(remove){
  const previous=$id('edDepartmentFilter').value
  if(!previous)return
  const next=remove?'':normalizeContact($id('edDepartmentName').value)
  if(!remove&&!next){contactStatus('Enter a department name.');return}
  if(next===previous)return
  if(next&&contacts.some(c=>c.department.toLowerCase()===next.toLowerCase()&&c.department!==previous)){
   contactStatus('That department already exists. Departments cannot be merged.');return
  }
  const count=contacts.filter(c=>c.department===previous).length
  if(!window.confirm((remove?'Remove department '+previous:'Rename '+previous+' to '+next)+' for '+count+' fictional contact(s)? No contacts or training records will be deleted.'))return
  contacts=contacts.map(c=>c.department===previous?{...c,department:next}:c)
  selected.clear()
  if(editing){editing=null;contactForm.reset();contactForm.hidden=true}
  renderContacts()
  $id('edDepartmentFilter').value=next
  renderContacts()
  contactStatus(remove?'Department removed. Contacts are now unassigned.':'Department renamed.')
  $id('edDepartmentFilter').focus()
 }
 $id('edRenameDepartment').onclick=()=>changeDepartment(false)
 $id('edRemoveDepartment').onclick=()=>changeDepartment(true)
 $id('edClearSelection').onclick=()=>{selected.clear();renderContacts();$id('edAddContact').focus()}
 $id('edDeleteContacts').onclick=()=>{
  const targets=visibleContacts().filter(c=>selected.has(c.id))
  if(!targets.length||!window.confirm('Delete '+targets.length+' fictional contact(s)?\\n'+targets.map(contactName).join('\\n')+'\\nTraining records will remain.'))return
  const ids=new Set(targets.map(c=>c.id))
  contacts=contacts.filter(c=>!ids.has(c.id))
  if(ids.has(editing))closeContact()
  selected.clear();renderContacts();contactStatus(targets.length+' fictional contact(s) deleted.');$id('edAddContact').focus()
 }
 renderContacts()

 // Import is deliberately local and session-only. Never send source rows to a server.
 const importKeys=['first','last','email','department']
 const importLabels=['First name','Last name','Email','Department']
 const aliases=[['firstname','givenname','forename'],['lastname','surname','familyname'],['email','emailaddress','workemail'],['department','dept','departmentname']]
 let importRows=[],importReady=[],importGeneration=0
 const importStatus=message=>$id('edImportStatus').textContent=message
 // Restricted XLSX reader: bounded ZIP entries, one worksheet, literal values only.
 async function parseContactWorkbook(file){
  const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer)
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
  const fail=()=>{throw Error('Unsupported or malformed Excel workbook. Save as CSV and try again.')}
  let end=-1
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){end=i;break}
  if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail()
  const count=u16(end+10),start=u32(end+16)
  if(count>256||start+u32(end+12)!==end)fail()
  const entries=new Map(),decoder=new TextDecoder('utf-8',{fatal:true})
  let pos=start,total=0
  for(let i=0;i<count;i++){
   if(pos+46>end||u32(pos)!==0x02014b50)fail()
   const flags=u16(pos+8),method=u16(pos+10),packed=u32(pos+20),size=u32(pos+24),n=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),offset=u32(pos+42)
   if(pos+46+n+extra+comment>end||flags&1||![0,8].includes(method)||u16(pos+34)||size>4000000||(total+=size)>12000000)fail()
   const name=decoder.decode(bytes.subarray(pos+46,pos+46+n))
   if(entries.has(name)||name.includes('..')||name.includes('\\')||/vbaProject|externalLinks|embeddings/i.test(name))fail()
   if(offset+30>start||u32(offset)!==0x04034b50||u16(offset+8)!==method||u16(offset+6)!==flags)fail()
   const localName=u16(offset+26),data=offset+30+localName+u16(offset+28)
   if(data+packed>start||decoder.decode(bytes.subarray(offset+30,offset+30+localName))!==name)fail()
   entries.set(name,{data,packed,size,method});pos+=46+n+extra+comment
  }
  if(pos!==end)fail()
  async function xml(name){
   const e=entries.get(name);if(!e)fail()
   const raw=bytes.subarray(e.data,e.data+e.packed)
   let content=raw
   if(e.method===8){
    const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    const chunks=[];let length=0
    try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>e.size||length>4000000)fail();chunks.push(value)}}finally{await reader.cancel()}
    content=new Uint8Array(length);let at=0;for(const chunk of chunks){content.set(chunk,at);at+=chunk.length}
   }
   if(content.length!==e.size)fail()
   const text=decoder.decode(content)
   if(/<!DOCTYPE|<!ENTITY/i.test(text))fail()
   const doc=new DOMParser().parseFromString(text,'application/xml')
   if(doc.getElementsByTagName('parsererror').length)fail()
   return doc
  }
  const tags=(doc,name)=>[...doc.getElementsByTagNameNS('*',name)]
  const workbook=await xml('xl/workbook.xml'),sheets=tags(workbook,'sheet')
  if(sheets.length!==1)throw Error('Use an Excel workbook containing exactly one worksheet, or save the desired sheet as CSV.')
  const relId=sheets[0].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')
  const rels=await xml('xl/_rels/workbook.xml.rels')
  const rel=tags(rels,'Relationship').find(r=>r.getAttribute('Id')===relId)
  if(!rel||rel.getAttribute('TargetMode')==='External'||!rel.getAttribute('Type')?.endsWith('/worksheet'))fail()
  const target=rel.getAttribute('Target')||'',path=target.startsWith('/')?target.slice(1):'xl/'+target
  if(!/^xl\/worksheets\/[a-zA-Z0-9_.-]+\.xml$/.test(path))fail()
  const shared=entries.has('xl/sharedStrings.xml')?tags(await xml('xl/sharedStrings.xml'),'si').map(si=>tags(si,'t').map(t=>t.textContent).join('')):[]
  const sheet=await xml(path),rows=[]
  for(const row of tags(sheet,'row')){
   const values=[],used=new Set()
   for(const cell of tags(row,'c')){
    const ref=/^([A-Z]{1,3})([1-9]\d*)$/.exec(cell.getAttribute('r')||'')
    if(!ref)fail()
    let col=0;for(const ch of ref[1])col=col*26+ch.charCodeAt(0)-64
    if(col>100||used.has(col))fail();used.add(col)
    if(tags(cell,'f').length)throw Error('Formula cells are not supported. Copy and paste values into a new workbook first.')
    const type=cell.getAttribute('t'),value=tags(cell,'v')[0]?.textContent||''
    if(type==='s'&&(!/^\d+$/.test(value)||Number(value)>=shared.length))fail()
    values[col-1]=type==='s'?shared[Number(value)]:type==='inlineStr'?tags(cell,'t').map(t=>t.textContent).join(''):value
   }
   if(values.some(v=>v?.trim()))rows.push(values)
   if(rows.length>1001)throw Error('Maximum 1,000 employee rows.')
  }
  if(rows.length<2)throw Error('Include a header and at least one employee.')
  const width=rows[0].length
  if(rows.some(r=>r.length>width))fail()
  return rows.map(r=>Array.from({length:width},(_,i)=>r[i]||''))
 }
 function parseContactTable(text){
  if(text.length>1000000)throw Error('Use a file smaller than 1 MB.')
  text=text.replace(/^\uFEFF/,'')
  const separator=text.split(/\r?\n/,1)[0].includes('\t')?'\t':','
  const rows=[];let row=[],value='',quoted=false,closed=false
  function cell(){row.push(value);value='';closed=false;if(row.length>100)throw Error('Maximum 100 columns.')}
  function line(){cell();if(row.some(v=>v.trim()))rows.push(row);row=[];if(rows.length>1001)throw Error('Maximum 1,000 employee rows.')}
  for(let i=0;i<text.length;i++){
   const ch=text[i]
   if(quoted){if(ch==='"'){if(text[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}else value+=ch;continue}
   if(ch===separator){cell();continue}
   if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;line();continue}
   if(closed)throw Error('Unexpected text after a quoted field.')
   if(ch==='"'){if(value)throw Error('Unexpected quote in field.');quoted=true;continue}
   value+=ch
  }
  if(quoted)throw Error('Unclosed quoted field.')
  if(value||row.length||closed)line()
  if(rows.length<2)throw Error('Include a header and at least one employee.')
  if(rows.some(r=>r.length!==rows[0].length))throw Error('Every row must have the same number of columns as the header.')
  return rows
 }
 function resetImportReview(){
  importReady=[];$id('edImportReview').replaceChildren();$id('edImportReview').hidden=true;$id('edImportConfirm').hidden=true
 }
 function clearImport(){
  importGeneration++;importRows=[];resetImportReview()
  $id('edImportMapping').replaceChildren();$id('edImportMapping').hidden=true;$id('edImportPreview').hidden=true
  $id('edImportText').value='';$id('edImportFile').value='';importStatus('')
 }
 function closeImport(){
  clearImport();$id('edImportPanel').hidden=true;$id('edImportContacts').setAttribute('aria-expanded','false')
 }
 $id('edImportContacts').onclick=()=>{
  if(!$id('edImportPanel').hidden){closeImport();return}
  $id('edImportPanel').hidden=false;$id('edImportContacts').setAttribute('aria-expanded','true');$id('edImportFile').focus()
 }
 $id('edImportCancel').onclick=()=>{closeImport();$id('edImportContacts').focus()}
 for(const id of ['edImportText','edImportFile'])$id(id).oninput=()=>{
  importGeneration++;importRows=[];resetImportReview();$id('edImportMapping').replaceChildren();$id('edImportMapping').hidden=true;$id('edImportPreview').hidden=true;importStatus('')
 }
 $id('edImportTemplate').onclick=()=>{
  const a=document.createElement('a');a.download='employee-contacts-template.csv'
  a.href=URL.createObjectURL(new Blob(['First name,Last name,Email,Department\r\n'],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 $id('edImportMap').onclick=async()=>{
  const generation=++importGeneration
  importRows=[];resetImportReview();$id('edImportMapping').replaceChildren();$id('edImportMapping').hidden=true;$id('edImportPreview').hidden=true
  try{
   const file=$id('edImportFile').files[0],paste=$id('edImportText').value
   if(file&&paste.trim())throw Error('Choose either a file or pasted text, not both.')
   if(file&&(file.size>1000000||!/\.(csv|tsv|xlsx)$/i.test(file.name)))throw Error('Choose a CSV, TSV or XLSX file smaller than 1 MB.')
   const rows=file&&/\.xlsx$/i.test(file.name)?await parseContactWorkbook(file):parseContactTable(file?await file.text():paste)
   if(generation!==importGeneration)return
   importRows=rows
   const headers=rows[0]
   $id('edImportMapping').replaceChildren(...importKeys.map((key,i)=>{
    const label=node('label',importLabels[i]),select=document.createElement('select')
    select.id='edImportColumn'+i
    select.add(new Option('Do not import',''))
    headers.forEach((h,j)=>select.add(new Option(h.slice(0,100)||'Column '+(j+1),String(j))))
    const candidates=headers.map((h,j)=>aliases[i].includes(h.toLowerCase().replace(/[^a-z]/g,''))?j:-1).filter(j=>j>=0)
    if(candidates.length===1)select.value=String(candidates[0])
    select.onchange=resetImportReview;label.append(select);return label
   }))
   const fullLabel=node('label','Full name (alternative to separate names)'),full=document.createElement('select')
   full.id='edImportFullName';full.add(new Option('Do not split names',''))
   headers.forEach((h,j)=>full.add(new Option(h.slice(0,100)||'Column '+(j+1),String(j))))
   full.onchange=()=>{
    if(full.value){$id('edImportColumn0').value='';$id('edImportColumn1').value=''}
    resetImportReview()
   }
   fullLabel.append(full);$id('edImportMapping').append(fullLabel)
   $id('edImportMapping').hidden=false;$id('edImportPreview').hidden=false
   importStatus((rows.length-1)+' rows detected. Map only the four approved fields.')
  }catch(error){if(generation===importGeneration)importStatus(error.message)}
 }
 $id('edImportPreview').onclick=()=>{
  resetImportReview()
  const mapping=importKeys.map((_,i)=>$id('edImportColumn'+i).value)
  const full=$id('edImportFullName').value
  const used=[...mapping,full].filter(Boolean)
  if((full?(mapping[0]||mapping[1]):(!mapping[0]||!mapping[1]))||new Set(used).size!==used.length){importStatus('Map separate names or one full-name column, without reusing columns.');return}
  const seen=new Set(contacts.map(identityKey)),preview=[]
  const emailCheck=document.createElement('input');emailCheck.type='email'
  for(const [i,row] of importRows.slice(1).entries()){
   const c=Object.fromEntries(importKeys.map((k,j)=>[k,mapping[j]===''?'':normalizeContact(row[Number(mapping[j])])]))
   if(full){const parts=normalizeContact(row[Number(full)]).split(' ');c.first=parts.shift()||'';c.last=parts.join(' ')}
   emailCheck.value=c.email
   let status='New contact'
   if(!c.first||!c.last||c.first.length>80||c.last.length>80||c.department.length>80||c.email.length>254||!emailCheck.validity.valid||/[\u0000-\u001f\u007f]/.test(Object.values(c).join('')))status='Invalid fields'
   else if(seen.has(identityKey(c)))status='Duplicate — skipped'
   else{
    seen.add(identityKey(c));importReady.push(c)
    if(contacts.some(x=>contactName(x).toLowerCase()===contactName(c).toLowerCase())||importReady.some(x=>x!==c&&contactName(x).toLowerCase()===contactName(c).toLowerCase()))status='Same name — review as separate contact'
   }
   if(status==='New contact'||status.startsWith('Same name')){
    const first=document.createElement('input'),last=document.createElement('input'),include=checkbox('Import row '+(i+2),!status.startsWith('Same name'),checked=>c.include=checked)
    c.include=include.checked
    for(const [input,key] of [[first,'first'],[last,'last']]){
     input.value=c[key];input.maxLength=80;input.setAttribute('aria-label',key+' name for row '+(i+2));input.oninput=()=>c[key]=normalizeContact(input.value)
    }
    const result=node('span',status+' ');result.append(include)
    preview.push([String(i+2),first,last,c.email,c.department,result])
   }else preview.push([String(i+2),c.first,c.last,c.email,c.department,status])
  }
  $id('edImportReview').replaceChildren(node('h3','Import preview'),node('div',''))
  $id('edImportReview').lastChild.id='edImportPreviewRows'
  table('edImportPreviewRows',['Row','First name','Last name','Email','Department','Result'],preview)
  $id('edImportReview').hidden=false;$id('edImportConfirm').hidden=!importReady.length
  importStatus(importReady.length+' new contacts; '+(preview.length-importReady.length)+' skipped. Review split names and explicitly select same-name contacts. Existing contacts will not be updated.')
 }
 $id('edImportConfirm').onclick=()=>{
  const seen=new Set(contacts.map(identityKey))
  const additions=[]
  for(const c of importReady.filter(c=>c.include)){
   if(!c.first||!c.last||c.first.length>80||c.last.length>80){importStatus('Correct the selected names before importing.');return}
   if(seen.has(identityKey(c))){importStatus('A selected row duplicates another contact. Review again.');return}
   seen.add(identityKey(c));additions.push(Object.fromEntries(importKeys.map(k=>[k,c[k]])))
  }
  if(!additions.length){resetImportReview();importStatus('No new contacts remain. Review again.');return}
  const departments=[...new Set(additions.map(c=>c.department).filter(d=>d&&!contacts.some(c=>c.department===d)))]
  if(!window.confirm('Import '+additions.length+' fictional contacts?'+(departments.length?'\nNew departments: '+departments.join(', '):'')))return
  contacts.push(...additions.map(c=>({...c,id:localId(),location:''})))
  selected.clear();closeImport();renderContacts();contactStatus(additions.length+' fictional contacts imported.');$id('edImportContacts').focus()
 }

 const recordIdentity=r=>r.personId||'legacy:'+r.name.toLowerCase()
 const recordContact=r=>contacts.find(c=>c.id===r.personId)
 let historyIdentity=null
 function closeHistory(){historyIdentity=null;$id('edHistory').hidden=true;$id('edHistoryRows').replaceChildren()}
 $id('edHistoryClose').onclick=()=>{closeHistory();focusDestination($id('edSearch'))}
 function history(r){
  historyIdentity=recordIdentity(r)
  $id('edHistoryTitle').textContent=r.name+' — Training history'
  const records=[...rows(),...sampleAwards.slice(samples.length)].filter(x=>recordIdentity(x)===historyIdentity)
  table('edHistoryRows',['Course','Status','Progress','Completion date','Expiration date'],records.map(x=>[x.course,status(x),x.progress+'%',x.progress===100&&x.completed?date(x.completed):'Not recorded',x.progress===100&&x.due?date(x.due):'Not recorded']))
  $id('edHistory').hidden=false;focusDestination($id('edHistoryTitle'))
 }
 function employeeTable(id,list){
  table(id,['Employee','Course','Status','Progress',...(id==='edDirectory'?['History']:[])],list.map(r=>{
   const badge=node('span',status(r))
   badge.className='ed-tag '+(r.progress===100?'done':r.progress?'started':'')
   const meter=node('progress','')
   meter.max=100
   meter.value=r.progress
   meter.setAttribute('aria-label',r.name+' '+r.course)
   const group=node('span','')
   group.className='ed-progress'
   group.append(meter,r.progress+'%')
   return [node('strong',r.name),r.course,badge,group,...(id==='edDirectory'?[button('View history',()=>history(r))]:[])]
  }))
 }
 let displayedTraining=[]
 $id('edExportTraining').onclick=()=>downloadCSV('illustrative-training-records.csv',['Employee','Course','Status','Progress','Completion date','Expiration date','Record type'],displayedTraining.map(r=>[r.name,r.course,status(r),r.progress+'%',r.progress===100?r.completed||'':'',r.progress===100?r.due||'':'','Illustrative — not employer certification']))
 function directory(){
  if(isLocal())return local.directory()
  for(const [id,key,label] of [['edTrainingDepartment','department','All departments'],['edTrainingLocation','location','All locations']]){
   const field=$id(id),previous=field.value,values=[...new Set(contacts.map(c=>c[key]).filter(Boolean))].sort()
   field.replaceChildren(new Option(label,''),...values.map(v=>new Option(v)));field.value=values.includes(previous)?previous:''
  }
  const match=rows().filter(r=>r.name.toLowerCase().includes($id('edSearch').value.trim().toLowerCase())&&
   (!$id('edCourse').value||r.course===$id('edCourse').value)&&
   (!$id('edStatus').value||status(r)===$id('edStatus').value)&&
   (!$id('edTrainingDepartment').value||recordContact(r)?.department===$id('edTrainingDepartment').value)&&
   (!$id('edTrainingLocation').value||recordContact(r)?.location===$id('edTrainingLocation').value))
  $id('edResults').textContent='Employees found · '+unique(match).length
  displayedTraining=match;$id('edExportTraining').disabled=!match.length
  employeeTable('edDirectory',match)
 }
 for(const id of ['edSearch','edStatus','edCourse','edTrainingDepartment','edTrainingLocation'])$id(id).oninput=()=>{closeHistory();directory()}
 function certificates(){
  const query=$id('edFind').value.trim().toLowerCase()
  const awards=isLocal()?courseAwards():sampleAwards
  const matches=awards.map((award,index)=>({award,index})).filter(({award})=>
   (isLocal()||award.progress===100)&&award.name.toLowerCase().includes(query))
  matches.sort((a,b)=>a.award.name.localeCompare(b.award.name)||b.award.completed.localeCompare(a.award.completed))
  if(!matches.length){
   $id('edCertificates').textContent=query?'No certificates found for this name.':'No course certificates have been awarded yet.'
   return
  }
  table('edCertificates',['Student','Certificate','Date awarded','Expiration date','Document'],matches.map(({award:r,index})=>
   [r.name,r.course,date(r.completed),r.due?date(r.due):'Not specified',button('View certificate',()=>documentView(index,false,r))]))
 }
 $id('edFind').oninput=certificates
 function documentView(index,order=false,award=null){
  $id('edDownload').hidden=false
  const dialog=$id('edDialog')
  const paper=$id('edPaper')
  const controls=$id('edEndorse')
  const title=node('h2',order?'Illustrative receipt':isLocal()?'Course completion':'Sample certificate of completion')
  title.id='edDocTitle'
  paper.replaceChildren(node('strong',isLocal()?'LOCAL RECORD · NOT EMPLOYER CERTIFICATION':'NOT VALID FOR COMPLIANCE'),title,node('p',isLocal()?local.company():state.company))
  controls.replaceChildren()
  if(order){
   const item=state.orders[index]
   paper.append(node('h3','Order DEMO-'+(index+1)),node('p',item.name+' · '+item.course),node('p',date(snapshot)+' · One enrollment · $0.00 paid'))
  }else{
   const r=award||sampleAwards[index]
   const confirmed=state.endorsements.includes(index)
   paper.append(node('h3',r.name),node('p',r.course),node('p','Date awarded · '+date(r.completed)),
    node('p','Expiration date · '+(r.due?date(r.due):'Not specified')))
   if(!isLocal()){
    const requirements=node('section','')
    requirements.append(node('h3','Training record evidence'),node('p','Training provider name and address · Not recorded'),node('p','Training material version/reference · Not recorded'))
    if(r.course===courseName('ground'))requirements.append(node('p','Required training and testing certification · '+(confirmed?'Illustrative endorsement only':'Not recorded')),node('p','Reference: 49 CFR 172.704(d)'))
    else if(r.course===courseName('air'))requirements.append(node('p','Training and assessment completion month · '+r.completed.slice(0,7)),node('p','Assigned functions and competency assessment evidence · Not recorded'),node('p','Reference: ICAO Technical Instructions / IATA DGR training provisions'))
    else if(r.course===courseName('sea'))requirements.append(node('p','Shore-side duties and training scope · Not recorded'),node('p','Applicable competent authority retention requirements · Not verified'),node('p','Reference: IMDG Code chapter 1.3'))
    requirements.append(node('p','Incomplete illustrative evidence — not an inspection-ready regulatory record.'))
    paper.append(requirements)
   }
   if(!isLocal())paper.append(node('p','Employer endorsement · '+(confirmed?'Recorded for illustration':'Pending')),
    node('p','Sample record only. This does not certify any employee or establish compliance.'))
   if(!isLocal()&&!confirmed){
    const label=node('label','')
    const check=document.createElement('input')
    check.type='checkbox'
    label.append(check,' For this example, I confirm the employee met the applicable training and testing requirements for their duties.')
    const confirm=button('Record illustrative endorsement',()=>{
     if(check.checked&&save({endorsements:[...state.endorsements,index]})){
      documentView(index)
      $id('edClose').focus()
     }
    })
    confirm.disabled=true
    check.onchange=()=>confirm.disabled=!check.checked
    controls.append(label,confirm)
   }
  }
  $id('edDownload').onclick=()=>{
   const a=document.createElement('a')
   a.download=(order?'demo-receipt-':isLocal()?'course-completion-':'sample-certificate-')+(index+1)+'.html'
   const html='<!doctype html><html lang="en"><meta charset="utf-8"><title>'+title.textContent+'</title><style>body{font:18px/1.6 system-ui;color:#132d49;text-align:center;border:5px double;padding:3em;margin:5%}</style><body>'+paper.innerHTML+'</body></html>'
   a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}))
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),1500)
  }
  if(!dialog.open){
   const origin=document.activeElement
   const buttons=[...root.querySelectorAll('#edCertificates button')]
   const position=buttons.indexOf(origin)
   dialog.addEventListener('close',()=>{
    const target=origin.isConnected?origin:root.querySelectorAll('#edCertificates button')[position]
    if(target&&!root.hidden)focusDestination(target)
   },{once:true})
   dialog.showModal()
  }
 }
 $id('edClose').onclick=()=>$id('edDialog').close()
 $id('edPrint').onclick=()=>window.print()
 window.addEventListener('hashchange',()=>$id('edDialog').close())
 function showMetrics(metrics){
  $id('edStats').replaceChildren(...metrics.map(([label,count,note])=>{
   const el=node('div','')
   el.append(node('dt',label),node('dd',count),node('dd',note))
   return el
  }))
 }
 const local=localEmployer({table,button,metrics:showMetrics})
 const isLocal=()=>$id('edMode').value==='local'
 const deleteForm=$id('edDeleteAllForm')
 function cancelDeleteAll(){deleteForm.reset();deleteForm.hidden=true}
 $id('edDeleteAll').onclick=()=>{deleteForm.hidden=false;deleteForm.elements.confirmation.focus()}
 $id('edDeleteAllCancel').onclick=()=>{cancelDeleteAll();$id('edDeleteAll').focus()}
 deleteForm.onsubmit=e=>{
  e.preventDefault()
  if(isLocal()||deleteForm.elements.confirmation.value!=='DELETE'){$id('edDeleteAllStatus').textContent='Type DELETE exactly to confirm.';return}
  const count=contacts.length
  if(!count||!window.confirm('Delete all '+count+' fictional contacts? Training records will remain.'))return
  contacts=[];selected.clear();sessionIdentities.clear();editing=null;contactForm.reset();contactForm.hidden=true
  clearBulk();enrollment.reset();matches=[];suggestions.replaceChildren();closeImport();closeHistory();cancelDeleteAll();renderContacts();directory()
  $id('edDeleteAllStatus').textContent=count+' fictional contacts deleted for this session. Training records retained.'
  focusDestination($id('edDeleteAllStatus'))
 }
 function switchMode(){
  cancelDeleteAll();$id('edDeleteAllStatus').textContent=''
  const active=isLocal()
  filters.open=wide.matches
  selected.clear();contactForm.hidden=true;editing=null;renderContacts();clearBulk();closeImport();closeHistory()
  $id('contactEditor').open=false
  $id('studentList').open=false
  $id('inviteActions').replaceChildren()
  $id('contactMessage').textContent=''
  $id('inviteCode').value=''
  for(const id of ['edContact','edAssign','assignment'])$id(id).reset()
  if(active&&!$id('employer-orders').hidden)show('overview',$id('edMode'))
  for(const el of root.querySelectorAll('[data-local]'))el.hidden=!active
  for(const el of root.querySelectorAll('[data-demo]'))el.hidden=active
  $id('edContext').textContent=active?'On this device · Practice only':'Fictional employee records'
  const statuses=active?['Available training complete','Reading complete','In progress','Not started','Awaiting release','With practice records']:['Completed','In progress','Not started']
  $id('edStatus').replaceChildren(new Option('All statuses',''),...statuses.map(label=>new Option(label)))
  for(const id of ['edSearch','edCourse','edFind'])$id(id).value=''
  for(const id of ['edSaved','edMessage','teamStatus'])$id(id).textContent=''
  render()
 }
 $id('edMode').onchange=switchMode
 function renewalDays(due,asOf){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(due||''))return null
  const value=Date.parse(due)
  if(!Number.isFinite(value)||new Date(value).toISOString().slice(0,10)!==due)return null
  return (value-Date.parse(asOf))/86400000
 }
 function renewalBand(days){
  return days===null?'Date unavailable':days<0?'Expired':days<=15?'Urgent':days<=30?'Approaching':days<=60?'Upcoming':'Later'
 }
 function renewalAssignment(r){
  const contact=recordContact(r)
  if(!contact){$id('edRenewalStatus').textContent='The reusable contact is unavailable. Add or identify the employee before assigning training.';return}
  clearBulk();enrollment.reset();chooseContact(contact);fields.course.value=r.course
  renewalTarget={personId:r.personId,course:r.course,due:r.due}
  $id('edMessage').textContent='Simulated renewal for '+r.name+'. Confirm the email address before reviewing.'
  show('assign',$id('edRenewals'))
 }
 function render(){
  const company=isLocal()?local.company():state.company
  root.querySelector('[data-company]').textContent=company
  const profile=isLocal()?local.profile():state
  for(const key of ['company','email','fullName']){
   const field=$id('edSettings').elements[key]
   if(document.activeElement!==field)field.value=profile[key]||''
  }
  if(isLocal()){certificates();return local.render()}
  const list=rows()
  const open=list.filter(r=>r.progress<100)
  const due=sampleAwards.filter(r=>r.progress===100&&renewalDays(r.due,snapshot)!==null&&renewalDays(r.due,snapshot)<=60).sort((a,b)=>a.due.localeCompare(b.due))
  const waiting=open.filter(r=>!r.progress).length

  const metrics=[
   ['Enrolled employees',unique(list).length,'Across all courses'],
   ['Completed training',list.length-open.length,'Completed enrollments'],
   ['Outstanding training',open.length,(open.length-waiting)+' started · '+waiting+' not started'],
   ['Renewals requiring attention',due.length,'Overdue or within 60 days']
  ]
  showMetrics(metrics)
  const attention=$id('edAttention')
  attention.replaceChildren(...[['Not started',waiting],['In progress',open.length-waiting]].map(([label,count])=>{
   const item=node('div','');item.className='ed-line'
   item.append(node('strong',count+' '+label.toLowerCase()+' enrollments'),button('View '+label.toLowerCase(),()=>{
    clearFilters();$id('edStatus').value=label;directory();show('people',$id('edSearch'))
   }));return item
  }))
  employeeTable('edSample',list.slice(0,4))
  $id('edRenewals').replaceChildren(...due.map(r=>{
   const item=node('div','')
   const days=renewalDays(r.due,snapshot),band=renewalBand(days)
   const badge=node('b',band+' · '+(days<0?Math.abs(days)+' days overdue':days===0?'Due today':days+' days'))
   badge.className='ed-renewal '+band.toLowerCase()
   const assigned=state.orders.some(o=>o.personId===r.personId&&o.course===r.course&&o.renewalDue===r.due)
   const action=button(assigned?'Renewal assigned':'Assign renewal',()=>renewalAssignment(r));action.disabled=assigned
   item.append(node('strong',r.name+' — '+(r.course===courseName('ground')?'DOT / 49 CFR':r.course)),node('span','Renewal due '+date(r.due)),badge,action)
   return item
  }))
  directory()
  certificates()
  table('edOrders',['Order','Date','Employee','Course','Paid','Receipt'],state.orders.map((r,i)=>
   ['DEMO-'+(i+1),date(snapshot),r.name,r.course,'$0.00',button('View receipt',()=>documentView(i,true))]).reverse())
  if(!state.orders.length)$id('edOrders').textContent='No illustrative orders yet.'
 }
 const enrollment=$id('edAssign'), fields=enrollment.elements
 const suggestions=$id('edNameSuggestions')
 let matches=[],active=-1,bulk=[],pending=null,chosen=null,renewalTarget=null
 function hideSuggestions(){
  suggestions.hidden=true;active=-1
  for(const field of [fields.first,fields.last]){field.setAttribute('aria-expanded','false');field.removeAttribute('aria-activedescendant')}
 }
 function resetReview(){
  pending=null;$id('edAssignmentReview').hidden=true;$id('edConfirmAssignment').hidden=true;$id('edSaveContactChoice').hidden=true
  for(const radio of enrollment.querySelectorAll('[name=saveContact]'))radio.checked=false
 }
 function chooseContact(c){
  chosen=c.id
  for(const key of ['first','last','email','department'])fields[key].value=c[key]
  hideSuggestions();resetReview()
 }
 function suggest(field){
  resetReview();active=-1
  const first=fields.first.value.trim().toLowerCase(),last=fields.last.value.trim().toLowerCase()
  matches=first||last?contacts.filter(c=>c.first.toLowerCase().startsWith(first)&&c.last.toLowerCase().startsWith(last)).slice(0,12):[]
  suggestions.replaceChildren(...matches.map((c,i)=>{
   const option=node('div',contactName(c)+' · '+(c.email||'No email')+(c.department?' · '+c.department:''))
   option.id='edSuggestion'+i;option.setAttribute('role','option');option.setAttribute('aria-selected','false')
   option.onpointerdown=e=>e.preventDefault();option.onclick=()=>chooseContact(c)
   return option
  }))
  hideSuggestions();suggestions.hidden=!matches.length
  field.setAttribute('aria-expanded',String(!!matches.length))
 }
 for(const field of [fields.first,fields.last]){
  field.oninput=()=>{chosen=null;renewalTarget=null;fields.email.value='';fields.department.value='';suggest(field)}
  field.onblur=hideSuggestions
  field.onkeydown=e=>{
   if(e.key==='Escape'){hideSuggestions();return}
   if(suggestions.hidden)return
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();active=(active+(e.key==='ArrowDown'?1:active<0?0:-1)+matches.length)%matches.length
    for(const [i,option] of [...suggestions.children].entries())option.setAttribute('aria-selected',String(i===active))
    field.setAttribute('aria-activedescendant','edSuggestion'+active)
   }else if(e.key==='Enter'&&active>=0){e.preventDefault();chooseContact(matches[active])}
  }
 }
 function clearBulk(){
  renewalTarget=null;chosen=null;bulk=[];$id('edBulkPeople').replaceChildren();$id('edBulkPeople').hidden=true;$id('edCancelBulk').hidden=true
  $id('edEnrollmentPeople').hidden=false
  for(const key of ['first','last','email','department']){fields[key].disabled=false;fields[key].required=key!=='department'}
  resetReview();hideSuggestions()
 }
 $id('edCancelBulk').onclick=clearBulk
 $id('edAssignSelected').onclick=()=>{
  clearBulk();bulk=visibleContacts().filter(c=>selected.has(c.id)).map(c=>({...c}))
  if(!bulk.length)return
  $id('edEnrollmentPeople').hidden=true
  for(const key of ['first','last','email','department']){fields[key].required=false;fields[key].disabled=true}
  $id('edBulkPeople').hidden=false;$id('edCancelBulk').hidden=false
  $id('edBulkPeople').replaceChildren(...bulk.map(c=>{
   const label=node('label',contactName(c)+' — email')
   const input=document.createElement('input');input.type='email';input.required=true;input.value=c.email;input.maxLength=254
   input.oninput=()=>{c.email=input.value;resetReview()}
   label.append(input);return label
  }))
  show('assign',$id('edAssignSelected'))
 }
 for(const field of [fields.email,fields.department,fields.course])field.oninput=resetReview
 enrollment.onsubmit=e=>{
  e.preventDefault();hideSuggestions();resetReview()
  const people=bulk.length?bulk.map(c=>({...c,email:c.email.trim()})):[Object.fromEntries(['first','last','email','department'].map(k=>[k,normalizeContact(fields[k].value)]))]
  const course=fields.course.value
  if(people.some(c=>!c.first||!c.last||!c.email)){ $id('edMessage').textContent='Enter names and email addresses for every employee.';return }
  const fresh=people.filter(c=>!contacts.some(x=>contactName(x).toLowerCase()===contactName(c).toLowerCase()&&x.email.toLowerCase()===c.email.toLowerCase()))
  const resolved=people.map(c=>{
   const exact=contacts.find(x=>identityKey(x)===identityKey(c))
   const original=contacts.find(x=>x.id===(c.id||chosen)&&contactName(x).toLowerCase()===contactName(c).toLowerCase()&&!x.email)
   const key=identityKey(c)
   const personId=sessionIdentities.get(key)||exact?.id||original?.id||localId()
   return {...c,personId,key}
  })
  if(new Set(resolved.map(c=>c.key)).size!==resolved.length||new Set(resolved.map(c=>c.personId)).size!==resolved.length){
   $id('edMessage').textContent='Remove duplicate employees from this assignment.';return
  }
  const renewal=renewalTarget&&resolved.length===1&&resolved[0].personId===renewalTarget.personId&&course===renewalTarget.course?renewalTarget:null
  if(resolved.some(c=>rows().some(r=>r.course===course&&(r.personId===c.personId||(!r.personId&&r.name.toLowerCase()===contactName(c).toLowerCase()))&&(!renewal||r.progress<100)))){
   $id('edMessage').textContent='An employee is already enrolled in that course.';return
  }
  pending={people:resolved,course,fresh,renewal}
  $id('edSaveContactChoice').hidden=!fresh.length
  $id('edAssignmentReview').textContent=people.map(c=>contactName(c)+' ('+c.email+')').join('; ')+' — '+course+' — simulated payment only.'
  $id('edAssignmentReview').hidden=false;$id('edConfirmAssignment').hidden=false
  $id('edMessage').textContent=''
 }
 $id('edConfirmAssignment').onclick=()=>{
  if(!pending)return
  const {people,course,fresh,renewal}=pending
  if(fresh.length&&!fields.saveContact.value){$id('edMessage').textContent='Choose whether to save new contacts.';return}
  if(!save({orders:[...state.orders,...people.map(c=>({name:contactName(c),personId:c.personId,course,...(renewal?{renewalDue:renewal.due}:{})}))]}))return
  for(const c of people)sessionIdentities.set(c.key,c.personId)
  if(fields.saveContact.value==='yes')for(const c of people.filter(c=>fresh.some(x=>identityKey(x)===c.key))){
   // A missing email on a selected contact is not silently overwritten.
   contacts.push({first:c.first,last:c.last,email:c.email,department:c.department||'',location:'',id:contacts.some(x=>x.id===c.personId)?localId():c.personId})
   sessionIdentities.set(c.key,c.personId)
  }
  selected.clear();renderContacts();enrollment.reset();clearBulk()
  $id('edMessage').textContent=people.length+' simulated assignment(s) recorded. No payment or invitation sent.'
 }
 $id('edSettings').onsubmit=e=>{
  e.preventDefault()
  const company=e.target.elements.company.value.trim()
  if(!company){$id('edSaved').textContent='Enter a company name.';return}
  const profile={company,email:e.target.elements.email.value.trim(),fullName:e.target.elements.fullName.value.trim()}
  const ok=isLocal()?local.saveProfile(profile):save(profile)
  if(ok&&isLocal())render()
  $id('edSaved').textContent=ok?'Saved on this device.':'Unable to save changes.'
 }
 switchMode()
 return render
})()
