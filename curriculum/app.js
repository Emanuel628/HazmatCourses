// Grouped by zero-based module and lesson within the module.
const dataTables={
 '0-0':['Which book do you open?',['Question','Start here'],['Who and when?','171 • Definitions, scope, incidents'],['Which entry and displays?','172 • Table, communications, training'],['How do we prepare it?','173 • Classification and packaging'],['How will it travel?','174–177 • Rail, air, vessel, highway'],['What qualifies the equipment?','178–180 • Specifications and maintenance']],
 '0-3':['Training calendar',['Event','Training control'],['Hire or new function','Direct supervision until complete, 90-day limit'],['Regular recurrence','At least every three years'],['End of hazmat role','Retain current records for 90 more days']],
 '2-3':['Two clocks for the reporting lead',['Notice','Clock starts','Required action if covered'],['§ 171.15','Occurrence','Call as soon as practical, within 12 h'],['§ 171.16','Discovery','F 5800.1 within 30 days']],
 '3-1':['Class 3 PG II • One trigger only',['Quantity','Single package above 3,000 L?'],['1 × 3,000 L','No'],['1 × 3,001 L','Yes'],['4 × 800 L','No, assess other triggers']],
 '4-1':['Ordinary Class 3 group assignment',['Initial boiling point','Flash point','Group'],['≤ 35 °C','Any in scope','I'],['> 35 °C','< 23 °C','II'],['> 35 °C','23–60 °C','III']],
 '4-2':['Skin corrosion evidence • Simplified',['Exposure','Observation up to','Candidate'],['≤ 3 min','60 min','I'],['> 3 to 60 min','14 days','II'],['> 60 min to 4 h','14 days','III']],
 '5-0':['Acetone • Table to shipping paper',['Sequence','Table column','Entry'],['1','4','UN1090'],['2','2','Acetone'],['3','3','3'],['4','5','II']],
 '5-2':['Selected PG II rows • Study excerpts',['Proper name','ID','Class','8B'],['Acetone','UN1090','3','202'],['Isopropanol','UN1219','3','202'],['Sodium hydroxide solution','UN1824','8','202']],
 '6-1':['UN symbol / 4G / Y12 / S / 26 / USA / DEMO',['Field','Meaning for this box'],['4G','Fiberboard box'],['Y','PG II and III test level'],['12','Maximum gross mass in kg'],['S','Solids or inner packagings'],['26 / USA / DEMO','Year, authorizing country and example identifier']],
 '6-5':['Lithium ion configuration • Examples',['Configuration','Possible entry'],['Battery shipped separately','UN3480'],['Beside equipment in the package','UN3481 packed with equipment'],['Installed in equipment','UN3481 contained in equipment']],
 '7-0':['Ordinary liquid package • ID with prefix',['Maximum capacity','Character height'],['≤ 5 L','Appropriate to package'],['> 5 L through 30 L','At least 6 mm'],['> 30 L in this example','At least 12 mm']],
 '8-1':['Training excerpt • Incomplete shipping paper',['Packages','Basic description','Total'],['2 fiberboard boxes','UN1090, Acetone, 3, II','8 L'],['3 fiberboard boxes','UN1219, Isopropanol, 3, II','12 L']],
 '8-3':['Retention after carrier acceptance',['Record','Other hazmat','Waste'],['Paper provider','2 years','3 years'],['Highway carrier','1 year','3 years']],
 '9-3':['General segregation grid • Read the notes',['Cell','Interpretation'],['X','Prohibition under the applicable rule'],['O','Prevent mixing under specified leakage conditions'],['Blank','Check all restrictions outside this cell']],
 '10-2':['Transportation modes',['Mode','Carriage part'],['Rail','174'],['Air','175'],['Vessel','176'],['Highway','177']]
}
const experiments={
 '4-1':['Try 35 and 36 °C, then change the flash point from 22 to 23 °C. Assume a qualifying multiple-group entry and valid data.',[['Initial boiling point °C',36,30,85],['Flash point °C',22,5,25]],(b,f)=>b<=35?'Group I • Initial boiling point is at most 35 °C.':f<23?'Group II • Above 35 °C boiling point and below 23 °C flash point.':'Group III • Above 35 °C boiling point and at least 23 °C flash point.'],
 '4-4':['Test a hypothetical 10 kg RQ, one package at a time.',[['Mixture kg',60,1,100],['Mass percent',20,1,100]],(m,p)=>(m*p/100)+' kg of constituent. '+(m*p>=1000?'Mass test met. Check concentration and exclusions.':'Below the hypothetical mass threshold.')],
 '6-1':['Increase the mass of the illustrative carton until it exceeds Y12. Assume the other design conditions have been independently checked.',[['Gross kg',11.4,10,14,0.1]],v=>v<=12?(12-v).toFixed(1)+' kg of unused mass allowance.':'Hold. Over the marked limit by '+(v-12).toFixed(1)+' kg.'],
 '6-3':['Same 4 L order. Change the number of identical full containers and the complete package weight. Use only the ordinary ground PG II screen.',[['Number of inners',2,2,8,2],['Gross kg',10,6,35]],(n,g)=>(4/n).toFixed(3)+' L per inner. '+(n<4?'Capacity exceeds 1 L. ': 'Capacity screen met. ')+(g>30?'Over 30 kg.':'Weight screen met. Check all other requirements.')],
 '8-1':['Reissue the isopropanol line for two 2 L bottles per box.',[['Boxes',3,1,10]],n=>n+' fiberboard '+(n===1?'box':'boxes')+' | UN1219, Isopropanol, 3, II | '+(n*4)+' L'],
 '9-0':['Assume eligible Table 2 non-bulk packages only. Move the total across 454 kg.',[['Class 3 kg gross',280,100,400],['Class 8 kg gross',190,100,400]],(a,b)=>(a+b)+' kg gross. '+(a+b<454?'Below 454 kg. Verify all remaining conditions.':'The less-than-454 kg exception is unavailable.')],
 '10-4':['Reconcile the case after removing only acetone boxes. Each box weighs 6 kg gross and contains 4 L.',[['Acetone boxes',50,40,50]],a=>a*4+' L acetone + 120 L isopropanol. '+(a+30)*6+' kg gross. '+((a+30)*6<454?'Check eligibility for weight relief.':'FLAMMABLE required for this example.')]
}
function visual(i,j){
 const code=id(i,j),table=dataTables[code],demo=experiments[code]
 const faces={'1-0':[2],'1-1':[0,1,2],'1-2':[3,4],'1-3':[5,6,7,8],'7-1':[2]}[code]
 let html=''
 if(faces)html+='<figure><div class="diamonds">'+faces.map(n=>'<div><img alt="'+diagramAlt[n]+'" src="'+images[n]+'">'+signs[n].split(' •')[0]+'</div>').join('')+'</div><figcaption>'+chartCredit+'</figcaption></figure>'
 if(table)html+='<table class="ref"><caption>'+table[0]+'</caption>'+table.slice(1).map((row,n)=>'<tr>'+row.map(x=>n?'<td>'+x+'</td>':'<th scope="col">'+x+'</th>').join('')+'</tr>').join('')+'</table>'
 if(demo)html+='<section id="experiment"><small>Change the numbers</small><p>'+demo[0]+'</p>'+demo[1].map(([name,v,min,max,step=1])=>'<label>'+name+' · <b>'+v+'</b><input type="range" min="'+min+'" max="'+max+'" value="'+v+'" step="'+step+'"></label>').join('')+'<div class="response" role="status"></div></section>'
 return html
}
function activateDemo(i,j){
 const demo=experiments[id(i,j)]
 if(!demo)return
 const target=document.getElementById('experiment')
 target.querySelectorAll('input').forEach((input,index)=>{
   input.setAttribute('aria-label',demo[1][index][0])
  })
 target.oninput=()=>{
   const values=Array.from(target.querySelectorAll('input'),el=>{
    el.previousElementSibling.textContent=el.value
    return Number(el.value)
   })
   target.querySelector('.response').textContent=demo[2](...values)
 }
 target.oninput()
}
const app=document.querySelector('main')
const key='WH49-v04'
let state,remember=false,reviewing=false
const blank=()=>({student:'',company:'',passed:[],labs:[],cases:[],notes:{},attempts:[]})
function readState(){
 try {
   const saved=JSON.parse(localStorage.getItem(key))
   if(saved&&!saved.attempts){
     // Legacy saves tracked missed IDs only. Never invent the selected distractor.
     saved.attempts=saved.finished?[answerKey.map((value,i)=>[i,saved.miss.includes(i)?null:value])]:[]
     saved.legacyAttempts=saved.finished?saved.attempt-1:0
   }
   return saved
 } catch {return null}
}
function save(){
 if(!remember)return
 try {localStorage.setItem(key,JSON.stringify(state))}
 catch {remember=false;alert('This browser could not save progress. Keep this tab open.')}
}
function clearState(){
 try{localStorage.removeItem(key)}catch{}
 remember=false;state=blank();reviewing=false;start()
}
function draw(content){
 app.innerHTML='<article>'+content+'</article>'
 prepareTables(app)
 const heading=app.querySelector('h1')
 if(app.querySelector('#options')&&app.querySelector('progress[aria-label="Exam question"]')){
   heading.setAttribute('aria-describedby','examStep')
   app.querySelector('small').id='examStep'
 }
 document.title=heading.textContent+' • 49 CFR warehouse hazmat'
 if(app.querySelector('.cover')){
  if(state)focusReadingTarget(heading)
  scrollTo(0,0)
 }else{
  focusReadingTarget(heading)
  app.scrollIntoView({block:'start'})
  if(heading.getBoundingClientRect().bottom>innerHeight)heading.scrollIntoView()
 }
}
function btn(text,fn,cls=''){
 return '<button type="button" class="'+cls+'" onclick="'+fn+'">'+text+'</button>'
}
const primary=(text,fn)=>btn(text,fn,'primary')
const refs=s=>s.split(' ').map(x=>'<a target="_blank" rel="noopener" href="https://www.ecfr.gov/current/title-49/section-'+x+'">§ '+x+' ↗</a>').join(' · ')
let preview=false
function browse(){
 preview=true
 menu()
}
function leavePreview(){
 preview=false
 if(state?.student)return menu()
 start()
}
function examPreview(){
 draw('<small>Course review • Ungraded</small><h1>Final exam questions</h1>'+btn('Course plan','menu()')+
 exam.map(([module,prompt,...choices],i)=>'<section><small>Question '+(i+1)+' of '+exam.length+' · Module '+(module+1)+'</small><h2>'+prompt+'</h2><ul>'+shuffled(choices).map(c=>'<li>'+c+'</li>').join('')+'</ul><details><summary>Show correct answer</summary><p>'+choices[0]+'</p></details></section>').join('')+btn('Course plan','menu()'))
}
const cards=()=>units.map((u,i)=>'<section><h2>'+u.title+'</h2><ol>'+u.pages.map((p,j)=>'<li>'+btn(p.heading,'page('+i+','+j+')')+(!preview&&state.passed.includes(id(i,j))?' ✓':'')+'</li>').join('')+'</ol><nav aria-label="Module '+(i+1)+' activities">'+btn('Practice station','station('+i+')')+btn('Workbook • '+u.exercise[1],'caseFile('+i+')')+'</nav></section>').join('')
function start(){
 preview=false;reviewing=false;state=null;remember=false
 const saved=readState()
 draw('<div class="cover"><img class="hero" alt="Tank truck with a Class 8 placard bearing 2582." src="'+media.highway+'"><div><small>49 CFR • Initial warehouse course</small><h1>From order to outbound truck</h1>'+primary('Review entire course','browse()')+'<p>Classify an order, choose its packaging, prepare the paperwork and decide whether the truck can leave.</p></div></div><p class="fine">'+photoCredit()+'</p>'+atlas()+''+
 '<div class="stats"><b>50 lessons</b><b>11 case files</b><b>40 exam questions</b></div>'+
 (saved?'<section id="resume"><b>Saved on this device</b><p></p>'+primary('Resume course','resume()')+' '+btn('Delete saved progress','erase()')+'</section>':'')+
 '<h2>Prepare for the course</h2><p>Follow each demonstration, read the rule and practice on a new example. Work at your own pace.</p><ul><li>Use the current 49 CFR rules. The links in each lesson open in a new tab.</li><li>Answer the workbook questions online or on paper.</li><li>Use empty practice packages with a trainer.</li></ul><p>Open Reading settings above to adjust the text size, spacing or contrast.</p>'+
 '<p>Practice focuses on domestic highway shipments in non-bulk packaging. Examples involving other modes, specialist materials and bulk operations teach when to refer a job. The employer must complete applicable site instruction, testing and certification.</p>'+
 '<nav aria-label="Workbook">'+btn('Print workbook','printBook()')+'</nav>'+
 '<h2>Start your training</h2><form><label>Name on certificate (required)<input maxlength="70" name="person" autocomplete="name" required></label><label>Employer (required)<input maxlength="70" name="org" autocomplete="organization" required></label><label><input type="checkbox" name="remember"> Save my name, employer, answers and progress on this browser. Use this option only on a private device.</label><p>Without saving, closing or refreshing the tab clears your work. Pass with '+examPolicy.minimum+'% ('+examPolicy.required(exam.length)+' of '+exam.length+'). Review every answer. Below the passing score, retry only missed questions. Start the exam when you can finish in one sitting.</p><button class="primary">Start course →</button></form>')
 if(saved) document.querySelector('#resume p').textContent=saved.student+' · '+saved.passed.length+' of 50 lessons'
 app.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const f=new FormData(e.target)
  const student=f.get('person').trim(),company=f.get('org').trim()
  if(!student||!company){
   const field=e.target.elements[student?'org':'person']
   field.setCustomValidity('Please enter text, not just spaces.')
   field.oninput=()=>field.setCustomValidity('')
   field.reportValidity()
   return
  }
  remember=f.has('remember')
  if(remember&&saved&&!confirm('Replace the saved course on this browser?'))return
  reviewing=false;state={...blank(),student,company};save();page(0,0)
 }
}
function erase(){if(confirm('Delete saved training on this browser?'))clearState()}
function resume(){state=readState();if(!state)return start();remember=true;state.finished?results(false):menu()}
const id=(i,j)=>i+'-'+j
const complete=(i)=>state.cases.includes(i)

