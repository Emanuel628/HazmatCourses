export function bindLesson11(root) {
 for (const form of root.querySelectorAll('form.pick, form.ft-quiz')) {
 if (form.dataset.bound) continue;
 form.dataset.bound='true';
 form.addEventListener('submit', event => {
 event.preventDefault();
 if(form.matches('.pick')){
 const selected=form.querySelector('input:checked'); if(!selected)return;
 const answer=form.querySelector('.answer'); answer.hidden=false;
 answer.querySelector('strong').textContent=selected.value===form.dataset.answer?'Correct!':'Incorrect.';
 return;
 }
 const fields=[...form.querySelectorAll('fieldset')];
 const selections=fields.map(f=>[...f.querySelectorAll('input:checked')].map(i=>i.value).sort().join(''));
 const status=form.querySelector('[role=status]');
 if(selections.some(s=>!s)){status.textContent='Please answer every question.';return;}
 let score=0;
 fields.forEach((f,i)=>{const correct=selections[i]===f.dataset.answer;score+=Number(correct);const feedback=f.querySelector('.answer');feedback.hidden=false;feedback.classList.toggle('correct',correct);feedback.classList.toggle('incorrect',!correct);feedback.textContent=(correct?'Correct. ':'Incorrect. Correct answer: '+f.dataset.answer.split('').join(', ')+'. ')+feedback.dataset.explanation;});
 status.textContent=score+' of '+fields.length+' correct';
 });
 for(const p of form.querySelectorAll('fieldset .answer'))p.dataset.explanation=p.textContent;
 form.addEventListener('reset',()=>{for(const p of form.querySelectorAll('.answer')){p.hidden=true;p.classList.remove('correct','incorrect');if(p.dataset.explanation)p.textContent=p.dataset.explanation;}const s=form.querySelector('[role=status]');if(s&&form.matches('.ft-quiz'))s.textContent='';});
 }
}
