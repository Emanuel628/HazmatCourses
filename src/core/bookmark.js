const bookmark=revisionKey('49-preview-1.1-v2')
function savePage(){
 if(!courseRoutes.includes(location.hash.slice(1)))return;
 for(const page of pagesByRoute.values())for(const b of page.querySelectorAll('button[aria-controls]')){const id=b.getAttribute('aria-controls');if(b.getAttribute('aria-expanded')==='true'||b.getAttribute('aria-pressed')==='true')savedOpen.add(id);else savedOpen.delete(id)}
 writeRecord(bookmark,{hash:location.hash,scroll:scrollY,open:[...savedOpen]})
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
let saved=readRecord(bookmark,null);
const savedOpen=new Set(Array.isArray(saved?.open)?saved.open:[]);
function setupBookmark(page){
 for(const b of page.querySelectorAll('button[aria-controls]')){
  b.onclick=()=>{toggle(b,b.hasAttribute('aria-pressed')||b.getAttribute('aria-expanded')!=='true');savePage()};
  if(savedOpen.has(b.getAttribute('aria-controls')))toggle(b,true);
 }
}
