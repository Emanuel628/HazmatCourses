async function loadPage(route){
 if(pagesByRoute.has(route))return pagesByRoute.get(route);
 const template=document.getElementById('fragment-'+route);
 const prerendered=document.querySelector('#ground article[data-prerendered="'+route+'"]');
 let page;
 if(prerendered)page=prerendered;
 else if(template)page=template.content.firstElementChild.cloneNode(true);
 else{const response=await fetch('/pages/'+courseRevision+'/'+route+'.html');if(!response.ok){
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