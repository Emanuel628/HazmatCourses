import {resendSender} from './email/resend.mjs';
import {standaloneFooter,siteFooterStyles} from './components/site-footer.mjs';
// Public question reports: canonical question lookup, fixed email destination, bounded input.
export function questionReports(bank,env=process.env,send=fetch){
 const {RESEND_API_KEY,INVITE_FROM,REPORT_TO,PUBLIC_ORIGIN}=env;
 const enabled=Boolean(RESEND_API_KEY&&INVITE_FROM&&REPORT_TO&&PUBLIC_ORIGIN);
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let start=0,count=0;
 const page=(q,message='',status=200,done=false)=>({status,html:`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Flag a question for review</title><style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:#f5f7fa;color:#182b40;font:16px/1.6 system-ui,sans-serif}header{background:#142c46;color:white;padding:20px max(20px,calc((100% - 760px)/2));font-weight:700}main{max-width:760px;margin:32px auto;padding:24px;box-sizing:border-box;background:white;border:1px solid #d6dee7;border-radius:12px}textarea{box-sizing:border-box;width:100%;min-height:180px;font:inherit;padding:12px;border:1px solid #65778a;border-radius:6px}button{background:#173c62;color:white;border:0;border-radius:6px;padding:12px 22px;font:inherit;cursor:pointer}a{color:#174d80}label{font-weight:600;display:block;margin-top:20px}blockquote{margin:12px 0;padding:16px;background:#edf2f7} @media(max-width:800px){main{margin:16px}}${siteFooterStyles}</style></head><body><header>Nine Diamonds · CDL Practice</header><main><h1>Flag a question for review</h1>${message?'<p role="status">'+escape(message)+'</p>':''}${q?'<p>Question reference: '+escape(q.id)+'</p><blockquote id="reportedQuestion">'+escape(q.q)+'</blockquote>':''}${q&&!done?'<form method="post" action="/api/question-reports"><input type="hidden" name="id" value="'+escape(q.id)+'"><label for="concern">Describe your concern</label><p>Tell us what seems inaccurate, unclear or misleading. Please do not include personal information.</p><textarea id="concern" name="concern" required minlength="10" maxlength="2000"></textarea><p><button type="submit">Submit report</button></p></form>':''}<p>You can close this tab to return to your exam. Your answers will remain in the original tab.</p></main>${standaloneFooter}</body></html>`});
 return async(req,res)=>{
  const finish=({status,html})=>res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}).end(html);
  const url=new URL(req.url,'http://localhost');
  if(req.method==='GET'&&url.pathname==='/question-report'){
   const q=bank.find(q=>q.id===url.searchParams.get('id'));
   return finish(q?page(q):page(null,'Question not found.',404));
  }
  if(req.method!=='POST'||url.pathname!=='/api/question-reports')return finish(page(null,'Method not allowed.',405));
  if(!enabled)return finish(page(null,'Reporting is temporarily unavailable. Your report was not submitted.',503));
  if(req.headers.origin!==PUBLIC_ORIGIN)return finish(page(null,'Request rejected.',403));
  if(!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded'))return finish(page(null,'Invalid request.',415));
  let input;
  try{let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>16000)return finish(page(null,'Report too long.',413));}input=new URLSearchParams(body)}catch{return finish(page(null,'Invalid request.',400))}
  const q=bank.find(q=>q.id===input.get('id')),concern=input.get('concern')?.trim();
  if(!q||!concern||concern.length<10||concern.length>2000)return finish(page(q,'Enter a concern between 10 and 2,000 characters.',400));
  if(Date.now()-start>60000){start=Date.now();count=0}
  if(++count>10)return finish(page(q,'Too many reports. Please try again shortly.',429));
  try{
   await resendSender({apiKey:RESEND_API_KEY,from:INVITE_FROM,send})({to:REPORT_TO,subject:'Nine Diamonds: CDL question report: '+q.id,text:'Question: '+q.q+'\nReference: '+q.ref+'\nConcern: '+concern});
   return finish(page(q,'Thank you. Your report has been accepted for delivery.',200,true));
  }catch{}
  return finish(page(q,'Delivery failed. Your report was not submitted. Please try again.',502));
 }
}
