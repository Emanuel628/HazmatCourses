// Live student workspace. Practice scores are intentionally not imported.
import {catalog} from "../components/catalog.mjs";
const accountTitles=Object.fromEntries(catalog.filter(c=>["ground","air","sea","forklift"].includes(c.id)).map(c=>[c.id,c.name]));
export const studentAccountPage= `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex"><title>My Learning | Hazmat Courses</title><link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20aria-hidden%3D%22true%22%20width%3D%2264%22%20height%3D%2264%22%20viewBox%3D%220%200%20100%20100%22%3E%0A%20%3Cpath%20fill%3D%22%23101b25%22%20stroke%3D%22white%22%20stroke-width%3D%222%22%20d%3D%22M50%202%2098%2050%2050%2098%202%2050Z%22%2F%3E%0A%20%3Cpath%20fill%3D%22%23ec3823%22%20d%3D%22M50%205%2072%2027%2050%2049%2028%2027Z%22%2F%3E%0A%20%3Cpath%20fill%3D%22%23ff9232%22%20d%3D%22M27%2028%2049%2050%2027%2072%205%2050Z%22%2F%3E%0A%20%3Cpath%20fill%3D%22%23ffdf1a%22%20d%3D%22M73%2028%2095%2050%2073%2072%2051%2050Z%22%2F%3E%0A%20%3Cpath%20fill%3D%22%23ffce32%22%20d%3D%22M50%2051%2072%2073%2050%2095%2028%2073Z%22%2F%3E%0A%20%3Cpath%20fill%3D%22%2312171a%22%20d%3D%22M49%2014q1%206-4%2010l-1-5q-11%2017%206%2019%2015-1%208-17l-3%205q0-7-6-12Z%22%2F%3E%0A%20%3Cpath%20fill%3D%22white%22%20d%3D%22M50%2023q1%204-3%206l-1-2q-4%208%204%209%208-1%204-9l-1%203Z%22%2F%3E%0A%20%3Cg%20fill%3D%22%2312171a%22%3E%0A%20%20%3Ccircle%20cx%3D%2273%22%20cy%3D%2250%22%20r%3D%223%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M68%2050h-9a14%2014%200%200%201%207-12l4.5%207.7Q68%2047%2068%2050m10%200h9a14%2014%200%200%200-7-12l-4.5%207.7Q78%2047%2078%2050m-7.5%204.3L66%2062q7%204%2014%200l-4.5-7.7q-2.5%201.4-5%200%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M46%2075v-3a7%207%200%201%201%208%200v3Z%22%2F%3E%0A%20%20%3Cg%20fill%3D%22%23ffce32%22%3E%3Ccircle%20cx%3D%2247%22%20cy%3D%2267%22%20r%3D%222%22%2F%3E%3Ccircle%20cx%3D%2253%22%20cy%3D%2267%22%20r%3D%222%22%2F%3E%3Cpath%20d%3D%22M50%2069l-1.5%203h3Z%22%2F%3E%3C%2Fg%3E%0A%20%20%3Cpath%20stroke%3D%22%2312171a%22%20stroke-width%3D%222%22%20d%3D%22M41%2083l18-6m-18%200%2018%206%22%2F%3E%0A%20%20%3Ccircle%20cx%3D%2227%22%20cy%3D%2250%22%20r%3D%226%22%20fill%3D%22none%22%20stroke%3D%22%2312171a%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M25%2049a8%208%200%200%201%200-15%206%206%200%201%200%204%200%208%208%200%200%201%200%2015Z%22%2F%3E%0A%20%20%3Cpath%20d%3D%22M25%2049a8%208%200%200%201%200-15%206%206%200%201%200%204%200%208%208%200%200%201%200%2015Z%22%20transform%3D%22rotate(120%2027%2050)%22%2F%3E%3Cpath%20d%3D%22M25%2049a8%208%200%200%201%200-15%206%206%200%201%200%204%200%208%208%200%200%201%200%2015Z%22%20transform%3D%22rotate(240%2027%2050)%22%2F%3E%0A%20%3C%2Fg%3E%0A%3C%2Fsvg%3E"><style>
*{box-sizing:border-box}body{margin:0;background:#f8f9fb;color:#172b45;font:1rem system-ui,sans-serif}header{background:#fff;border-bottom:1px solid #d9dfe7;padding:1rem max(1rem,calc((100% - 70rem)/2));display:flex;justify-content:space-between;align-items:center;gap:1rem}header a{font-weight:650;text-decoration:none}main{max-width:42rem;margin:clamp(1rem,5vh,3rem) auto;padding:1.5rem;background:white;border:1px solid #d9dfe7;border-radius:10px}h1{margin:0 0 1rem;font-size:1.7rem}h2{font-size:1.25rem}p{line-height:1.55}label{display:block;font-weight:600;margin-top:1rem}input{width:100%;font:inherit;padding:.7rem;border:1px solid #758294;border-radius:5px;margin:.4rem 0}button,.action{display:inline-block;font:inherit;font-weight:650;padding:.7rem 1rem;border:1px solid #bd881c;background:#f5c459;color:#172b45;border-radius:5px;cursor:pointer;text-decoration:none}form button{width:100%;margin-top:1rem}button:disabled{opacity:.65;cursor:not-allowed}a{color:#154977}.links{display:flex;flex-wrap:wrap;gap:.8rem;margin-top:1rem}.course{padding:1rem;border:1px solid #d9dfe7;border-radius:8px;margin:1rem 0}.course h2{margin:0 0 .7rem}#status{min-height:1.5em}input:focus-visible,a:focus-visible,button:focus-visible{outline:3px solid #16609c;outline-offset:3px}[hidden]{display:none!important}@media(max-width:45rem){main{margin:1rem}}.course p{overflow-wrap:anywhere}.course button,.course .action{margin:.3rem .3rem .3rem 0}.exam-options label{display:flex;align-items:flex-start;gap:.55rem;font-weight:400;margin:.6rem 0}.exam-options input{width:auto;margin:.3rem 0}.exam-options fieldset{border:1px solid #d9dfe7;border-radius:6px;margin:1rem 0;padding:1rem;min-width:0}.exam-options legend{font-weight:650}.review-item{border-left:3px solid #758294;padding-left:.8rem;margin:1rem 0}.review-item[data-correct="true"]{border-color:#237548}.review-item[data-correct="false"]{border-color:#b2382b}#printCertificate{overflow-wrap:anywhere}@media print{header,main>*:not(#printCertificate){display:none!important}main{max-width:none;margin:0;border:0;padding:0}#printCertificate button{display:none!important}}
@media screen{main{width:calc(100% - 2rem);margin-inline:auto;padding:clamp(1rem,4vw,2rem)}main>form label{margin-top:1.25rem}main>form input{margin:.5rem 0 0}main>form button{margin-top:1.5rem;min-height:44px}main>.links{gap:.75rem 1rem;margin-top:1.5rem}#status:not(:empty){margin-top:1rem;overflow-wrap:anywhere}}@media screen{main .course{padding:clamp(1rem,3vw,1.5rem);margin-block:1.5rem}main .course h2{margin-bottom:.75rem}main .course p{margin-block:.75rem}main .course button,main .course .action{margin:.5rem .5rem .25rem 0}main #printCertificate{margin-block:1.5rem}}</style></head><body><header><a href="/">Hazmat Courses</a><a href="/courses">Courses</a></header><main>
<section id="guest"><h1 id="heading">Student sign in</h1><p id="invitation" hidden>Use the email address your employer sent your training invitation to.</p>
<form id="credentials"><div id="names" hidden><label for="first">First name</label><input id="first" autocomplete="given-name" maxlength="80"><label for="last">Last name</label><input id="last" autocomplete="family-name" maxlength="80"></div>
<label for="email">Email address</label><input id="email" type="email" autocomplete="username" required maxlength="254"><div id="passwords"><label for="password">Password</label><input id="password" type="password" autocomplete="current-password" maxlength="128"></div>
<button id="submit" type="submit">Sign in</button></form>
<div class="links"><a href="?view=register" data-view="register">Create a free account</a><a href="?view=login" data-view="login">Sign in</a><a href="?view=reset" data-view="reset">Forgot password?</a><a href="?view=verify" data-view="verify">Resend verification email</a></div></section>
<section id="workspace" hidden><h1>My learning</h1><p>Your assigned courses appear here. You can check course access and completion records separately.</p><button id="claim" hidden>Accept training invitation</button><div id="courses"></div><p>Only released final assessments create course completion evidence. Course completion is not employer certification.</p><button id="logout">Sign out</button></section>
<p id="status" role="status" aria-live="polite"></p><section id="printCertificate" hidden></section></main><script>
(()=>{const $=id=>document.getElementById(id),status=$('status'),form=$('credentials'),submit=$('submit'),password=$('password');
let invitation=new URLSearchParams(location.hash.slice(1)).get('token')||(location.pathname==='/claim'?location.hash.slice(1):null);
if(!/^[a-f0-9]{64}$/.test(invitation||''))invitation=null;
history.replaceState(null,'',location.pathname+location.search);
$('invitation').hidden=!invitation;
let view='login',busy=false;
const views={login:['Student sign in','Sign in'],register:['Create student account','Create account'],reset:['Reset your password','Request reset link'],verify:['Verify your email','Resend verification email']};
function showView(value){view=Object.hasOwn(views,value)?value:'login';$('heading').textContent=views[view][0];document.title=views[view][0]+' | Hazmat Courses';submit.textContent=views[view][1];$('names').hidden=view!=='register';$('first').required=$('last').required=view==='register';$('passwords').hidden=!['login','register'].includes(view);password.required=!$('passwords').hidden;password.autocomplete=view==='register'?'new-password':'current-password';password.minLength=view==='register'?15:0;password.value='';status.textContent='';}
async function request(path,input){const options={cache:'no-store',credentials:'same-origin'};if(input!==undefined)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});const response=await fetch('/api/student/'+path,options);const result=await response.json();if(!response.ok)throw Object.assign(Error('Request rejected'),{status:response.status});return result;}
function error(e){return e.status===429?'Too many attempts. Try again shortly.':e.status===401?'Email or password is incorrect, or your email has not been verified.':e.status===400?'The request or invitation is invalid, expired or unavailable.':'Student accounts are temporarily unavailable. Try again later.';}
const titles=${JSON.stringify(accountTitles)};
const element=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
function certificateView(cert){
 const panel=$('printCertificate');panel.replaceChildren();
 panel.append(element('h1','Course completion certificate'),element('p',cert.withdrawnAt?'Withdrawn — historical record only':'Pathway: verified online course completion'));
 const dl=element('dl');
 for(const [label,value] of [['Learner',cert.employeeName],['Course',cert.title],['Provider',cert.provider],['Provider address',cert.providerAddress],['Completed (UTC)',cert.completedAt],['Assessment',cert.correct+' / '+cert.total],['Curriculum revision',cert.revision],['Assessment revision',cert.assessmentRevision],['Materials',cert.materials],['Evidence reference',cert.evidence],['Certificate reference',cert.reference],['Issued (UTC)',cert.issuedAt],...(cert.withdrawnAt?[['Withdrawn (UTC)',cert.withdrawnAt],['Reason',cert.withdrawalReason]]:[])]){
  dl.append(element('dt',label),element('dd',String(value??'')));
 }
 panel.append(dl,element('p','Online course completion only. This document is not employer certification or a determination of function-specific competency. The issuer’s current record remains authoritative.'));
 const close=element('button','Back to My learning');close.type='button';close.onclick=()=>{panel.hidden=true;$('workspace').hidden=false;};
 const print=element('button','Print certificate');print.type='button';print.onclick=()=>window.print();
 panel.append(close,' ',print);$('workspace').hidden=true;panel.hidden=false;panel.querySelector('h1').tabIndex=-1;panel.querySelector('h1').focus();
}
function appendCertificates(container,certs){
 for(const cert of certs??[]){const button=element('button',cert.withdrawnAt?'View withdrawn certificate':'View course completion certificate');button.type='button';button.onclick=()=>certificateView(cert);container.append(button);}
}
const finalLabels={unreleased:'The final assessment for this course has not been released.',locked:'Review all required lesson pages before starting the final assessment.',inactive:'Training access is inactive. Existing completion records are retained.',revision_conflict:'This assignment is bound to a different training revision. Contact support before continuing.'};
function renderFinal(panel,assignment,result){
 panel.replaceChildren();
 const heading=element('h3','Final assessment');heading.tabIndex=-1;panel.append(heading);heading.focus();
 if(Object.hasOwn(finalLabels,result.state)){panel.append(element('p',finalLabels[result.state]));if(result.state==='locked')panel.append(element('p',result.visited+' of '+result.required+' required pages presented.'));return;}
 if(!['ready','retry','passed'].includes(result.state)){panel.append(element('p','Final assessment is unavailable.'));return;}
 if(result.attempts>0)panel.append(element('p',(result.state==='passed'?'Passed':'Below 80%')+' · '+result.correct+' of '+result.total+' correct · '+result.attempts+' attempt(s).'));
 else panel.append(element('p','Score 80% or higher to pass. Correct answers are retained if a retry is needed.'));
 if(result.review?.length){
  const review=element('details');review.append(element('summary','Review your answers'));
  for(const item of result.review){const entry=element('div');entry.className='review-item';entry.dataset.correct=String(item.selected===item.correct);entry.append(element('p',(item.id+1)+'. '+item.prompt),element('p','Your answer: '+item.choices[item.selected]),element('p','Correct answer: '+item.choices[item.correct]),element('p',item.explanation));review.append(entry);}
  panel.append(review);
 }
 if(result.state==='passed'){appendCertificates(panel,result.certificates);return;}
 const exam=element('form');exam.className='exam-options';
 for(const q of result.questions){
  const field=element('fieldset');field.append(element('legend',(q.id+1)+'. '+q.prompt));
  q.choices.forEach((choice,i)=>{const label=element('label'),radio=element('input');radio.type='radio';radio.name='q'+q.id;radio.value=String(i);radio.required=true;label.append(radio,choice);field.append(label);});
  exam.append(field);
 }
 const button=element('button',result.state==='retry'?'Submit missed questions':'Submit final assessment');button.type='submit';
 const note=element('p');note.setAttribute('role','status');exam.append(button,note);panel.append(exam);
 let submission=null;
 exam.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  if(!submission){const data=new FormData(exam),answers={};for(const q of result.questions)answers[q.id]=Number(data.get('q'+q.id));submission={assignment,requestId:crypto.randomUUID(),answers};for(const radio of exam.querySelectorAll('input'))radio.disabled=true;}
  busy=true;button.disabled=true;note.textContent='Submitting…';
  try{const next=await request('final-submit',submission);renderFinal(panel,assignment,next);}
  catch(e){note.textContent=e.status===409?'The assessment state changed. Reopen the assessment to check the saved result.':'Submission could not be confirmed. Retry to check the same submission.';button.disabled=e.status===409;button.textContent='Retry submission';}
  finally{busy=false;}
 });
}
function renderForkliftFinal(panel,assignment,result){
 panel.replaceChildren();
 const heading=element('h3','Forklift final knowledge assessment');heading.tabIndex=-1;panel.append(heading);heading.focus();
 if(result.state==='passed'||result.state==='retry'){
  panel.append(element('p',result.correct+' of '+result.total+' correct — '+(result.state==='passed'?'Passed':'Not passed')));
  if(result.criticalMissed.length)panel.append(element('p','Review safety-critical objectives: '+result.criticalMissed.join(', ')));
  panel.append(element('p','Online theory only. Practical training, workplace evaluation and employer certification are separate requirements.'));
  const review=element('details');review.append(element('summary','Review your answers'));
  for(const item of result.review){const entry=element('div');entry.className='review-item';entry.dataset.correct=String(item.selected===item.correct);entry.append(element('p',(item.id+1)+'. '+item.prompt),element('p','Your answer: '+item.choices[item.selected]),element('p','Correct answer: '+item.choices[item.correct]),element('p',item.explanation));review.append(entry);}
  panel.append(review);
  if(result.state==='retry'){
   const retry=element('button','Retake final assessment');retry.type='button';
   retry.onclick=async()=>{if(busy)return;busy=true;retry.disabled=true;try{renderForkliftFinal(panel,assignment,await request('forklift-final-open',{assignment,retry:true}));}catch(e){status.textContent=error(e);}finally{busy=false;retry.disabled=false;}};
   panel.append(retry);
  }
  return;
 }
 if(result.state!=='ready'||!Array.isArray(result.questions)||result.questions.length!==40){panel.append(element('p','Final assessment unavailable.'));return;}
 panel.append(element('p','Answer all 40 questions. Passing requires 32 correct and all 13 safety-critical objectives.'));
 const exam=element('form');exam.className='exam-options';
 for(const q of result.questions){
  const field=element('fieldset');field.append(element('legend',(q.id+1)+'. '+q.prompt));
  q.choices.forEach((choice,i)=>{const label=element('label'),radio=element('input');radio.type='radio';radio.name='fk'+q.id;radio.value=String(i);radio.required=true;label.append(radio,choice);field.append(label);});
  exam.append(field);
 }
 const submit=element('button','Submit forklift final');submit.type='submit';
 const note=element('p');note.setAttribute('role','status');exam.append(submit,note);panel.append(exam);
 let submission=null;
 exam.onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  if(!submission){const data=new FormData(exam);submission={assignment,examId:result.examId,answers:result.questions.map(q=>Number(data.get('fk'+q.id)))};for(const radio of exam.querySelectorAll('input'))radio.disabled=true;}
  busy=true;submit.disabled=true;note.textContent='Saving result…';
  try{renderForkliftFinal(panel,assignment,await request('forklift-final-submit',submission));}
  catch(e){note.textContent=e.status===409?'This attempt was already submitted. Reopen the final assessment to view its result.':'Could not confirm the saved result. Retry the same submission.';submit.disabled=e.status===409;}
  finally{busy=false;if(note.textContent!=='This attempt was already submitted. Reopen the final assessment to view its result.')submit.disabled=false;}
 };
}
async function load(){try{const result=await request('learning');$('guest').hidden=true;$('workspace').hidden=false;$('claim').hidden=!invitation;$('courses').replaceChildren();$('printCertificate').hidden=true;$('printCertificate').replaceChildren();
if(!result.assignments.length)$('courses').append(element('p','You have no training assignments yet.'));
for(const assignment of result.assignments){const key=assignment.course;if(!Object.hasOwn(titles,key))continue;
 const section=element('section');section.className='course';section.append(element('h2',titles[key]),element('p',assignment.company),element('p',assignment.active?'Active training access':'Inactive training access'));
 if(key==='ground'&&assignment.active){
  section.append(element('p',assignment.visited+' course page(s) presented.'));
  const link=element('a',assignment.visited?'Resume course':'Open course');link.className='action';
  link.href='/courses/ground?assignment='+encodeURIComponent(assignment.assignment)+'#'+encodeURIComponent(assignment.lastRoute||'ground');section.append(link);
  const exam=element('button','Final assessment');exam.type='button';const panel=element('div');
  exam.onclick=async()=>{if(busy)return;busy=true;exam.disabled=true;try{renderFinal(panel,assignment.assignment,await request('final-state',{assignment:assignment.assignment}));}catch(e){status.textContent=error(e);}finally{busy=false;exam.disabled=false;}};
  section.append(exam,panel);
 }else if(key==='forklift'){
  if(assignment.active){
   const link=element('a','Open forklift theory');link.className='action';link.href='/courses/forklift/learn?assignment='+encodeURIComponent(assignment.assignment);section.append(link);
   const finalButton=element('button','Start / resume forklift final');finalButton.type='button';const finalPanel=element('div');
   finalButton.onclick=async()=>{if(busy)return;busy=true;finalButton.disabled=true;try{renderForkliftFinal(finalPanel,assignment.assignment,await request('forklift-final-open',{assignment:assignment.assignment,retry:false}));}catch(e){status.textContent=error(e);}finally{busy=false;finalButton.disabled=false;}};
   section.append(finalButton,finalPanel);
  }
  const history=element('button','Assessment results');history.type='button';const panel=element('div');panel.setAttribute('role','status');
  history.onclick=async()=>{if(busy)return;busy=true;history.disabled=true;panel.textContent='Loading results…';
   try{const result=await request('forklift-assessment-history',{assignment:assignment.assignment});panel.replaceChildren();
    if(!result.attempts.length)panel.append(element('p','No saved assessments yet.'));
    for(const attempt of result.attempts){const label=attempt.assessmentVersion.startsWith('forklift-final-')?'Final knowledge assessment':'Module '+attempt.assessmentVersion.split('-')[2];panel.append(element('p',label+' — '+attempt.correct+'/'+attempt.total+' · '+(attempt.passed?'Passed':'Not passed')+' · '+new Date(attempt.submittedAt).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})));}
   }catch(e){panel.textContent=error(e);}finally{busy=false;history.disabled=false;}
  };section.append(history,panel);
 }else if(assignment.active)section.append(element('p','This course is not yet available through the live learner course interface.'));
 appendCertificates(section,assignment.certificates);
 $('courses').append(section);
}document.title='My learning | Hazmat Courses';return true;
}catch(e){$('workspace').hidden=true;$('guest').hidden=false;if(e.status!==401)status.textContent=error(e);return false;}}
document.querySelectorAll('[data-view]').forEach(link=>link.addEventListener('click',e=>{if(busy)return;e.preventDefault();showView(link.dataset.view);}));
form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;busy=true;submit.disabled=true;status.textContent='Please wait…';const email=$('email').value;
try{if(view==='login'){await request('login',{email,password:password.value});form.reset();status.textContent='';await load();}
else if(view==='register'){await request('register',{email,password:password.value,first:$('first').value,last:$('last').value});form.reset();status.textContent='If your account needs verification, check your email for a link to set your sign-in password.';}
else{await request(view==='reset'?'request-password-reset':'resend-verification',{email});status.textContent='If an eligible account exists, a link will be sent to your email address.';}}
catch(e){status.textContent=error(e);}finally{password.value='';busy=false;submit.disabled=false;}});
$('claim').addEventListener('click',async()=>{if(!invitation||busy)return;busy=true;$('claim').disabled=true;try{await request('claim',{token:invitation});invitation=null;status.textContent='Training invitation accepted.';await load();}catch(e){status.textContent=error(e);}finally{busy=false;$('claim').disabled=false;}});
$('logout').addEventListener('click',async()=>{if(busy)return;busy=true;try{await request('logout',{});$('workspace').hidden=true;$('courses').replaceChildren();$('printCertificate').hidden=true;$('printCertificate').replaceChildren();$('guest').hidden=false;showView('login');status.textContent='Signed out.';}catch(e){status.textContent=error(e);}finally{busy=false;}});
showView(new URLSearchParams(location.search).get('view'));load();
})();
</script></body></html>`;
