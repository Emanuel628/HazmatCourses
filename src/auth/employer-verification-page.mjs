import {brandFavicon,compactLogo} from '../branding.mjs';
// Standalone employer activation page: no external assets or navigation with the token.
function credentialPage(reset,role='employer'){
 const content=reset?{title:'Reset password',heading:'Reset your password',intro:'Choose a new password for your employer account. Existing sessions will be signed out.',button:'Reset password',missing:'This password reset link is missing or invalid. Request a new link from employer sign in.',pending:'Resetting your password…',endpoint:'reset-password',result:'reset',success:'Your password has been reset. Sign in with your new password.',failure:'Password reset could not be confirmed. Try signing in with the password you chose, or request a new reset link.',link:'Employer sign in or request a new reset link',href:'/#employer-forgot-password'}:{title:'Verify email',heading:'Verify your email',intro:'Choose the password you will use to sign in. You may use the one you entered during registration. This replaces any previous employer account password.',button:'Verify email and set password',missing:'This verification link is missing or invalid. Request a new link from employer sign in.',pending:'Verifying your email…',endpoint:'verify-email',result:'verified',success:'Your email is verified and your password has been set. You can now sign in.',failure:'Verification could not be confirmed. Try signing in with the password you chose, or request a new link.',link:'Employer sign in or request a new verification link',href:'/#employer-login'};
 if(role==='student'){for(const key of Object.keys(content))if(typeof content[key]==='string')content[key]=content[key].replaceAll('employer','student').replaceAll('Employer','Student').replaceAll('/#student-forgot-password','/student-account?view=reset').replaceAll('/#student-login','/student-account');if(!reset)content.href='/student-account?view=verify';}
 return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>${role==='student'?'Student':'Employer'} ${content.title.toLowerCase()} | 9 Diamonds</title><link rel="icon" href="${brandFavicon}">
<style>body{margin:0;background:#f2f5f9;color:#132d49;font:1rem/1.55 Inter,"Segoe UI",Arial,sans-serif}main{box-sizing:border-box;max-width:32rem;margin:clamp(1rem,8vh,4rem) auto;padding:1.5rem;background:white;border:1px solid #ccd9e5;border-radius:10px}h1{font-size:1.65rem;line-height:1.25;margin:0 0 1rem}label{display:block;font-weight:600;margin-top:1rem}input{box-sizing:border-box;width:100%;font:inherit;min-height:48px;padding:.7rem;border:1px solid #65758b;border-radius:.5rem;margin:.4rem 0}button{font:inherit;font-weight:650;width:100%;padding:.8rem;border:1px solid #132d49;background:#ffb334;color:#132d49;border-radius:.5rem;margin-top:1rem;cursor:pointer}button:disabled{opacity:.65;cursor:not-allowed}a{color:#154977}p{line-height:1.5}#status{min-height:1.5em}input:focus-visible,a:focus-visible,button:focus-visible{outline:3px solid #16609c;outline-offset:3px}@media(max-width:35rem){main{margin:1rem}}@media screen{main{width:calc(100% - 2rem);margin-inline:auto;padding:clamp(1rem,4vw,2rem)}main p{margin-block:0 1rem}main label{margin-top:1.25rem}main input{margin:.5rem 0 0}main button{margin-top:1.5rem;min-height:44px}#status:not(:empty){margin-top:1rem;overflow-wrap:anywhere}}.credential-brand{display:block;margin:0 auto 1rem}main h1{text-align:center}main a{display:inline-flex;align-items:center;min-height:44px;overflow-wrap:anywhere}</style></head>
<body><main><img src="${compactLogo}" alt="" width="48" height="48" class="credential-brand"><h1>${content.heading}</h1><p>${content.intro}</p>
<form id="activation"><label for="activation-password">Password</label><input id="activation-password" type="password" autocomplete="new-password" minlength="15" maxlength="128" required aria-describedby="password-hint">
<p id="password-hint">Use 15–128 characters.</p>
<label for="activation-confirm">Confirm password</label><input id="activation-confirm" type="password" autocomplete="new-password" minlength="15" maxlength="128" required>
<button id="verify" type="submit">${content.button}</button></form>
<p id="status" role="status" aria-live="polite"></p><p><a href="${role==='student'?'/student-account':'/#employer-login'}">${role==='student'?'Student':'Employer'} sign in</a> · <a href="${content.href}">${reset?"Request a new reset link":"Request a new verification link"}</a></p></main>
<script>
(()=>{const token=new URLSearchParams(location.hash.slice(1)).get('token');history.replaceState(null,'',location.pathname);
 const form=document.getElementById('activation'),button=document.getElementById('verify'),status=document.getElementById('status'),password=document.getElementById('activation-password'),confirm=document.getElementById('activation-confirm');
 if(!/^[a-f0-9]{64}$/.test(token||'')){button.disabled=true;status.textContent=${JSON.stringify(content.missing)};return;}
 form.addEventListener('submit',async event=>{event.preventDefault();if(button.disabled)return;
 if(password.value!==confirm.value){status.textContent='Passwords do not match.';confirm.focus();return;}
 button.disabled=true;status.textContent=${JSON.stringify(content.pending)};
 try{const response=await fetch('/api/${role}/${content.endpoint}',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,password:password.value})});
 if(response.status===400){form.reset();status.textContent='This link is invalid or expired. Request a new link from ${role} sign in.';return;}
 if(response.status===429){status.textContent='Too many attempts. Try again shortly.';button.disabled=false;return;}
 if(!response.ok||!(await response.json())[${JSON.stringify(content.result)}])throw Error();
 form.reset();status.textContent=${JSON.stringify(content.success)};
 }catch{status.textContent=${JSON.stringify(content.failure)};button.disabled=false;}
 finally{password.value='';confirm.value='';}
 });})();
