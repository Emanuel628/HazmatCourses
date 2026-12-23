const guide=document.getElementById('course-guide')
function selectCoursePath(path){
 for(const option of guide.querySelectorAll('[data-path]')){
  option.setAttribute('aria-pressed',String(option.dataset.path===path))
 }
 for(const group of guide.querySelectorAll('[data-group]')){
  group.hidden=path!=='0'&&path!==group.dataset.group
 }
 const count=guide.querySelectorAll('[data-group]:not([hidden]) .path-card').length
 guide.querySelector('.path-count').textContent=count===1?'Showing 1 course':'Showing '+count+' courses'
}
for(const button of guide.querySelectorAll('[data-path]')){
 button.onclick=()=>{
  selectCoursePath(button.dataset.path)
  if(location.pathname==='/courses'&&!location.hash)history.replaceState({...history.state,coursePath:button.dataset.path},'')
 }
}
function restoreCoursePath(){
 if(location.pathname==='/courses'&&!location.hash)selectCoursePath(history.state?.coursePath||'0')
}
restoreCoursePath()
window.addEventListener('popstate',restoreCoursePath)
window.addEventListener('pageshow',restoreCoursePath)
