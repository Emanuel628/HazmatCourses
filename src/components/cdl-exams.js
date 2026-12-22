(()=>{
const get=id=>document.getElementById(id)
const engine=cdlEngine()
const pool=/* EASY_BANK */ []
const test=get('cdlTest'),results=get('cdlResults')
const flag=get('cdlFlag'),flags=get('cdlFlags')
const marked=new Set()
let bank=[],index=0,answers=[]

function showFlags(){
  flags.replaceChildren()
  flags.hidden=!marked.size
  if(marked.size)flags.append('Review ')
  for(const i of [...marked].sort((a,b)=>a-b)){
    const button=document.createElement('button')
    button.type='button'
    button.textContent='Question '+(i+1)
    button.onclick=()=>{index=i;render()}
    flags.append(button)
  }
}
flag.onchange=()=>{
  if(flag.checked)marked.add(index)
  else marked.delete(index)
  showFlags()
}
function render(){
  get('cdlCounter').textContent='Question '+(index+1)+' of '+bank.length
  get('cdlProgress').value=index+1
  flag.checked=marked.has(index)
  const q=bank[index],f=get('cdlQuestion')
  const legend=document.createElement('legend')
  legend.textContent=q.q
  f.replaceChildren(legend)
  q.a.forEach((a,i)=>{
    const label=document.createElement('label'),input=document.createElement('input')
    input.type='radio'
    input.name='cdlAnswer'
    input.value=i
    input.required=true
    input.checked=answers[index]===i
    input.onchange=()=>{answers[index]=i}
    label.append(input,' '+String.fromCharCode(65+i)+'. '+a)
    f.append(label)
  })
  get('cdlPrev').disabled=index===0
  get('cdlNext').textContent=index===bank.length-1?'Submit exam':'Next'
  legend.tabIndex=-1
  legend.focus()
}
function start(){
  get('cdlIntro').hidden=false
  get('cdlSetup').hidden=true
  results.hidden=true
  test.hidden=false
  bank=engine.select(pool,5,bank)
  get('cdlProgress').max=bank.length
  index=0
  answers=[]
  marked.clear()
  showFlags()
  render()
}
window.startGuestCdlExam=start
get('cdlPrev').onclick=()=>{if(index>0){index--;render()}}
test.addEventListener('submit',e=>{
  e.preventDefault()
  if(index<bank.length-1){index++;render();return}
  const missing=bank.findIndex((q,i)=>answers[i]===undefined)
  if(missing>=0){index=missing;render();return}
  test.hidden=true;
results.hidden=false;
get('cdlIntro').hidden=true;
const {score,percent,passed}=engine.grade(bank,answers);
get('cdlResultTitle').textContent=passed?'Passed':'Not passed';
get('cdlPercent').textContent=percent+'%';
get('cdlScoreRing').dataset.level=percent>=80?'green':percent>=60?'yellow':percent>=40?'orange':'red';
const ring=get('cdlRingFill');
ring.style.transition='none';
ring.setAttribute('stroke-dasharray','0 100');
ring.style.strokeDasharray='0 100';
ring.getBoundingClientRect();
ring.style.transition='';
ring.style.strokeDasharray=percent+' '+(100-percent);
get('cdlScore').textContent=score+' of '+bank.length+' correct';
const account=results.querySelector('.cdl-account');
const message=percent<80?['Build your confidence before test day','Need a little more practice? Create a FREE account to access longer exams, choose your difficulty and strengthen your knowledge before the real test.']:percent<90?['You passed. Keep building on your progress.','You reached the passing score! Create a FREE account to challenge yourself with longer exams and turn a passing score into a confident performance.']:['Great score! Take your knowledge further.','You’ve demonstrated a strong understanding. Create a FREE account to tackle more challenging questions and prepare for test day with longer practice exams.'];
account.querySelector('h3').textContent=message[0];
account.querySelector('p').textContent=message[1];
const review=get('cdlReview');
review.replaceChildren();
const summary=new Map();
bank.forEach((q,i)=>{const topic=q.topic||'Foundational knowledge';
const stat=summary.get(topic)||[0,0];
stat[1]++;
if(q.key===answers[i])stat[0]++;
summary.set(topic,stat)});
const breakdown=get('cdlSubjects');
breakdown.replaceChildren();
for(const [topic,[correct,total]] of summary){const row=document.createElement('div');
row.className='cdl-subject-row';
const name=document.createElement('span');
name.textContent=topic;
const count=document.createElement('strong');
count.textContent=correct+' / '+total;
const pct=correct/total*100;
const bar=document.createElement('div');
bar.className='cdl-subject-track';
bar.dataset.level=pct>=80?'green':pct>=60?'yellow':pct>=40?'orange':'red';
bar.setAttribute('role','progressbar');
bar.setAttribute('aria-valuemin','0');
bar.setAttribute('aria-valuemax',String(total));
bar.setAttribute('aria-valuenow',String(correct));
bar.setAttribute('aria-label',topic+': '+correct+' of '+total+' correct');
const fill=document.createElement('span');
fill.className='cdl-subject-fill';
bar.append(fill);
row.append(name,count,bar);
breakdown.append(row);
bar.getBoundingClientRect();
fill.style.width=pct+'%';
if(correct===0)bar.classList.add('cdl-subject-zero')}bank.forEach((q,i)=>{const section=document.createElement('section');
section.className='cdl-review-item';
const title=document.createElement('h3');
title.textContent=(i+1)+'. '+q.q;
section.dataset.correct=String(q.key===answers[i]);
section.append(title);
q.a.forEach((a,j)=>{const p=document.createElement('p');
if(j!==q.key&&j!==answers[i])return;
p.textContent=(j===q.key?(j===answers[i]?'✓ Your answer — correct: ':'✓ Correct answer: '):'✗ Your answer: ')+a;
p.className=j===q.key?'cdl-correct':'cdl-wrong';
section.append(p)});
const why=document.createElement('p');
why.className='cdl-explanation';
why.textContent=q.why;
const link=document.createElement('a');
link.href='https://www.ecfr.gov/current/title-49/section-'+q.ref.split('(')[0];
link.target='_blank';
link.rel='noopener noreferrer';
link.textContent='49 CFR §'+q.ref;
section.append(why,link);
review.append(section)});
window.scrollTo(0,0);
get('cdlResultTitle').focus({preventScroll:true})});
get('cdlRetry').onclick=start;
})();
