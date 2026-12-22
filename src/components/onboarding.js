// Preview only: selections live in the current page, never in account or payment storage.
function renderOnboarding(){
 const selected=[...document.querySelectorAll('[data-onboarding-course]:checked:not(:disabled)')];
 document.getElementById('onboarding-count').textContent=selected.length+' '+(selected.length===1?'course':'courses')+' selected';
 document.getElementById('onboarding-next').disabled=!selected.length;
 const order=document.getElementById('onboarding-order');order.replaceChildren();
 if(!selected.length){order.textContent='No courses selected. Return to course selection.';return;}
 for(const input of selected){const row=document.createElement('div');row.className='onboarding-order-row';const name=document.createElement('strong');name.textContent=input.closest('label').querySelector('strong').textContent;const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+name.textContent);remove.addEventListener('click',()=>{input.checked=false;renderOnboarding()});row.append(name,remove);order.append(row);}
}
document.addEventListener('change',e=>{if(e.target.matches('[data-onboarding-course]'))renderOnboarding()});
document.addEventListener('click',e=>{if(e.target.closest('#onboarding-next')&&!document.getElementById('onboarding-next').disabled){renderOnboarding();location.hash='student-checkout';}if(e.target.closest('[data-onboarding-skip]')){document.querySelectorAll('[data-onboarding-course]').forEach(input=>input.checked=false);renderOnboarding();}});
renderOnboarding();
