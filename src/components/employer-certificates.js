// Only server-issued snapshots, never a certificate generated from local progress.
const employerCourseCertificates=({get,request,visible,unauthorized,element,when,courseNames})=>{
 const panel=get('liveRecordCertificates'),loadButton=get('liveCertificatesLoad'),status=get('liveCertificatesStatus'),body=get('liveCertificatesContent'),
  current=get('liveCertificatesCurrent'),history=get('liveCertificatesHistory'),paging=get('liveCertificatesPagination'),
  prev=get('liveCertificatesPrevious'),next=get('liveCertificatesNext');
 let record=null,version='',generation=0,offset=0,urls=[];
 const limit=10,uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v),
  instant=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v)),
  str=(v,n)=>typeof v==='string'&&v.trim()&&[...v].length<=n;
 const fields={employeeName:161,title:200,provider:160,providerAddress:300,materials:300,revision:120,assessmentRevision:120,evidence:200};
 const state=c=>c.withdrawnAt?'Withdrawn — not valid':!c.matchesEvidence?'Prior evidence version — do not rely':'Issued course completion certificate';
 const limitation='This certificate documents completion of the named course only. It is not employer certification, a license, a finding of job-specific competency, or a guarantee of regulatory compliance.';
 function valid(c,retrieved){
  if(!c||!uuid(c.reference)||c.course!==record.course||typeof c.matchesEvidence!=='boolean'||!Object.entries(fields).every(([k,n])=>str(c[k],n))||
   !instant(c.completedAt)||!instant(c.issuedAt)||Date.parse(c.completedAt)>Date.parse(c.issuedAt)||Date.parse(c.issuedAt)>Date.parse(retrieved)||
   !Number.isSafeInteger(c.correct)||!Number.isSafeInteger(c.total)||c.total<1||c.total>10000||c.correct<0||c.correct>c.total||c.correct*5<c.total*4||
   !(c.supersedes===null?c.correctionReason===null:uuid(c.supersedes)&&c.supersedes!==c.reference&&str(c.correctionReason,300))||
   !(c.withdrawnAt===null?c.withdrawalReason===null:instant(c.withdrawnAt)&&Date.parse(c.withdrawnAt)>=Date.parse(c.issuedAt)&&Date.parse(c.withdrawnAt)<=Date.parse(retrieved)&&str(c.withdrawalReason,300)))return false;
  if(c.matchesEvidence){const d=record.details;if(c.employeeName!==record.first+' '+record.last||c.revision!==d.revision||c.evidence!==d.evidence||Date.parse(c.completedAt)!==Date.parse(d.completedAt)||c.correct!==d.correct||c.total!==d.total)return false;}
  return true;
 }
 function clear(){
  generation++;for(const url of urls)URL.revokeObjectURL(url);urls=[];current.replaceChildren();history.replaceChildren();body.hidden=true;paging.hidden=true;
  loadButton.disabled=false;status.textContent='';
 }
 function reset(){clear();record=null;version='';offset=0;panel.hidden=true;}
 function setRecord(r,v){
  reset();if(r.source!=='platform')return;panel.hidden=false;
  if(typeof v!=='string'||!/^[0-9a-f]{64}$/.test(v)){loadButton.disabled=true;status.textContent='Certificate history unavailable. Refresh the record.';return;}
  record=r;version=v;
 }
 function details(c,retrieved){
  return [['Certificate reference',c.reference],['Course / mode',courseNames[c.course]],['Completed (UTC)',when(c.completedAt)],['Issued (UTC)',when(c.issuedAt)],
   ['Training provider',c.provider],['Provider business address',c.providerAddress],['Training materials',c.materials],['Curriculum revision',c.revision],
   ['Assessment revision',c.assessmentRevision],['Assessment result',c.correct+' of '+c.total+' correct'],['Completion evidence',c.evidence],
   ...(c.supersedes?[['Replaces certificate',c.supersedes],['Correction reason',c.correctionReason]]:[]),
   ...(c.withdrawnAt?[['Withdrawn (UTC)',when(c.withdrawnAt)],['Withdrawal reason',c.withdrawalReason]]:[]),['Retrieved (UTC)',when(retrieved)]];
 }
 function definition(doc,container,values){
  const dl=doc.createElement('dl');dl.className='live-external-details';
  for(const [label,value] of values){const row=doc.createElement('div'),term=doc.createElement('dt'),desc=doc.createElement('dd');term.textContent=label;desc.textContent=value;row.append(term,desc);dl.append(row);}
  container.append(dl);
 }
 function printable(c,retrieved){
  const doc=document.implementation.createHTMLDocument('Course completion certificate — '+c.reference);
  doc.documentElement.lang='en';const meta=doc.createElement('meta');meta.httpEquiv='Content-Security-Policy';meta.content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";doc.head.prepend(meta);
  const charset=doc.createElement('meta');charset.charset='utf-8';doc.head.prepend(charset);
  const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';doc.head.append(viewport);
  const style=doc.createElement('style');style.textContent='@page{size:letter landscape;margin:12mm}*{box-sizing:border-box}body{font:15px/1.45 system-ui,sans-serif;color:#183348;background:#f3f6f9;margin:0;padding:24px;overflow-wrap:anywhere}main{max-width:1020px;margin:auto;background:white;border:2px solid #183348;border-top:10px solid #183348;padding:28px 36px}header{text-align:center;border-bottom:2px solid #b47a17;padding-bottom:18px}h1{font:700 33px/1.2 Georgia,serif;margin:14px 0}h2{font:700 26px/1.2 Georgia,serif;margin:12px 0}p{margin:8px 0}.state{font-weight:700;color:#183348}.invalid{color:#8a241f;background:#fff1ef;padding:12px}dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 24px}dt{font-weight:700;font-size:12px}dd{margin:2px 0 0}footer{border-top:1px solid #a7b5c2;padding-top:14px;font-size:12px}@media(max-width:600px){body{padding:8px}main{padding:16px}dl{grid-template-columns:1fr}h1{font-size:26px}}@media print{body{background:white;padding:0;font-size:11px}main{max-width:none;padding:14px 20px;border-top-width:6px}h1{font-size:25px}h2{font-size:20px}header{padding-bottom:8px}dl{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px 16px}dt{font-size:10px}dd{font-size:10px}footer{font-size:10px}div{break-inside:avoid}.print-note{display:none}}';doc.head.append(style);
  const add=(parent,tag,text,cls)=>{const n=doc.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;};
  const main=add(doc.body,'main',''),header=add(main,'header','');add(header,'p',c.provider);add(header,'h1','Certificate of course completion');
  add(header,'p',state(c),c.withdrawnAt||!c.matchesEvidence?'state invalid':'state');add(header,'p','Presented to');
  add(header,'h2',c.employeeName);add(header,'p',c.title);
  definition(doc,main,details(c,retrieved));const footer=add(main,'footer','');add(footer,'p',limitation);add(footer,'p','Snapshot retrieved '+when(retrieved)+'. Confirm current status with the issuer before relying on a downloaded copy.');
  add(doc.body,'p','Use your browser’s Print command to print or save as PDF.','print-note');
  return '<!doctype html>\n'+doc.documentElement.outerHTML;
 }
 function render(c,retrieved,container){
  const card=element('div','','live-certificate-entry');card.append(element('h5',state(c)),element('p',c.title+' — '+c.employeeName));definition(document,card,details(c,retrieved));
  const url=URL.createObjectURL(new Blob([printable(c,retrieved)],{type:'text/html;charset=utf-8'}));urls.push(url);
  const links=element('div','','ed-line'),print=element('a','Open print / save PDF view','live-matrix-link'),download=element('a','Download certificate (HTML)','live-matrix-link');
  print.href=url;print.target='_blank';print.rel='noopener noreferrer';download.href=url;download.download='course-certificate-'+c.reference+'.html';
  print.setAttribute('aria-label',print.textContent+' — certificate '+c.reference);download.setAttribute('aria-label',download.textContent+' — certificate '+c.reference);
  links.append(print,download);card.append(links);container.append(card);
 }
 async function load(page=0){
  if(!record||!visible())return;
  clear();const marker=generation;loadButton.disabled=true;status.textContent='Loading issued certificates…';
  const live=()=>visible()&&marker===generation;
  try{
   const result=await request('training-certificates?'+new URLSearchParams({recordId:record.id,offset:page}));
   if(!live())return;
   if(!result||result.recordId!==record.id||result.course!==record.course||result.evidenceVersion!==version||!instant(result.retrievedAt)||
    !Number.isSafeInteger(result.total)||result.total<0||!Array.isArray(result.history)||result.history.length!==Math.min(limit,Math.max(0,result.total-page))||
    !(result.current===null||result.total>0&&valid(result.current,result.retrievedAt)&&result.current.withdrawnAt===null)||
    !result.history.every(c=>valid(c,result.retrievedAt)&&(c.withdrawnAt!==null||c.reference===result.current?.reference&&JSON.stringify(c)===JSON.stringify(result.current)))||
    new Set(result.history.map(c=>c.reference)).size!==result.history.length)throw Error('Invalid certificate history');
   offset=page;body.hidden=false;
   if(!result.current)current.append(element('p',result.total?'No current issued certificate. See withdrawal history.':'No issued certificate for this completion.'));
   else render(result.current,result.retrievedAt,current);
   const historical=result.history.filter(c=>c.reference!==result.current?.reference);
   if(historical.length){history.append(element('h5','Certificate history'));historical.forEach(c=>render(c,result.retrievedAt,history));}
   paging.hidden=result.total<=limit;prev.disabled=page===0;next.disabled=page+limit>=result.total;
   status.textContent=result.total?result.total+' certificate '+(result.total===1?'record':'records')+' retrieved.':'No certificate issued.';
  }catch(error){
   if(!live())return;
   clear();if(error.status===401){unauthorized(error);return;}
   status.textContent='Certificate history unavailable or source changed. Close and refresh the record before relying on a certificate.';
  }finally{if(live())loadButton.disabled=false;}
 }
 loadButton.onclick=()=>{load(0);status.focus();};prev.onclick=()=>{load(Math.max(0,offset-limit));status.focus();};next.onclick=()=>{load(offset+limit);status.focus();};
 return {reset,setRecord};
};