const nextPage=i=>units[i].pages.findIndex((_,j)=>!state.passed.includes(id(i,j)))
function openUnit(i){
 const j=nextPage(i)
 if(j!==-1)page(i,j)
 else if(!state.labs.includes(i))station(i)
 else if(!complete(i))caseFile(i)
 else page(i,0)

}
function exitCourse(){if(remember||confirm('Exit and discard your unsaved work?'))start()}
function menu(){
 if(preview)return draw('<small>Review mode</small><h1>Course plan</h1><p>Open any activity in any order. Review work is separate from training progress.</p><nav aria-label="Review actions">'+primary('Review final exam','examPreview()')+btn(state?.student?'Return to training':'Exit review','leavePreview()')+'</nav>'+cards())
 if(state.finished)return results(false)
 draw('<small>Warehouse training • '+state.passed.length+' of 50 lessons</small><h1>Course plan</h1><progress aria-label="Lessons completed out of 50" value="'+state.passed.length+'" max="50"></progress>'+
 '<nav aria-label="Study options">'+(ready()?primary('Start final exam','test()'):primary('Continue','openUnit('+units.findIndex((_,i)=>nextPage(i)!==-1||!state.labs.includes(i)||!complete(i))+')'))+btn('Review entire course','browse()')+'</nav>'+cards()+
 '<nav aria-label="Course actions">'+btn('Print workbook','printBook()')+btn('Exit course','exitCourse()')+'</nav><p>'+(remember?'Progress saved in this browser.':'Session only. Exiting clears unsaved work.')+'</p>')
}
function shuffled(items){
 const out=[...items]
 for(let k=out.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[out[k],out[j]]=[out[j],out[k]]}
 return out
}
function options(values,handler){
 const el=document.querySelector('#options')
 for(const value of shuffled(values)){
   const b=document.createElement('button');b.className='choice';b.textContent=value
   b.onclick=()=>{if(!b.hasAttribute('aria-disabled'))handler(value,b)};el.append(b)
 }
}
function page(i,j){

 const u=units[i],p=u.pages[j],done=preview||state.passed.includes(id(i,j))
 draw('<div class="row"><small>Module '+(i+1)+' / 11 · Lesson '+(j+1)+' / '+u.pages.length+'</small>'+btn(reviewing?'Back to results':'Course plan',reviewing?'results(false)':'menu()')+'</div>'+
 (preview?'':'<progress aria-label="Lessons completed out of 50" max="50" value="'+state.passed.length+'"></progress>')+'<small>'+u.title+'</small><h1>'+p.heading+'</h1>'+
 '<details><summary>In this module</summary>'+u.pages.map((v,n)=>'<p>'+btn(v.heading,'page('+i+','+n+')')+'</p>').join('')+'</details>'+
 lessonStart(p)+'<h2>02 · How it works</h2>'+p.text.map(t=>t.startsWith('> ')?'<aside><small>Worked example</small><p>'+t.slice(2)+'</p></aside>':'<p>'+t+'</p>').join('')+
 visual(i,j)+lessonWalk(p)+'<footer>Look up the rule in 49 CFR<br>'+refs(p.refs)+'</footer>'+
 atlas()+'<section id="assessment" hidden><small>07 · Check your decision</small><h2>'+p.check[0]+'</h2><div id="options"></div><div id="feedback" role="status"></div></section><nav id="move" aria-label="Lesson navigation">'+(j?btn('← Previous','page('+i+','+(j-1)+')'):'')+'</nav>')
 activateDemo(i,j)
 teach(p,done)
 const advance=()=>{
   if(document.querySelector('#move .primary'))return
   document.querySelector('#move').insertAdjacentHTML('beforeend',j+1<u.pages.length?primary('Next lesson →','page('+i+','+(j+1)+')'):primary('Open practice →','station('+i+')'))
 }
 advance()
 options(p.check.slice(1,4),(v,b)=>{
  const correct=v===p.check[1]
  b.setAttribute('aria-disabled','true')
  b.classList.add(correct?'good':'bad')
  b.textContent=v+(correct?' — Correct':' — Incorrect')
  document.querySelector('#feedback').textContent=(correct?'Correct. ':'Try again. ')+p.check[4]
  if(correct){
   if(!done){state.passed.push(id(i,j));save()}
   document.querySelectorAll('#options .choice').forEach(el=>el.setAttribute('aria-disabled','true'))
   if(!preview)document.querySelector('progress').value=state.passed.length
   advance()
  }
  if(correct){
   const next=document.querySelector('#move .primary')
   next.setAttribute('aria-describedby','feedback')
   next.focus()
  }
 })
}
function labPass(i){
 if(!preview&&!state.labs.includes(i)){state.labs.push(i);save()}
 const button=document.querySelector('#work')
 button.disabled=false;button.textContent='Open workbook case →'
}
function station(i){

 draw('<small>'+units[i].title+'</small><h1>Practice station</h1>'+btn('Review lessons','page('+i+',0)')+' '+btn(reviewing?'Results':'Course plan',reviewing?'results(false)':'menu()')+
 '<p>'+(i===1?'Open all nine labels. Compare each symbol with its class number.':'Practice the decision or go directly to the workbook.')+'</p><section id="studio"></section><button id="work" class="primary" onclick="caseFile('+i+')">Open workbook case →</button>')
 lab(i)

}
function caseFile(i){

 const w=units[i].exercise
 draw('<small>Workbook • Module '+(i+1)+'</small><h1>'+w[1]+'</h1><aside>'+w[2]+'</aside><p>Work on paper or enter your reasoning here. Use fictional data only. The comparison is for self-review. Your employer evaluates your practical work separately.</p>'+
 w.slice(3,6).map((t,j)=>'<label>'+(j+1)+'. '+t+'<textarea rows="3" maxlength="2000"></textarea></label>').join('')+
 (!preview&&complete(i)?'':caseChecks(i))+'<nav aria-label="Workbook actions">'+btn('Course plan','menu()')+btn('Review lessons','page('+i+',0)')+primary('Compare my work','compareCase('+i+')')+'</nav><div id="rubric"></div>')
 document.querySelectorAll('textarea').forEach((el,j)=>{
   if(preview)return
   el.value=state.notes[id(i,j)]||''
   el.oninput=()=>{state.notes[id(i,j)]=el.value;save()}
 })
 if(preview||complete(i))compareCase(i,false)
}
function compareCase(i,move=true){
 if(!preview&&!complete(i)&&!verifyCase(i))return
 const r=document.querySelector('#rubric')
 r.innerHTML='<section><small>Self-review</small><p>'+units[i].exercise[6]+'</p><p>Mark any differences on your worksheet and explain your corrected decision to the trainer.</p></section>'+
 primary('I reviewed my work →','finishUnit('+i+')')
 if(move)focusReadingTarget(r.querySelector('section'))
}
function finishUnit(i){
 if(preview)return menu()
 if(!preview&&!complete(i)&&!verifyCase(i))return
 if(!complete(i)){state.cases.push(i);save()}
 if(reviewing)return results(false)
 menu()
}
const questions=exam.map(([module,prompt,correct])=>({module,prompt,correct}))
const answerKey=questions.map(q=>q.correct)
let order,step,round
function ready(){
 return !preview&&state?.cases.length===11&&state.passed.length===50&&state.labs.length===11
}
function test(){
 if(!ready())return
 const pending=examPolicy.next(answerKey,state.attempts)
 if(!pending.length)return
 reviewing=false
 order=shuffled(pending)
 step=0
 round=[]
 // Commit only complete rounds. An interrupted retest keeps the last graded result.
 ask()
}
function ask(){
 const idx=order[step],item=exam[idx]
 const stage=state.attempts.length?'Missed questions':'Final exam'
 draw('<small>'+stage+' · '+(step+1)+' of '+order.length+' · Attempt '+(state.attempts.length+1+(state.legacyAttempts||0))+'</small><progress aria-label="Exam question" value="'+(step+1)+'" max="'+order.length+'"></progress><h1>'+item[1]+'</h1><div id="options"></div>')
 options(item.slice(2),v=>{
   round.push([idx,v])
   if(++step<order.length)return ask()
   state.attempts.push(round)
   state.finished=true
   state.date=new Date().toLocaleDateString('en-US',{dateStyle:'long'})
   save()
   results(true)
 })
}
function showReview(){focusReadingTarget(document.querySelector('#review h2'))}
function results(auto=false){
 if(!ready()||!state.finished)return
 const score=examPolicy.score(answerKey,state.attempts)
 if(!score.complete)return
 reviewing=true
 const attempt=state.attempts.length+(state.legacyAttempts||0)
 const retry=primary('Retest missed questions ('+score.missed.length+')','test()')
 const summary='<div class="screen"><small>Final exam • Attempt '+attempt+'</small>'+
  '<h1>'+(score.passed?'Passed':'Below passing score')+' · '+score.percent+'%</h1>'+
  '<p>'+score.correct+' of '+score.total+' correct overall. Passing score is '+examPolicy.minimum+'%.</p>'+
  (score.passed?'<p>Your certificate is ready. Review all answers below.</p>':
  '<p>Your correct answers carry forward. Retry only the questions you missed. You need '+(examPolicy.required(score.total)-score.correct)+' more correct to pass.</p><nav aria-label="Exam retest">'+retry+'</nav>')+
  '<nav aria-label="Answer review shortcut">'+btn('Review answers','showReview()')+'</nav></div>'
 const review='<div class="screen" id="review"><h2>Answer review</h2><p>Questions are shown in their original order. Filters use your latest answers.</p><div id="reviewBody"></div><nav aria-label="Review actions">'+(score.passed?'':retry)+btn('Back to score','focusReadingTarget(app.querySelector(&quot;h1&quot;))')+'</nav></div>'
 const certificate='<div class="certificate"><br><small>Warehouse hazmat • 49 CFR</small><h1>Certificate of course completion</h1><strong></strong><p id="org"></p><p>completed the knowledge course</p><h2>From order to outbound truck</h2><p>Domestic highway • Non-bulk warehouse operations<br>50 lessons covering safety, security, classification, packaging,<br>hazard communication, shipping papers and loading</p><section>Final exam passed • '+score.correct+' / '+score.total+' correct ('+score.percent+'%)<br>Completed '+state.date+'<br>WH-49 • Pilot 0.4 • Attempt '+attempt+'</section><p>Knowledge assessment only. Employer certification of training and testing for assigned functions is separate under 49 CFR § 172.704(d).</p><br></div><nav aria-label="Certificate actions">'+primary('Print certificate or save PDF','window.print()')+btn('Exit','start()')+btn('Clear this session',remember?'erase()':'start()')+'</nav>'
 draw(summary+(score.passed?certificate:'')+review)
 renderReview(document.querySelector('#reviewBody'),questions,state.attempts,i=>page(i,0))
 if(!score.passed)return
 document.querySelector('strong').textContent=state.student
 document.querySelector('#org').textContent=state.company
 document.querySelector('.certificate').classList.toggle('compact',state.student.length>30||state.company.length>48)
 if(auto)window.print()
}
function printBook(){
 const sheet=document.createElement('div')
 sheet.id='book'
 sheet.innerHTML=units.map(({exercise:w,pages},i)=>'<div class="sheet"><small>WH-49 • Learner workbook • '+(i+1)+' / 11</small><h1>'+w[1]+'</h1><p>Name ________________________________ Date __________________</p><aside>'+w[2]+'</aside>'+w.slice(3,6).map((q,n)=>'<h3>'+(n+1)+'. '+q+'</h3><div class="lines"></div>').join('')+'<footer>49 CFR • '+[...new Set(pages.flatMap(p=>p.refs.split(' ')))].map(x=>'§ '+x).join(' · ')+'<p>Trainer observation _____________________________ Initials __________</p></footer></div>').join('')
 document.body.append(sheet)
 const style=document.createElement('style')
 style.textContent='@page{size:letter portrait;margin:.55in}@media print{main{display:none}#book{display:block}.sheet{break-after:page}.sheet:last-child{break-after:auto}.sheet h3{font-size:11pt;line-height:1.3}.sheet h1{font-size:21pt}.lines{height:28mm;background:repeating-linear-gradient(white 0,white 8mm,#8aaca8 8mm,#8aaca8 8.25mm)}.sheet footer{font-size:9pt}}'
 sheet.append(style)
 window.addEventListener('afterprint',()=>sheet.remove(),{once:true})
 window.print()
}
start()
