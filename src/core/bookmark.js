const bookmark=revisionKey('49-preview-1.1-v2')
function savePage(){
 if(!courseRoutes.includes(location.hash.slice(1)))return;
 writeRecord(bookmark,{hash:location.hash,scroll:scrollY,open:[...pagesByRoute.values()].flatMap(page=>[...page.querySelectorAll('button[aria-expanded=true],button[aria-pressed=true]')]).map(b=>b.getAttribute('aria-controls'))})
}
function toggle(button,active){
 const panel=document.getElementById(button.getAttribute('aria-controls'))
 if(button.hasAttribute('aria-pressed')){
  if(active)for(const other of (button.closest('.explore')?.querySelectorAll('button[aria-controls]')||[]))if(other!==button)toggle(other,false)
  button.setAttribute('aria-pressed',String(active))
 }else button.setAttribute('aria-expanded',String(active))
 panel.hidden=!active
 panel.setAttribute('role','status')
}
for(const b of document.querySelectorAll('#ground article button[aria-controls]')){
 b.onclick=()=>{toggle(b,b.hasAttribute('aria-pressed')||b.getAttribute('aria-expanded')!=='true');savePage()}
}
let saved=readRecord(bookmark,null)
try{
 for(const b of document.querySelectorAll('#ground article button[aria-controls]'))if(saved?.open?.includes(b.getAttribute('aria-controls')))toggle(b,true)
}catch{}
