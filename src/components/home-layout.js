// Keep the same practice-exam section in visual, reading and keyboard order.
;(()=>{
 const home=document.getElementById('home');
 if(!home)return;
 const courses=home.querySelector(':scope > #courses');
 const practice=home.querySelector(':scope > .cdl-home');
 if(!courses||!practice)return;
 const phone=matchMedia('(max-width:44rem)');
 function placePractice(){
  if(phone.matches?practice.nextElementSibling===courses:courses.nextElementSibling===practice)return;
  const focused=practice.contains(document.activeElement)?document.activeElement:null;
  if(phone.matches)courses.before(practice);
  else courses.after(practice);
  if(focused)focused.focus({preventScroll:true});
 }
 placePractice();
 phone.addEventListener('change',placePractice);
})();
