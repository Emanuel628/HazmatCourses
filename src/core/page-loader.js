async function loadPage(route){
 const live=window.__HAZMAT_STUDENT_LIVE__===true;
 const assignment=live?new URLSearchParams(location.search).get('assignment'):null;
 if(pagesByRoute.has(route)&&(!live||route==='ground'&&!assignment))return pagesByRoute.get(route);
 const template=document.getElementById('fragment-'+route);
 const prerendered=document.querySelector('#ground article[data-prerendered="'+route+'"]');
 let page;
 if(prerendered&&!assignment)page=prerendered;
 else if(template)page=template.content.firstElementChild.cloneNode(true);
 else{const response=await fetch('/pages/'+courseRevision+'/'+route+'.html'+(assignment?'?assignment='+encodeURIComponent(assignment):''),live?{cache:'no-store',credentials:'same-origin'}:undefined);if(!response.ok){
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