</script></body></html>`;

}
// Explicit confirmation prevents mail scanners from consuming the one-time link.
export const employerVerificationPage=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Verify employer email | 9 Diamonds</title><link rel="icon" href="${brandFavicon}">
<style>body{margin:0;background:#f2f5f9;color:#132d49;font:1rem/1.55 Inter,"Segoe UI",Arial,sans-serif}main{box-sizing:border-box;width:calc(100% - 2rem);max-width:32rem;margin:clamp(1rem,8vh,4rem) auto;padding:clamp(1rem,4vw,2rem);background:white;border:1px solid #ccd9e5;border-radius:10px}h1{font-size:1.65rem;line-height:1.25;text-align:center;margin:0 0 1rem}button{font:inherit;font-weight:650;width:100%;min-height:48px;padding:.8rem;border:1px solid #132d49;background:#ffb334;color:#132d49;border-radius:.5rem;margin-top:1rem;cursor:pointer}button:disabled{opacity:.65;cursor:not-allowed}a{color:#154977;display:inline-flex;align-items:center;min-height:44px}button:focus-visible,a:focus-visible{outline:3px solid #16609c;outline-offset:3px}img{display:block;margin:0 auto 1rem}#status{overflow-wrap:anywhere}</style></head>
<body><main><img src="${compactLogo}" alt="" width="48" height="48"><h1>Verify your email</h1>
<p>Confirm your email address to open your employer dashboard on this device.</p>
<button id="verify" type="button">Verify email and continue</button>
<p id="status" role="status" aria-live="polite"></p><noscript>Enable JavaScript to verify your email, or request a new verification link.</noscript>
<p><a href="/#employer-login">Employer sign in or request a new verification link</a></p></main>
<script>
(()=>{const token=new URLSearchParams(location.hash.slice(1)).get('token');history.replaceState(null,'',location.pathname);
 const button=document.getElementById('verify'),status=document.getElementById('status');
 if(!/^[a-f0-9]{64}$/.test(token||'')){button.disabled=true;status.textContent='This verification link is missing or invalid. Request a new link from employer sign in.';return;}
 button.addEventListener('click',async()=>{if(button.disabled)return;
 button.disabled=true;status.textContent='Verifying your email…';
 try{const response=await fetch('/api/employer/verify-email',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
 if(response.status===400){status.textContent='This link is invalid, expired or already used. Sign in or request a new verification link.';return;}
 if(response.status===429){status.textContent='Too many attempts. Try again shortly.';button.disabled=false;return;}
 if(!response.ok)throw Error();
 const result=await response.json();if(result.verified!==true||result.authenticated!==true)throw Error();
 location.replace('/#employer-live');
 }catch{status.textContent='Verification could not be confirmed. Try again or sign in.';button.disabled=false;}
 });})();
</script></body></html>`;
export const employerPasswordResetPage=credentialPage(true);

export const studentVerificationPage=credentialPage(false,'student');
export const studentPasswordResetPage=credentialPage(true,'student');
