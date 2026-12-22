// Preview only: selections live in the current page, never in account or payment storage.
function renderOnboarding(){
 const selected=[...document.querySelectorAll('[data-onboarding-course]:checked:not(:disabled)')];
 document.getElementById('onboarding-count').textContent=selected.length+' '+(selected.length===1?'course':'courses')+' selected';
 document.getElementById('onboarding-next').disabled=!selected.length;
 const order=document.getElementById('onboarding-order');order.replaceChildren();
 const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
 const price=input=>Number(input.dataset.coursePrice||0);
 const total=document.getElementById('onboarding-total');
 const subtotal=selected.reduce((sum,input)=>sum+price(input),0);
 const bundle=document.getElementById('onboarding-bundle');
 const ids=bundle.dataset.bundleCourses.split(',');
 const bundled=ids.every(id=>selected.some(input=>input.value===id));
 const discount=bundled?Math.max(0,selected.filter(input=>ids.includes(input.value)).reduce((sum,input)=>sum+price(input),0)-Number(bundle.dataset.bundlePrice)):0;
 document.getElementById('onboarding-discount').hidden=discount===0;
 document.getElementById('onboarding-discount-amount').textContent='−'+money.format(discount);
 if(total)total.textContent=money.format(subtotal-discount);
 document.getElementById('onboarding-announcement').textContent=selected.length+' courses selected. '+(discount?'Bundle discount '+money.format(discount)+'. ':'No bundle discount. ')+'Total '+money.format(subtotal-discount)+'.';
 if(!selected.length){order.textContent='No courses selected. Return to course selection.';return;}
 for(const input of selected){const row=document.createElement('div');row.className='onboarding-order-row';const name=document.createElement('strong');name.textContent=input.closest('label').querySelector('strong').textContent;const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+name.textContent);remove.addEventListener('click',()=>{const index=selected.indexOf(input);input.checked=false;renderOnboarding();const buttons=order.querySelectorAll('button');(buttons[Math.min(index,buttons.length-1)]||document.getElementById('onboarding-back')).focus()});const amount=document.createElement('span');amount.textContent=money.format(price(input));row.append(name,amount,remove);order.append(row);}
}
document.addEventListener('change',e=>{if(e.target.matches('[data-onboarding-course]'))renderOnboarding()});
document.addEventListener('click',e=>{if(e.target.closest('#onboarding-next')&&!document.getElementById('onboarding-next').disabled){renderOnboarding();location.hash='student-checkout';}if(e.target.closest('[data-onboarding-skip]')){document.querySelectorAll('[data-onboarding-course]').forEach(input=>input.checked=false);renderOnboarding();}});
renderOnboarding();

document.addEventListener('click',e=>{const link=e.target.closest('[data-renew-course]');if(!link)return;document.querySelectorAll('[data-onboarding-course]').forEach(input=>input.checked=input.value===link.dataset.renewCourse);renderOnboarding();});
