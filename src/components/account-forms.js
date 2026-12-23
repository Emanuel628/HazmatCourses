function updatePasswordFeedback(form){
 const first=form.querySelector('[id$="-new-pw"]');
 for(const panel of form.querySelectorAll('[data-password-feedback]')){
  const input=document.getElementById(panel.dataset.passwordFeedback),value=input.value;
  const match=panel.querySelector('[data-password-match]');
  if(match){const same=!!value&&value===first?.value;match.textContent=value?(same?'Passwords match':'Passwords do not match'):'';match.dataset.valid=String(same);input.setCustomValidity(value&&!same?'Passwords do not match.':'');continue;}
  const rules={length:value.length>=8&&value.length<=128,upper:/[A-Z]/.test(value),lower:/[a-z]/.test(value),number:/[0-9]/.test(value),special:/[^A-Za-z0-9\s]/.test(value)};
  const score=Object.values(rules).filter(Boolean).length;
  const estimate=value?Math.min(score,value.length<8?1:value.length<12?3:5):0;
  const meter=panel.querySelector('meter');meter.value=estimate;meter.dataset.level=estimate===0?'empty':estimate<=2?'weak':estimate===3?'fair':estimate===4?'good':'strong';
  panel.querySelector('[data-strength-label]').textContent=['Not entered','Weak','Weak','Fair','Good','Strong'][estimate];
  for(const item of panel.querySelectorAll('[data-rule]'))item.dataset.met=String(rules[item.dataset.rule]);
  if(input===first)input.setCustomValidity(value&&score<5?'Meet all password requirements.':'');
 }
}
/* __ONBOARDING_SCRIPT__ */
document.addEventListener('input',event=>{const form=event.target.closest('.account-form');if(form&&event.target.matches('[id$="-pw"]'))updatePasswordFeedback(form);});
document.addEventListener('reset',event=>{if(event.target.matches('.account-form'))queueMicrotask(()=>updatePasswordFeedback(event.target));});
document.addEventListener('click',event=>{const toggle=event.target.closest('[data-password]');if(toggle){const input=document.getElementById(toggle.dataset.password);const show=input.type==='password';input.type=show?'text':'password';toggle.setAttribute('aria-pressed',String(show));toggle.setAttribute('aria-label',show?'Hide password':'Show password');}if(event.target.closest('[data-print-record]'))window.print();});document.addEventListener('submit',event=>{const form=event.target;if(!form.matches('[data-preview-form]'))return;event.preventDefault();if(form.hasAttribute('data-demo-login')){form.reset();form.querySelectorAll('[data-password]').forEach(button=>{document.getElementById(button.dataset.password).type='password';button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','Show password');});demoPortalSessions.add(form.dataset.demoLogin);location.hash=form.dataset.demoLogin==='employer'?'team':'student-dashboard';return;}updatePasswordFeedback(form);if(!form.reportValidity())return;const first=form.querySelector('[id$="-new-pw"]'),confirm=form.querySelector('[id$="-confirm-pw"]');if(first&&confirm&&first.value!==confirm.value){form.querySelector('.form-status').textContent='Passwords do not match.';confirm.focus();return;}if(first&&form.closest('#student-register')){form.reset();demoPortalSessions.add('student');location.hash='student-onboarding';return;}form.reset();form.querySelector('.form-status').textContent='Account services are unavailable. No information was sent or saved.';});