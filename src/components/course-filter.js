const guide=document.getElementById('course-guide')
for(const button of guide.querySelectorAll('[data-path]')){
 button.onclick=()=>{
  for(const option of guide.querySelectorAll('[data-path]')){
   option.setAttribute('aria-pressed',String(option===button))
  }
  for(const group of guide.querySelectorAll('[data-group]')){
   group.hidden=button.dataset.path!=='0'&&button.dataset.path!==group.dataset.group
  }
  const count=guide.querySelectorAll('[data-group]:not([hidden]) .path-card').length
  guide.querySelector('.path-count').textContent=count===1?'Showing 1 course':'Showing '+count+' courses'
 }
}
