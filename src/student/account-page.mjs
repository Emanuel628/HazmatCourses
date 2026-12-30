import {brandFavicon,compactLogo} from '../branding.mjs';
import {readFileSync} from 'node:fs';
import {studentFooter,hostedSiteFooterStyles} from '../components/site-footer.mjs';
const studentStyles=readFileSync(new URL('../../shared/live-student-layout.css',import.meta.url),'utf8');
const passwordFeedbackStyles=readFileSync(new URL('../../shared/password-feedback.css',import.meta.url),'utf8');
const passwordFeedbackScript=readFileSync(new URL('../components/password-feedback.js',import.meta.url),'utf8');
// Live student workspace. Practice scores are intentionally not imported.
import {catalog} from "../components/catalog.mjs";
const accountTitles=Object.fromEntries(catalog.filter(c=>["ground","air","sea","forklift"].includes(c.id)).map(c=>[c.id,c.name]));
export const studentAccountPage= `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex"><title>My Learning | 9 Diamonds</title><link rel="icon" href="${brandFavicon}"><style>${studentStyles}
${passwordFeedbackStyles}
${hostedSiteFooterStyles}</style></head><body><a class="skip" href="#main">Skip to main content</a><header><a href="/" aria-label="9 Diamonds home"><img src="${compactLogo}" alt="" width="36" height="36">9 Diamonds</a><a id="headerCourses" href="/courses">Courses</a></header><main id="main" tabindex="-1">
<section id="guest"><h1 id="heading">Student sign in</h1><p id="invitation" hidden>Use the email address your employer sent your training invitation to.</p>
<form id="credentials" novalidate><div id="names" hidden><label for="first">First name</label><input id="first" autocomplete="given-name" maxlength="80"><label for="last">Last name</label><input id="last" autocomplete="family-name" maxlength="80"></div>
<label for="email">Email address</label><input id="email" type="email" autocomplete="username" required maxlength="254"><div id="passwords"><label for="password">Password</label><div class="password-row"><input id="password" data-password-primary type="password" autocomplete="current-password" maxlength="128" aria-describedby="password-hint"><button type="button" id="togglePassword" aria-controls="password" aria-pressed="false">Show</button></div><div class="password-feedback" id="password-hint" data-password-feedback="password" hidden><div class="password-strength"><small>Password strength: <strong data-strength-label>Not entered</strong></small><meter min="0" max="5" value="0" aria-label="Estimated password strength"></meter></div><ul class="password-rules"><li data-rule="length">15–128 characters</li><li data-rule="upper">An uppercase letter</li><li data-rule="lower">A lowercase letter</li><li data-rule="number">A number</li><li data-rule="special">A special character</li></ul></div></div>
<div id="confirmation" hidden><label for="confirmPassword">Confirm password</label><div class="password-row"><input id="confirmPassword" type="password" autocomplete="new-password" minlength="15" maxlength="128" aria-describedby="confirm-password-hint"><button type="button" id="toggleConfirmPassword" aria-controls="confirmPassword" aria-pressed="false" aria-label="Show confirm password">Show</button></div><div class="password-feedback" id="confirm-password-hint" data-password-feedback="confirmPassword"><small data-password-match aria-live="polite"></small></div></div>
<button id="submit" type="submit">Sign in</button></form><p id="status" role="status" aria-live="polite"></p>
<div class="links" id="accountLinks"><a href="?view=register" data-view="register">Create a free account</a><a href="?view=login" data-view="login">Sign in</a><a href="?view=reset" data-view="reset">Forgot password?</a></div></section>
<section id="workspace" hidden><div class="workspace-heading"><div><h1>My learning</h1><p>Open your courses and review your training records.</p></div><button id="logout" type="button">Sign out</button></div><button id="claim" type="button" hidden>Accept training invitation</button><div id="courses"></div><p class="workspace-note">Only released final assessments create course completion evidence. Course completion is not employer certification.</p></section>
<section id="printCertificate" hidden></section></main>${studentFooter}<script>
${passwordFeedbackScript}
(()=>{const $=id=>document.getElementById(id),status=$('status'),form=$('credentials'),submit=$('submit'),password=$('password'),confirmation=$('confirmPassword');
let invitation=new URLSearchParams(location.hash.slice(1)).get('token')||(location.pathname==='/claim'?location.hash.slice(1):null);
if(!/^[a-f0-9]{64}$/.test(invitation||''))invitation=null;
history.replaceState(null,'',location.pathname+location.search);
$('invitation').hidden=!invitation;
let view='login',busy=false;
const views={login:['Student sign in','Sign in'],register:['Create student account','Create account'],reset:['Reset your password','Request reset link'],verify:['Verify your email','Resend verification email']};
function report(message,isError=false){status.toggleAttribute('data-error',isError);status.textContent=message;}
function setPasswordVisibility(input,button,visible,label){input.type=visible?'text':'password';button.textContent=visible?'Hide':'Show';button.setAttribute('aria-pressed',String(visible));button.setAttribute('aria-label',(visible?'Hide ':'Show ')+label);}
const passwordControls=[[password,$('togglePassword'),'password'],[confirmation,$('toggleConfirmPassword'),'confirm password']];
function clearPasswords(){for(const [input,button,label] of passwordControls){input.value='';input.setCustomValidity('');setPasswordVisibility(input,button,false,label);}updatePasswordFeedback(form);}
for(const [input,button,label] of passwordControls){button.onclick=()=>setPasswordVisibility(input,button,input.type==='password',label);for(const event of ['input','change'])input.addEventListener(event,()=>{if(view==='register')updatePasswordFeedback(form);});}
function showView(value){view=Object.hasOwn(views,value)?value:'login';const register=view==='register';$('heading').textContent=views[view][0];document.title=views[view][0]+' | 9 Diamonds';submit.textContent=views[view][1];$('names').hidden=!register;$('first').required=$('last').required=register;$('passwords').hidden=!['login','register'].includes(view);password.required=!$('passwords').hidden;password.autocomplete=register?'new-password':'current-password';password.minLength=register?15:0;$('confirmation').hidden=!register;confirmation.required=register;confirmation.disabled=!register;$('password-hint').hidden=!register;if(register)password.setAttribute('aria-describedby','password-hint');else password.removeAttribute('aria-describedby');clearPasswords();$('headerCourses').hidden=register;$('accountLinks').hidden=register;document.querySelectorAll('[data-view]').forEach(link=>link.hidden=register||link.dataset.view===view);report('');}
async function request(path,input){const options={cache:'no-store',credentials:'same-origin'};if(input!==undefined)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});const response=await fetch('/api/student/'+path,options);const result=await response.json();if(!response.ok)throw Object.assign(Error('Request rejected'),{status:response.status});return result;}
function error(e){return e.status===429?'Too many attempts. Try again shortly.':e.status===401?'Email or password is incorrect.':e.status===409?'An account already exists for this email. Sign in or request a password reset.':e.status===400?'The request or invitation is invalid, expired or unavailable.':'Student accounts are temporarily unavailable. Try again later.';}
const titles=${JSON.stringify(accountTitles)};
const element=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
function certificateView(cert){
 const returnFocus=document.activeElement;
 const panel=$('printCertificate');panel.replaceChildren();
 panel.append(element('h1','Course completion certificate'),element('p',cert.withdrawnAt?'Withdrawn — historical record only':'Pathway: verified online course completion'));
 const dl=element('dl');
 for(const [label,value] of [['Learner',cert.employeeName],['Course',cert.title],['Provider',cert.provider],['Provider address',cert.providerAddress],['Completed (UTC)',cert.completedAt],['Assessment',cert.correct+' / '+cert.total],['Curriculum revision',cert.revision],['Assessment revision',cert.assessmentRevision],['Materials',cert.materials],['Evidence reference',cert.evidence],['Certificate reference',cert.reference],['Issued (UTC)',cert.issuedAt],...(cert.withdrawnAt?[['Withdrawn (UTC)',cert.withdrawnAt],['Reason',cert.withdrawalReason]]:[])]){
  dl.append(element('dt',label),element('dd',String(value??'')));
 }
 panel.append(dl,element('p','Online course completion only. This document is not employer certification or a determination of function-specific competency. The issuer’s current record remains authoritative.'));
 const close=element('button','Back to My learning');close.type='button';close.onclick=()=>{panel.hidden=true;$('workspace').hidden=false;returnFocus?.focus();};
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
   retry.onclick=async()=>{if(busy)return;busy=true;retry.disabled=true;try{renderForkliftFinal(panel,assignment,await request('forklift-final-open',{assignment,retry:true}));}catch(e){report(error(e),true);}finally{busy=false;retry.disabled=false;}};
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
async function load(){try{const result=await request('learning');$('guest').hidden=true;$('workspace').hidden=false;$('headerCourses').hidden=false;$('workspace').insertBefore(status,$('courses'));$('claim').hidden=!invitation;$('courses').replaceChildren();$('printCertificate').hidden=true;$('printCertificate').replaceChildren();
if(!result.assignments.length){const empty=element('section');empty.className='empty-courses';const browse=element('a','Browse courses');browse.className='action';browse.href='/courses';empty.append(element('h2','No training assignments yet'),element('p','Your courses will appear here when training access is issued.'),browse);$('courses').append(empty);}
for(const assignment of result.assignments){const key=assignment.course;if(!Object.hasOwn(titles,key))continue;
 const section=element('section');section.className='course';const company=element('p',assignment.company);company.className='course-company';const access=element('p',assignment.active?'Active training access':'Inactive training access');access.className='course-access';access.dataset.active=String(assignment.active);section.append(element('h2',titles[key]),company,access);
 const actions=element('div');actions.className='course-actions';const panels=element('div');section.append(actions,panels);
 const addPanel=()=>{const panel=element('div');panel.className='course-panel';panels.append(panel);return panel;};
 if(key==='ground'&&assignment.active){
  section.insertBefore(element('p',assignment.visited+' course page(s) presented.'),actions);
  const link=element('a',assignment.visited?'Resume course':'Open course');link.className='action';
  link.href='/courses/ground?assignment='+encodeURIComponent(assignment.assignment)+'#'+encodeURIComponent(assignment.lastRoute||'ground');actions.append(link);
  const exam=element('button','Final assessment');exam.type='button';const panel=addPanel();
  exam.onclick=async()=>{if(busy)return;busy=true;exam.disabled=true;try{renderFinal(panel,assignment.assignment,await request('final-state',{assignment:assignment.assignment}));}catch(e){panel.textContent=error(e);panel.tabIndex=-1;panel.focus();}finally{busy=false;exam.disabled=false;}};
  actions.append(exam);
 }else if(key==='forklift'){
  if(assignment.active){
   const link=element('a','Open forklift theory');link.className='action';link.href='/courses/forklift/learn?assignment='+encodeURIComponent(assignment.assignment);actions.append(link);
   const finalButton=element('button','Start / resume forklift final');finalButton.type='button';const finalPanel=addPanel();
   finalButton.onclick=async()=>{if(busy)return;busy=true;finalButton.disabled=true;try{renderForkliftFinal(finalPanel,assignment.assignment,await request('forklift-final-open',{assignment:assignment.assignment,retry:false}));}catch(e){finalPanel.textContent=error(e);finalPanel.tabIndex=-1;finalPanel.focus();}finally{busy=false;finalButton.disabled=false;}};
   actions.append(finalButton);
  }
  const history=element('button','Assessment results');history.type='button';const panel=addPanel();panel.setAttribute('role','status');
  history.onclick=async()=>{if(busy)return;busy=true;history.disabled=true;panel.textContent='Loading results…';
   try{const result=await request('forklift-assessment-history',{assignment:assignment.assignment});panel.replaceChildren();
    if(!result.attempts.length)panel.append(element('p','No saved assessments yet.'));
    for(const attempt of result.attempts){const label=attempt.assessmentVersion.startsWith('forklift-final-')?'Final knowledge assessment':'Module '+attempt.assessmentVersion.split('-')[2];panel.append(element('p',label+' — '+attempt.correct+'/'+attempt.total+' · '+(attempt.passed?'Passed':'Not passed')+' · '+new Date(attempt.submittedAt).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})));}
   }catch(e){panel.textContent=error(e);}finally{busy=false;history.disabled=false;}
  };actions.append(history);
 }else if(assignment.active)section.append(element('p','This course is not yet available through the live learner course interface.'));
 appendCertificates(actions,assignment.certificates);if(!actions.childElementCount)actions.hidden=true;
 $('courses').append(section);
}document.title='My learning | 9 Diamonds';return true;
}catch(e){$('workspace').hidden=true;$('guest').hidden=false;$('guest').insertBefore(status,$('guest').querySelector('.links'));if(e.status!==401)report(error(e),true);return false;}}
document.querySelectorAll('[data-view]').forEach(link=>link.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();if(busy)return;history.replaceState(null,'',link.href);showView(link.dataset.view);$('heading').tabIndex=-1;$('heading').focus();}));
form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;if(view==='register')updatePasswordFeedback(form);if(!form.reportValidity())return;busy=true;submit.disabled=true;report('Please wait…');const email=$('email').value;
try{if(view==='login'){await request('login',{email,password:password.value});form.reset();report('');if(await load()){const heading=$('workspace').querySelector('h1');heading.tabIndex=-1;heading.focus();}else if(!status.textContent)report('Your student dashboard could not be opened. Sign in again.',true);}
else if(view==='register'){const result=await request('register',{email,password:password.value,first:$('first').value,last:$('last').value});if(result.authenticated!==true)throw Error('Registration not confirmed');form.reset();history.replaceState(null,'',location.pathname);showView('login');if(await load()){const heading=$('workspace').querySelector('h1');heading.tabIndex=-1;heading.focus();}else if(!status.textContent)report('Your account was created. Sign in to open your dashboard.',true);}
else{await request(view==='reset'?'request-password-reset':'resend-verification',{email});report('If an eligible account exists, a link will be sent to your email address.');}}
catch(e){report(error(e),true);}finally{clearPasswords();busy=false;submit.disabled=false;}});
$('claim').addEventListener('click',async()=>{if(!invitation||busy)return;busy=true;$('claim').disabled=true;try{await request('claim',{token:invitation});invitation=null;report('Training invitation accepted.');await load();}catch(e){report(error(e),true);}finally{busy=false;$('claim').disabled=false;}});
$('logout').addEventListener('click',async()=>{if(busy)return;busy=true;try{await request('logout',{});$('workspace').hidden=true;$('courses').replaceChildren();$('printCertificate').hidden=true;$('printCertificate').replaceChildren();$('guest').hidden=false;$('guest').insertBefore(status,$('guest').querySelector('.links'));showView('login');report('Signed out.');$('heading').tabIndex=-1;$('heading').focus();}catch(e){report(error(e),true);}finally{busy=false;}});
showView(new URLSearchParams(location.search).get('view'));load();
})();
</script></body></html>`;
