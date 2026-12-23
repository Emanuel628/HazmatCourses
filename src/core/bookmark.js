const bookmark=revisionKey('49-preview-1.1-v2')
const positions=new Map();
function savePage(){
 if(!activeRoute||(location.hash.slice(1)||publicPathRoutes[location.pathname])!==activeRoute)return;
 positions.set(activeRoute,scrollY);
 for(const b of pagesByRoute.get(activeRoute).querySelectorAll('button[aria-controls]')){const id=b.getAttribute('aria-controls');if(b.getAttribute('aria-expanded')==='true'||b.getAttribute('aria-pressed')==='true')savedOpen.add(id);else savedOpen.delete(id)}
 if(!writeRecord(bookmark,{hash:'#'+activeRoute,scroll:scrollY,open:[...savedOpen],positions:Object.fromEntries(positions)}))warnStorage()
}
function toggle(button,active){
 const panel=button.closest('article').querySelector('#'+CSS.escape(button.getAttribute('aria-controls')))
 if(button.hasAttribute('aria-pressed')){
  if(active)for(const other of (button.closest('.explore')?.querySelectorAll('button[aria-controls]')||[]))if(other!==button)toggle(other,false)
  button.setAttribute('aria-pressed',String(active))
 }else button.setAttribute('aria-expanded',String(active))
 panel.hidden=!active
 panel.setAttribute('role','status')
}
const saved=readRecord(bookmark,null);
for(const [route,scroll] of Object.entries(saved?.positions||{}))if(courseRoutes.includes(route)&&Number.isFinite(scroll))positions.set(route,Math.max(0,scroll));
if(courseRoutes.includes(saved?.hash?.slice(1))&&Number.isFinite(saved.scroll))positions.set(saved.hash.slice(1),Math.max(0,saved.scroll));
const savedOpen=new Set(Array.isArray(saved?.open)?saved.open:[]);
function setupBookmark(page,route){
 // Native disclosures have no aria-controls ID. Scope their order to this course revision and page.
 page.querySelectorAll('details').forEach((panel,index)=>{
  const key='details:'+route+':'+index;
  const initial=panel.open;
  if(savedOpen.has(key))panel.open=!initial;
  panel.addEventListener('toggle',()=>{
   if(activeRoute!==route||savedOpen.has(key)===(panel.open!==initial))return;
   if(panel.open===initial)savedOpen.delete(key);
   else savedOpen.add(key);
   savePage();
  });
 });
 for(const b of page.querySelectorAll('button[aria-controls]')){
  b.onclick=()=>{toggle(b,b.hasAttribute('aria-pressed')||b.getAttribute('aria-expanded')!=='true');savePage()};
  if(savedOpen.has(b.getAttribute('aria-controls')))toggle(b,true);
 }
}
