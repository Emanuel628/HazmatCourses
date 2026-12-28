function updatePasswordFeedback(form){
 const first=form.querySelector('[id$="-new-pw"]');
 for(const panel of form.querySelectorAll('[data-password-feedback]')){
  const input=document.getElementById(panel.dataset.passwordFeedback),value=input.value;
  const match=panel.querySelector('[data-password-match]');
  if(match){const same=!!value&&value===first?.value;match.textContent=value?(same?'Passwords match':'Passwords do not match'):'';match.dataset.valid=String(same);input.setCustomValidity(value&&!same?'Passwords do not match.':'');continue;}
  const rules={length:value.length>=15&&value.length<=128,upper:/[A-Z]/.test(value),lower:/[a-z]/.test(value),number:/[0-9]/.test(value),special:/[^A-Za-z0-9\s]/.test(value)};
  const score=Object.values(rules).filter(Boolean).length;
  const estimate=value?Math.min(score,value.length<15?1:value.length<12?3:5):0;
  const meter=panel.querySelector('meter');meter.value=estimate;meter.dataset.level=estimate===0?'empty':estimate<=2?'weak':estimate===3?'fair':estimate===4?'good':'strong';
  panel.querySelector('[data-strength-label]').textContent=['Not entered','Weak','Weak','Fair','Good','Strong'][estimate];
  for(const item of panel.querySelectorAll('[data-rule]'))item.dataset.met=String(rules[item.dataset.rule]);
  if(input===first)input.setCustomValidity(value&&score<5?'Meet all password requirements.':'');
 }
}
/* __ONBOARDING_SCRIPT__ */
document.addEventListener('input',event=>{const form=event.target.closest('.account-form');if(form&&event.target.matches('[id$="-pw"]'))updatePasswordFeedback(form);});
document.addEventListener('reset',event=>{if(event.target.matches('.account-form'))queueMicrotask(()=>updatePasswordFeedback(event.target));});
document.addEventListener('click',event=>{const toggle=event.target.closest('[data-password]');if(toggle){const input=document.getElementById(toggle.dataset.password);const show=input.type==='password';input.type=show?'text':'password';toggle.setAttribute('aria-pressed',String(show));toggle.setAttribute('aria-label',show?'Hide password':'Show password');}if(event.target.closest('[data-print-record]'))window.print();});document.addEventListener('submit',async event=>{const form=event.target;if(!form.matches('[data-preview-form]'))return;event.preventDefault();if(form.dataset.demoLogin==='employer'&&!employerPracticePreview){const notice=form.querySelector('.form-status'),button=form.querySelector('button[type=submit]');if(button.disabled||!form.reportValidity())return;button.disabled=true;notice.classList.remove('form-error');notice.textContent='Signing in…';const password=document.getElementById('employer-login-pw');try{const response=await fetch('/api/employer/login',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('employer-login-id').value,password:password.value})});if(!response.ok){notice.classList.add('form-error');notice.textContent=response.status===401?'Email or password is incorrect, or your email has not been verified.':response.status===429?'Too many attempts. Try again shortly.':'Employer sign-in is unavailable. Try again later.';return;}const result=await response.json();if(result.authenticated!==true)throw Error('Unconfirmed authentication');form.reset();notice.textContent='';if(location.hash==='#employer-login')location.hash='employer-live';}catch{notice.classList.add('form-error');notice.textContent='Employer sign-in is unavailable. Try again later.';}finally{password.value='';password.type='password';const toggle=form.querySelector('[data-password]');toggle.setAttribute('aria-pressed','false');toggle.setAttribute('aria-label','Show password');button.disabled=false;}return;}if(form.hasAttribute('data-demo-login')){form.reset();form.querySelectorAll('[data-password]').forEach(button=>{document.getElementById(button.dataset.password).type='password';button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','Show password');});demoPortalSessions.add(form.dataset.demoLogin);location.hash=form.dataset.demoLogin==='employer'?'team':'student-dashboard';return;}updatePasswordFeedback(form);if(!form.reportValidity())return;const first=form.querySelector('[id$="-new-pw"]'),confirm=form.querySelector('[id$="-confirm-pw"]');if(first&&confirm&&first.value!==confirm.value){form.querySelector('.form-status').textContent='Passwords do not match.';confirm.focus();return;}if(first&&form.closest('#employer-register')){
 const notice=form.querySelector('.form-status'),button=form.querySelector('button[type=submit]');
 if(button.disabled)return;
 button.disabled=true;notice.classList.remove('form-error');notice.textContent='Creating account…';
 try{
 const response=await fetch('/api/employer/register',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('employer-email').value,company:document.getElementById('employer-company').value,password:first.value})});
 if(!response.ok)throw Error('Registration unavailable');
 const result=await response.json();if(result.verificationRequired!==true)throw Error('Unconfirmed registration');
 form.reset();notice.textContent='If your account needs verification, check your email for a link to verify ownership and set your sign-in password.';
 }catch{notice.classList.add('form-error');notice.textContent='Account registration is unavailable. Please try again later.';}finally{button.disabled=false;}
 return;
  }
 if(form.closest('#employer-forgot-password')){
  const notice=form.querySelector('.form-status'),button=form.querySelector('button[type=submit]');
  if(button.disabled)return;
  notice.classList.remove('form-error');
  if(employerPracticePreview){notice.textContent='Password reset email is unavailable in the practice environment.';return;}
  button.disabled=true;notice.textContent='Requesting password reset…';
  try{
   const response=await fetch('/api/employer/request-password-reset',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('employer-reset-id').value})});
   if(response.status===429){notice.classList.add('form-error');notice.textContent='Too many attempts. Try again shortly.';return;}
   if(!response.ok||!(await response.json()).requested)throw Error();
   form.reset();notice.textContent='If a verified employer account exists for that address, a password reset link will be sent. If your email is not verified, request a verification link from employer sign in.';
  }catch{notice.classList.add('form-error');notice.textContent='Password reset is unavailable. Please try again later.';}
  finally{button.disabled=false;}
  return;
 }if(first&&form.closest('#student-register')){form.reset();demoPortalSessions.add('student');location.hash='student-onboarding';return;}form.reset();form.querySelector('.form-status').textContent='Account services are unavailable. No information was sent or saved.';});
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-employer-resend]');if(!button||button.disabled)return;
 const form=button.closest('.account-form'),email=form.querySelector('#employer-login-id'),notice=form.querySelector('.form-status');
 notice.classList.remove('form-error');
 if(!email.reportValidity()||!email.value.trim())return;
 if(employerPracticePreview){notice.textContent='Verification email is unavailable in the practice environment.';return;}
 const submit=form.querySelector('button[type=submit]');if(submit.disabled)return;
 button.disabled=true;submit.disabled=true;notice.textContent='Requesting verification email…';
 try{
  const response=await fetch('/api/employer/resend-verification',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.value})});
  if(response.status===429){notice.classList.add('form-error');notice.textContent='Too many attempts. Try again shortly.';return;}
  if(!response.ok||!(await response.json()).verificationRequired)throw Error();
  notice.textContent='If your account needs verification, a verification link will be sent to your email address.';
 }catch{notice.classList.add('form-error');notice.textContent='Verification email is unavailable. Please try again later.';}
 finally{button.disabled=false;submit.disabled=false;}
});
