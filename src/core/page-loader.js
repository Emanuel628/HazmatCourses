async function loadPage(route){
 if(pagesByRoute.has(route)&&(!window.__HAZMAT_STUDENT_LIVE__||route==='ground'))return pagesByRoute.get(route);
 const template=document.getElementById('fragment-'+route);
 const prerendered=document.querySelector('#ground article[data-prerendered="'+route+'"]');
 let page;
 if(prerendered)page=prerendered;
 else if(template)page=template.content.firstElementChild.cloneNode(true);
 else{const response=await fetch('/pages/'+courseRevision+'/'+route+'.html',window.__HAZMAT_STUDENT_LIVE__?{cache:'no-store',credentials:'same-origin'}:undefined);if(!response.ok){
 if(response.status===401||response.status===403)throw Object.assign(Error('Training access required'),{accessRequired:true});
 if(response.status===404){
  const current=await fetch('/course-revision',{cache:'no-store'});
  if(current.ok&&(await current.text()).trim()!==courseRevision){
   const key='course-refresh-'+courseRevision;
   let attempted=true;
   try{attempted=sessionStorage.getItem(key)==='1';if(!attempted)sessionStorage.setItem(key,'1')}catch{}
   if(!attempted){location.reload();return new Promise(()=>{});}
  }
 }
 throw Error('Lesson unavailable');
}