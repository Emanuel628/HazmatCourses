function clearAssessment(form){for(const q of form.querySelectorAll('fieldset')){delete q.dataset.result;for(const label of q.querySelectorAll('label'))delete label.dataset.answerResult;q.querySelector('.question-result')?.remove();const feedback=q.querySelector('.exam-feedback');feedback.hidden=true;delete feedback.dataset.result}}
function gradeAssessment(form){clearAssessment(form);let score=0;const questions=[...form.querySelectorAll('fieldset')];for(const q of questions){const selected=q.querySelector('input:checked');const correct=selected?.value===q.dataset.correct;score+=Number(correct);q.dataset.result=correct?'Correct':'Incorrect';const marker=document.createElement('span');marker.className='question-result';marker.textContent=correct?' ✓':' ✕';marker.setAttribute('aria-label',correct?'Correct':'Incorrect');q.querySelector('legend').append(marker);for(const label of q.querySelectorAll('label')){const input=label.querySelector('input');if(input.value===q.dataset.correct)label.dataset.answerResult='correct';else if(input===selected)label.dataset.answerResult='incorrect'}const feedback=q.querySelector('.exam-feedback');feedback.hidden=false;feedback.dataset.result=q.dataset.result}return {score,total:questions.length}}

function showAssessmentScore(form,status,{score,total}){
 const summary='Score: '+score+' of '+total+' ('+Math.round(score/total*100)+'%).'
 if(form.id==='module1assessment'){
  status.textContent=summary
  return
 }
 const passed=score/total>=examPolicy.minimum/100
 status.dataset.outcome=passed?'Passed':'Failed'
 status.textContent=status.dataset.outcome+' · '+summary+' '+(passed?'':"Review the explanations and retry whenever you like. ")+'This optional check does not affect course progress.'
}
function setupAssessment(form){const key=revisionKey('49-preview-assessment-v1:'+ (form.id||form.closest('article').getAttribute('aria-labelledby')));const questions=[...form.querySelectorAll('fieldset')];if(form.classList.contains('knowledge-assessment')){
 const hint=document.createElement('p')
 hint.textContent='Passing score is '+examPolicy.minimum+'%. You can retry as often as you like.'
 form.querySelector('fieldset').before(hint)
}
function persist(graded){writeRecord(key,{answers:questions.map(q=>q.querySelector('input:checked')?.value??null),graded})}const prior=readRecord(key,null);if(Array.isArray(prior?.answers)&&prior.answers.length===questions.length){questions.forEach((q,i)=>{for(const input of q.querySelectorAll('input'))input.checked=input.value===prior.answers[i]})}
const status=form.querySelector('.knowledge-score,#module1score');function reset(){clearAssessment(form);status.textContent='';delete status.dataset.outcome;form.dispatchEvent(new CustomEvent('assessmentcleared'))}form.addEventListener('change',()=>{reset();persist(false)});form.addEventListener('reset',()=>{reset();writeRecord(key,null)});form.addEventListener('submit',e=>{e.preventDefault();const {score,total}=gradeAssessment(form);showAssessmentScore(form,status,{score,total});persist(true);writeRecord(key+':submitted',questions.map(q=>q.querySelector('input:checked')?.value??null));form.dispatchEvent(new CustomEvent('assessmentgraded',{detail:{score,total}}))});if(prior?.graded&&questions.every(q=>q.querySelector('input:checked'))){const {score,total}=gradeAssessment(form);showAssessmentScore(form,status,{score,total})}}

