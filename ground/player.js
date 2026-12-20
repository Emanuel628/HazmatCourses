const ground=document.getElementById('ground')
const sections=['What','Why it matters','Terminology','Read the rule','How it works','Demonstration','Worked example','Practice','Assess your work','Recap','Lesson complete','Optional check']

const vocabulary={IBR:'incorporation by reference',OECD:'Organisation for Economic Co-operation and Development',DC:'District of Columbia',USA:'United States of America',US:'United States',IB:'intermediate bulk container provision',TP:'portable tank provision',UN:'United Nations identification prefix',ID:'identification',PG:'packing group',RQ:'reportable quantity',PPE:'personal protective equipment',DOT:'Department of Transportation',PHMSA:'Pipeline and Hazardous Materials Safety Administration',CFR:'Code of Federal Regulations',HMR:'Hazardous Materials Regulations',NRC:'National Response Center',SDS:'safety data sheet',HM:'hazardous materials',L:'liters',kg:'kilograms',mm:'millimeters',Wh:'watt-hours','°C':'degrees Celsius',IBC:'intermediate bulk container',ERG:'Emergency Response Guidebook',NA:'North America identification prefix'}
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const button=(text,fn,cls='')=>'<button type="button" class="'+cls+'" onclick="'+fn+'">'+esc(text)+'</button>'
const primary49=(text,fn)=>button(text,fn,'action')
const note=()=>'<div id="saveStatus" role="status"></div>'
const key49='ground-2026-12-v1:profile:'
let learner='',review=false,view=null,failed=false
const fresh=()=>({pos:[0,0,0],seen:{},notes:{},demo:{},answers:{},rounds:[],scroll:{},screen:'lesson'})
let record=fresh(),sandbox=fresh()
const current=()=>review?sandbox:record
function save49(){
 if(!learner||review)return
 try{localStorage.setItem(key49+learner,JSON.stringify(record));failed=false}
 catch{failed=true}
 const el=document.getElementById('saveStatus')
 if(el)el.innerHTML=failed?'Progress could not be saved. Keep this tab open. '+button('Retry save','save49()'):''
}
function render49(content){
 view=null
 ground.innerHTML=content+note()
 document.title=ground.querySelector('h1').textContent+' | Hazmat Courses'
 document.querySelectorAll('header nav a').forEach(a=>a.removeAttribute('aria-current'))
 window.scrollTo(0,0)
 ground.querySelector('h1').tabIndex=-1
 ground.querySelector('h1').focus({preventScroll:true})
 if(failed&&!review)save49()
}
function frames(d){return [1,1,1,1,d.read.length,1,1,1,1,1,1,2]}
function complete49(i){
 const d=lessons[i]
 return frames(d).slice(0,10).every((n,s)=>Array.from({length:n},(_,p)=>record.seen[d.id+'-'+s+'-'+p]).every(Boolean))
}
const count49=()=>lessons.filter((_,i)=>complete49(i)).length
function hub(){
 view=null
 review=false
 let saved=''
 try{saved=localStorage.getItem('ground-last')||''}catch{}
 render49('<a href="#courses">← Course catalog</a><h1>49 CFR · Ground transportation</h1><p>Title 49 of the Code of Federal Regulations for warehouse teams preparing non-bulk shipments by highway in the United States.</p><p><b>16 modules · 54 lessons · 40 exam questions</b><br>Plan for about 12 hours. Work at your own pace.</p><section class="panel"><h2>Open training pilot</h2><p>Use a unique learner name on a private device. This browser saves your place, work and results under that name. Anyone using this browser can open it. Clearing site data removes it.</p><form id="profile"><label>Learner name <input required maxlength="60" value="'+esc(learner||saved)+'"></label><button class="action">Start or resume →</button></form>'+button('Review entire course without saving','browse49()')+'</section><p>Use empty training props only. This pilot awaits independent review and learner testing. Your employer must address site procedures, applicable job duties, testing and certification. '+link(liveRule('172.704'),'Training requirements')+'</p>')
 document.getElementById('profile').onsubmit=e=>{
  e.preventDefault()
  const input=e.target.querySelector('input')
  learner=input.value.trim()
  if(!learner){input.value='';input.reportValidity();return}
  record=fresh()
  try{record=JSON.parse(localStorage.getItem(key49+learner)||'null')||fresh();localStorage.setItem('ground-last',learner)}catch{failed=true}
  save49();resume49()
 }
}
function resume49(){
 review=false
 if(record.screen==='exam')return exam49()
 if(record.screen==='results')return results49()
 if(record.screen==='outline')return outline()
 lesson(...record.pos,true)
}
function browse49(){review=true;sandbox=fresh();outline()}
function outline(){
 const count=count49()
 render49('<h1>'+(review?'Course review':'Course outline')+'</h1><p>'+(review?'Browse freely. Review does not change your training record.':esc(learner)+' · '+count+' of 54 lessons completed. Review any lesson without changing your bookmark.')+'</p><div class="controls">'+button('Course home','hub()')+(review?button('Exit review',learner?'resume49()':'hub()'):primary49('Resume','lesson(...record.pos,true)')+button('Review without saving','browse49()'))+(review?button('Preview final exam','preview49()'):count===54?primary49(record.rounds.length?'Exam results':'Start final exam',record.rounds.length?'results49()':'begin49()'):'')+'</div>'+
 modules.map((name,k)=>'<details class="unit"><summary>Module '+(k+1)+' · '+esc(name)+'</summary>'+lessons.map((d,i)=>Number(d.id.split('.')[0])===k+1?button(d.id+' '+d.title+(!review&&complete49(i)?' ✓':''),'lesson('+i+')'):'').join('')+'</details>').join('')+atlas()+
 (!review?button('Delete my saved training on this device','remove49()'):''))
}
function remove49(){
 if(!confirm('Delete this profile and its progress on this device?'))return
 try{localStorage.removeItem(key49+learner);localStorage.removeItem('ground-last')}catch{return alert('Unable to remove saved data.')}
 learner='';record=fresh();hub()
}
function terms(d){
 const all=JSON.stringify(d)
 return Object.entries(vocabulary).filter(([key])=>new RegExp('(^|[^a-zA-Z])'+key+'([^a-zA-Z]|$)').test(all)).map(([k,v])=>'<li>'+v+' ('+k+')</li>').join('')
}
function progress49(d,s,p){
 const [m,l]=d.id.split('.')
 const n=lessons.filter(x=>x.id.split('.')[0]===m).length
 return '<div class="position">'+(review?'Review · ':'')+'Module '+m+'/16 · Lesson '+l+'/'+n+' · Section '+Math.min(s+1,10)+'/10 · '+sections[s]+' · Page '+(p+1)+'/'+frames(d)[s]+'</div>'
}
const pageKey=(i,s,p)=>lessons[i].id+'-'+s+'-'+p
function lesson(i,s=0,p=0,restore=false){
 const d=lessons[i],r=current(),key=pageKey(i,s,p)
 const sizes=frames(d)
 r.pos=[i,s,p];r.screen='lesson';r.pageId=key
 if(s<10)r.seen[key]=true
 save49()
 const prev=p&&s!==11?[i,s,p-1]:s?[i,s-1,sizes[s-1]-1]:[i-1,10,0]
 const next=p+1<sizes[s]?[i,s,p+1]:[i,s+1,0]
 const before=i||s?button('← Previous Page','lesson('+prev+')'):''
 let controls=before+primary49('Next →','lesson('+next+')')
 const intro='<h2>'+esc(d.term)+'</h2><p>'+esc(d.def)+'.</p>'
 const ref=[...new Set([d.section,...d.refs])].map(x=>link(liveRule(x),'§ '+x)).join(' · ')
 const text=t=>'<p>'+esc(t)+'</p>'
 const cumulative={13:'A · New hire',20:'B · Dock alarm',29:'C · Route change',38:'D · Packaging choice',46:'E · Document audit',52:'F · Receiving'}
 let body=''
 if(s===0)body=intro+'<div class="callout">'+esc(i===0?d.read[0]:d.purpose)+'</div>'+text('Follow the demonstration, then try a new case yourself. You can return to any page.')
 if(s===1)body=text(d.steps[0][1])+text(d.steps[2][1])
 if(s===2)body=intro+'<ul>'+terms(d)+'</ul>'
 if(s===3)body='<h2>Title 49 · Section '+d.section+'</h2><p>Find these words in the section. Read the surrounding conditions before applying them.</p><blockquote>'+esc(d.excerpt)+'</blockquote><p>Federal regulation excerpt · December 17, 2026</p>'+ref+text('In this lesson, focus on '+d.term.toLowerCase()+'. '+d.purpose)
 if(s===4)body=text(d.read[p])+(sizes[s]>1?'<progress aria-label="Explanation pages read" value="'+(p+1)+'" max="'+sizes[s]+'"></progress>':'')
 if(s===5)body=scene(i)+'<div class="steps">'+d.steps.map(([title],k)=>button((k+1)+' · '+title,'reveal49('+k+')')).join('')+'</div><div id="stepInfo" class="callout" aria-live="polite"></div>'
 if(s===6)body='<h2>At the warehouse</h2>'+text(d.example)+text(d.q)+'<div class="callout"><b>'+esc(d.y)+'</b>'+text(d.why)+'</div>'
 if(s===7)body=(cumulative[i]?'<h2>Cumulative exercise '+cumulative[i]+'</h2>':'')+text(d.practice)+ '<label>Write your decision and the evidence you used. Compare it on the next page.<textarea id="work49" rows="5">'+esc(r.notes[i])+'</textarea></label>'
 if(s===8)body='<h2>Compare your reasoning</h2>'+text(d.practice)+text(r.notes[i]||'If you worked on paper, keep your answer beside you.')+'<div class="callout">'+text(d.solution)+'</div>'+text('Check the decision, the evidence and the reason. Return to practice to correct any differences.')
 if(s===9)body=intro+text(d.why)+text(d.quiz[3])+ref
 if(s===10){
 const done=complete49(i)
 body='<h2>'+(review?'Completion preview':done?'✓ Lesson Complete!':'Lesson review')+'</h2>'+text('Module '+d.id.split('.')[0]+' · Lesson '+d.id.split('.')[1]+' — '+d.title)+text(review?'This preview earns no credit.':done?"You've successfully completed this lesson.":'Visit the remaining pages to complete this lesson.')+'<h2>What you’ve learned</h2><ul><li>'+esc(d.def)+'</li><li>'+esc(d.why)+'</li><li>'+esc(d.steps[2][1])+'</li></ul><h2>Test Your Knowledge (Optional)</h2><p>Two questions. Retry freely or skip without penalty.</p>'
 const more=lessons[i+1]
 controls=before+button('Test Your Knowledge','lesson('+i+',11,0)')+(more?primary49(more.id.endsWith('.1')?'Continue to Module '+more.id.split('.')[0]+' →':'Continue to Next Lesson →','lesson('+(i+1)+')'):review?button('Preview final exam','preview49()'):count49()===54?primary49(record.rounds.length?'Exam results':'Start Final Exam',record.rounds.length?'results49()':'begin49()'):button('Find remaining lessons','outline()'))
 }
 if(s===11){
 const [q,y,no]=p?d.quiz:[d.q,d.y,d.no]
 body='<h2>'+esc(q)+'</h2><div id="options49">'+((i+p)%2?[y,no]:[no,y]).map(v=>button(v,'check49('+(v===y)+')')).join('')+'</div><p role="status" id="feedback49"></p>'
 controls=button('Return to completion','lesson('+i+',10)')+(p?button('← Previous question','lesson('+i+',11,0)'):primary49('Next question →','lesson('+i+',11,1)'))
 }
 render49(progress49(d,s,p)+'<div class="controls">'+button('Course outline','outline()')+'<label>Go to <select id="jump">'+sections.map((name,k)=>'<option value="'+k+'" '+(k===s?'selected':'')+'>'+name+'</option>').join('')+'</select></label></div><h1>'+esc(d.title)+'</h1><article>'+body+'</article><div class="controls">'+controls+'</div>')
 document.getElementById('jump').onchange=e=>lesson(i,+e.target.value)
 if(s===5){
  reveal49(r.demo[i]||0)
  if(i>=25&&i<=29){
   activateHmt(i-3)
   const select=document.getElementById('chemical'), cells=document.getElementById('cells')
   const prior=r.demo['row'+i]
   if(prior){select.value=prior[0];select.onchange();cells.children[prior[1]].click()}
   const remember=()=>{
    const index=[...cells.children].findIndex(b=>b.getAttribute('aria-pressed')==='true')
    r.demo['row'+i]=[select.value,index];save49()
   }
   select.addEventListener('change',remember)
   cells.previousElementSibling.addEventListener('change',remember)
   cells.addEventListener('click',remember)
  }
 }
 if(s===7)document.getElementById('work49').oninput=e=>{r.notes[i]=e.target.value;save49()}
 if(s===11&&key in r.answers)check49(r.answers[key])
 view=key
 if(restore)window.scrollTo(0,r.scroll[key]||0)
}
function reveal49(k){
 const r=current(),i=r.pos[0]
 r.demo[i]=k
 ground.querySelectorAll('.steps button').forEach((b,n)=>b.setAttribute('aria-pressed',String(n===k)))
 document.getElementById('stepInfo').textContent=lessons[i].steps[k][1];save49()
}
function check49(ok){
 const r=current(),[i,s,p]=r.pos,d=lessons[i]
 r.answers[pageKey(i,s,p)]=ok
 document.getElementById('feedback49').textContent=(ok?'Correct. ':'Try again. ')+(p?d.quiz[3]:d.why)
 save49()
}
window.addEventListener('scroll',()=>{if(view&&!ground.hidden){current().scroll[view]=window.scrollY;save49()}},{passive:true})
const answer49=final.map(x=>x[2])
function preview49(){
 render49('<h1>Exam preview</h1>'+button('Course outline','outline()')+final.map(([i,q,y,n,why],j)=>'<article><h2>'+(j+1)+' · '+esc(q)+'</h2><p>'+esc(y)+' / '+esc(n)+'</p><details><summary>Explanation</summary>'+esc(y)+' · '+esc(why)+'</details></article>').join(''))
}
function begin49(){
 if(review||count49()!==54)return
 if(!record.test){
 const ids=examPolicy.next(answer49,record.rounds)
 if(!ids.length)return results49()
 record.test={ids,choices:{},reverse:ids.map(()=>Math.random()<.5),at:0}
 }
 exam49()
}
function exam49(){
 const t=record.test,j=t.at,k=t.ids[j],[i,q,y,n]=final[k]
 record.screen='exam';save49()
 const choices=t.reverse[j]?[n,y]:[y,n]
 render49('<div class="position">Module 16/16 · Final exam · Question '+(j+1)+'/'+t.ids.length+'</div><h1>'+esc(q)+'</h1><p>Pass with 32 of 40 correct overall. Choose an answer, then continue.</p><div id="options49">'+choices.map((v,z)=>button(v,'choose49('+z+')')).join('')+'</div><div class="controls">'+(j?button('← Previous','move49(-1)'):'')+primary49(j===t.ids.length-1?'Submit answers':'Next →','move49(1)')+button('Save and exit','hub()')+'</div><p role="status" id="alert49"></p>')
 if(k in t.choices)choose49(choices.indexOf(t.choices[k]))
}
function choose49(z){
 const t=record.test,k=t.ids[t.at]
 t.choices[k]=final[k][2+(t.reverse[t.at]?1-z:z)]
 ground.querySelectorAll('#options49 button').forEach((b,j)=>b.setAttribute('aria-pressed',String(z===j)))
 document.getElementById('alert49').textContent='Answer selected.'
 save49()
}
function move49(delta){
 const t=record.test
 if(delta>0&&!(t.ids[t.at] in t.choices)){document.getElementById('alert49').textContent='Select an answer first.';return}
 if(t.at+delta<t.ids.length){t.at+=delta;return exam49()}
 record.rounds.push(t.ids.map(k=>[k,t.choices[k]]));record.test=null
 record.date=new Date().toLocaleDateString('en-US',{dateStyle:'long'})
 results49()
}
function results49(){
 const score=examPolicy.score(answer49,record.rounds)
 if(!score.complete||count49()!==54||review)return
 record.screen='results';save49()
 render49('<h1>'+(score.passed?'Passed':'Below 80%')+' · '+score.percent+'%</h1><p>'+score.correct+' of 40 correct. Results use your latest answer to each question.</p>'+
 (score.passed?'<section class="cert"><h2>Certificate of course completion</h2><p>'+esc(learner)+'</p><h2>49 CFR · Warehouse ground transportation</h2><p>54 lessons · Non-bulk domestic highway pilot</p><p>'+esc(record.date)+' · '+score.percent+'% · Attempt '+record.rounds.length+'</p><p>Knowledge course only. Employer certification of training and testing is separate under 49 CFR § 172.704.</p></section>'+primary49('Print or save certificate','window.print()'):primary49('Retest missed questions ('+score.missed.length+')','begin49()'))+
 button('Course outline','outline()')+'<h2>Answer review</h2>'+final.map(([i,q,y,n,why],k)=>'<article><b>'+(k+1)+' · '+(score.answers.get(k)===y?'Correct':'Incorrect')+'</b><h3>'+esc(q)+'</h3>'+record.rounds.map((round,j)=>{const pair=round.find(x=>x[0]===k);return pair?'<p>Attempt '+(j+1)+' · '+esc(pair[1])+'</p>':''}).join('')+'<p>Correct answer · '+esc(y)+'</p><p>'+esc(why)+'</p>'+button('Review lesson '+lessons[i].id+' · Example','review=true;lesson('+i+',6)')+'</article>').join(''))
}
