const tickets = [...document.querySelectorAll('.pick')]
const backOrder = document.getElementById('backOrder')
const nextOrder = document.getElementById('nextOrder')
const orderKey = 'lesson-1.1-orders-v1'
let order = 0
function saveOrders(){
 const answers=tickets.map(form=>({
  value:form.elements.choice.value,
  checked:!form.querySelector('.answer').hidden
 }))
 try{localStorage.setItem(orderKey,JSON.stringify({order,answers}))}catch{}
}
function showOrder(index,focus=true){
 order=index
 tickets.forEach((form,i)=>form.hidden=i!==index)
 backOrder.disabled=index===0
 nextOrder.textContent=index===tickets.length-1?'Finish practice ↓':'Next order →'
 if(focus){
  saveOrders()
  focusReadingTarget(tickets[index].querySelector('h2'))
 }
}
function showAnswer(form){
 const panel=form.querySelector('.answer')
 panel.querySelector('strong').textContent=form.elements.choice.value===form.dataset.answer?'Correct.':'Incorrect. You can try again.'
 panel.hidden=false
}
for(const form of tickets){
 form.onchange=()=>{form.querySelector('.answer').hidden=true;saveOrders()}
 form.onsubmit=e=>{e.preventDefault();showAnswer(form);saveOrders()}
}
function finishOrders(){const nav=document.getElementById('uncertain').closest('article').querySelector('nav');focusReadingTarget(nav);window.scrollTo(0,document.documentElement.scrollHeight);saveOrders()}
function skipOrders(){focusReadingTarget(document.getElementById('uncertain'))}
document.getElementById('skipOrders').onclick=skipOrders
backOrder.onclick=()=>showOrder(order-1)
nextOrder.onclick=()=>order===tickets.length-1?finishOrders():showOrder(order+1)
try{
 const previous=JSON.parse(localStorage.getItem(orderKey))
 if(previous&&tickets[previous.order]){
  order=previous.order
  previous.answers.forEach(({value,checked},i)=>{
   tickets[i].elements.choice.value=value
   if(value&&checked)showAnswer(tickets[i])
  })
 }
}catch{}
showOrder(order,false)
