import {readFileSync} from 'node:fs';
import {publicRoutes} from '../public-routes.mjs';

const routes=new Map(publicRoutes.map(([path,id])=>[id,path]));
routes.set('home','/');
routes.set('student-login','/app#student-login');

// The main build uses the same template with hash links for offline navigation.
// Standalone hosted pages use canonical paths, without changing their auth scripts.
export const standaloneFooter=readFileSync(new URL('../templates/footer.html',import.meta.url),'utf8')
 .replace(/href="#([a-z-]+)"/g,(_all,id)=>{
  if(!routes.has(id))throw Error('Unknown footer destination: '+id);
  return 'href="'+routes.get(id)+'"';
 });
export const studentFooter=standaloneFooter.replace('href="/app#student-login"','href="/student-account"');
export const siteFooterStyles=readFileSync(new URL('../../shared/site-footer.css',import.meta.url),'utf8');

// Use the storefront font without changing the rest of standalone pages.
export const hostedSiteFooterStyles=siteFooterStyles+'\n@font-face{font-family:FooterInter;src:url(/media/inter.woff2) format("woff2");font-weight:100 900;font-display:swap}footer.site-footer{font-family:FooterInter,Inter,"Segoe UI",Arial,sans-serif}';
