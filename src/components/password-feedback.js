function updatePasswordFeedback(form){
 const first=form.querySelector('[data-password-primary], [id$="-new-pw"]');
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
  if(input===first)input.setCustomValidity(value&&score<5?'Use a password that meets all the requirements listed below.':'');
 }
}

// Keep the icon and its accessible state in sync without replacing the SVG.
function setPasswordVisibility(input,button,visible){
 input.type=visible?'text':'password';
 button.setAttribute('aria-pressed',String(visible));
 button.setAttribute('aria-label',(visible?'Hide ':'Show ')+button.dataset.passwordLabel);
}
