import {brandFavicon,compactLogo} from './branding.mjs';
import {standaloneFooter,hostedSiteFooterStyles} from './components/site-footer.mjs';

// A lightweight, script-free response for missing browser pages. Never reflect the request URL.
export const notFoundDocument=Buffer.from(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Page not found | 9 Diamonds</title><link rel="icon" href="${brandFavicon}">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:#f2f5f9;color:#132d49;font:1rem/1.55 Inter,"Segoe UI",Arial,sans-serif;overflow-wrap:anywhere}
header{background:white;border-bottom:1px solid #ccd9e5;padding:1rem max(4%,calc((100% - 76rem)/2))}header a{display:inline-flex;align-items:center;gap:.5rem;font-weight:750;color:#132d49;text-decoration:none;min-height:44px}header img{flex:none}
main{width:92%;max-width:40rem;margin:clamp(1.5rem,7vw,5rem) auto;padding:clamp(1rem,4vw,2rem);background:white;border:1px solid #ccd9e5;border-radius:.75rem}h1{font-size:clamp(1.75rem,4vw,2.25rem);line-height:1.2;margin:0 0 1rem}p{margin:0 0 1.25rem}
main nav{display:flex;flex-wrap:wrap;gap:.75rem}main nav a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:.7rem 1rem;border:1px solid #132d49;border-radius:.5rem;color:#132d49;font-weight:650;text-decoration:none}main nav a:first-child{background:#ffb334}a:focus-visible{outline:3px solid #1663cc;outline-offset:3px}
${hostedSiteFooterStyles}</style></head><body><header><a href="/" aria-label="9 Diamonds home"><img src="${compactLogo}" alt="" width="40" height="40">9 Diamonds</a></header>
<main><h1>Page not found</h1><p>That page may have moved, or the address may be incorrect. Choose a destination below to continue.</p><nav aria-label="Continue browsing"><a href="/">Home</a><a href="/courses">Browse courses</a><a href="/contact">Contact</a></nav></main>${standaloneFooter}</body></html>`);
