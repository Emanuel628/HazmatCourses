// Standalone public documents use ordinary browser navigation.
;(()=>{
 const menu=document.getElementById('siteMenu'),links=document.getElementById('siteLinks');
 const mobile=matchMedia('(max-width:62rem)');
 function close(){menu.setAttribute('aria-expanded','false');links.hidden=mobile.matches}
 close();
 mobile.addEventListener('change',()=>{const focused=links.contains(document.activeElement);close();if(focused&&mobile.matches)menu.focus()});
 menu.addEventListener('click',()=>{if(!links.hidden)return close();links.hidden=false;menu.setAttribute('aria-expanded','true')});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){close();menu.focus()}});
 for(const link of document.querySelectorAll('nav a'))if(link.pathname===location.pathname&&!link.hash)link.setAttribute('aria-current','page');
 function legacyRoute(){if(location.hash&&location.hash!=='#app')location.replace('/app'+location.search+location.hash)}
 legacyRoute();
 window.addEventListener('hashchange',legacyRoute);
})();
