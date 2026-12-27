// Employer-authored evidence review. Never turn a review into a certificate,
// independent qualification finding, or a change to the underlying evidence.
const employerTrainingReview=({get,request,visible,unauthorized,element,when,courseNames})=>{
 const panel=get('liveRecordReview'),content=get('liveReviewContent'),status=get('liveReviewStatus'),loadButton=get('liveReviewLoad'),
  form=get('liveReviewForm'),withdrawForm=get('liveReviewWithdraw'),fields=get('liveReviewFields'),withdrawFields=get('liveReviewWithdrawFields'),
  save=get('liveReviewSave'),withdrawSave=get('liveReviewWithdrawSave'),discard=get('liveReviewDiscard'),withdrawDiscard=get('liveReviewWithdrawDiscard'),
  history=get('liveReviewHistory'),currentBox=get('liveReviewCurrent'),previous=get('liveReviewPrevious'),next=get('liveReviewNext');
 const labels={reviewerName:'Reviewer name (self-reported)',scope:'Applicable functions and training scope',provider:'Training provider / trainer',providerAddress:'Provider / trainer business address',materials:'Training materials reference',assessment:'Assessment / testing evidence reference',modeBasis:'Mode-specific evidence'};
 const sizes={reviewerName:160,scope:600,provider:160,providerAddress:300,materials:300,assessment:400,modeBasis:600};
 const modeLabels={ground:'Applicable job-specific training and testing evidence',air:'Competency assessment evidence for assigned functions',sea:'Applicable responsibilities, refresher evidence and policy basis'};
 const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
 const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
 const instant=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value));
 const clean=(value,max)=>{
  if(typeof value!=='string'||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))return null;
  const text=value.trim().replace(/\s+/gu,' ');
  return text&&[...text].length<=max?text:null;
 };
 const pageSize=10,urls=[];
 let record=null,evidenceVersion=null,state=null,offset=0,generation=0,busy=false,frozen=null;
 function clearUrls(){while(urls.length)URL.revokeObjectURL(urls.pop());}
 function clearContent(){
  clearUrls();state=null;history.replaceChildren();currentBox.replaceChildren();content.hidden=true;
  form.reset();withdrawForm.reset();form.hidden=true;withdrawForm.hidden=true;fields.disabled=false;withdrawFields.disabled=false;
  save.disabled=true;save.textContent='Record verification';withdrawSave.disabled=false;withdrawSave.textContent='Withdraw verification';discard.hidden=true;withdrawDiscard.hidden=true;discard.disabled=false;withdrawDiscard.disabled=false;
  get('liveReviewMissing').textContent='';get('liveReviewPages').hidden=true;
 }
 function reset(){
  generation++;record=null;evidenceVersion=null;offset=0;busy=false;frozen=null;clearContent();
  loadButton.disabled=false;status.textContent='';panel.hidden=true;
 }
 function setRecord(r,version){
  reset();record=r;evidenceVersion=version;panel.hidden=false;
  loadButton.disabled=!digest(version);
  status.textContent=digest(version)?'Load history to check employer verification and missing documentation.':'Verification unavailable. Refresh the training record.';
 }
 function reviewState(review){
  if(state.sourceWithdrawn)return (review.withdrawnAt!==null?'Withdrawn verification; underlying':'Underlying')+' training record withdrawn — correction history only';
  if(review.withdrawnAt!==null)return 'Withdrawn verification — correction history only';
  if(!review.matchesEvidence)return 'Prior evidence version — withdraw before recording a new verification';
  return 'Employer verification recorded — not a certification decision';
 }
 function reviewFields(review){
  return [['Employee at review',review.employeeName],['Course / mode',courseNames[review.course]],
   ['Evidence source',record.source==='platform'?'Verified platform completion':'Employer-reviewed external evidence'],
   ['Training completion',review.completedOn+(review.completedOn.length===7?' (month precision)':' (recorded date)')],['Source evidence reference',review.sourceEvidence],
   ['Review status',reviewState(review)],...Object.keys(sizes).map(k=>[k==='modeBasis'?modeLabels[review.course]:labels[k],review[k]]),
   ['Recorded (UTC)',when(review.recordedAt)],['Review statement version',review.statementVersion],
   ...(review.withdrawnAt?[['Withdrawn (UTC)',when(review.withdrawnAt)],['Correction reason',review.withdrawalReason]]:[]),['Retrieved (UTC)',when(state.retrievedAt)]];
 }
 function addFields(parent,review){
  const list=element('dl','','live-external-details');
  for(const [label,value] of reviewFields(review)){const group=element('div');group.append(element('dt',label),element('dd',value));list.append(group);}
  parent.append(list);
 }
 function reviewDocument(review){
  const doc=document.implementation.createHTMLDocument('Employer training verification record');
  doc.documentElement.lang='en';
  const add=(parent,tag,text)=>{const node=doc.createElement(tag);node.textContent=text;parent.append(node);return node;};
  const charset=doc.createElement('meta');charset.charset='utf-8';doc.head.prepend(charset);
  const csp=doc.createElement('meta');csp.httpEquiv='Content-Security-Policy';csp.content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";doc.head.append(csp);
  add(doc.head,'style','body{font:16px/1.5 Arial,sans-serif;color:#142b40;max-width:54rem;margin:2rem auto;padding:0 1rem;overflow-wrap:anywhere}h1{font-size:1.65rem}dt{font-weight:700}dd{margin:0 0 .65rem}dl div{border-bottom:1px solid #cbd5e1;padding:.5rem 0;break-inside:avoid}aside{border:1px solid #64748b;padding:.75rem} @media print{body{margin:0;font-size:11pt}}');
  add(doc.body,'h1','Employer training verification record');
  add(doc.body,'aside',reviewState(review)+'. The employer attested that they reviewed the referenced evidence. This is not an issued course certificate, regulatory compliance determination, or independent validation of the provider or competency.');
  const list=doc.createElement('dl');for(const [label,value] of reviewFields(review)){const group=doc.createElement('div');add(group,'dt',label);add(group,'dd',value);list.append(group);}doc.body.append(list);
  add(doc.body,'p','Retain the original materials and assessment evidence. Check the current verification status before relying on this snapshot. Use the browser Print command to print or save a PDF.');
  return '<!doctype html>\n'+doc.documentElement.outerHTML;
 }
 function downloadLinks(parent,review){
  const url=URL.createObjectURL(new Blob([reviewDocument(review)],{type:'text/html;charset=utf-8'}));urls.push(url);
  const line=element('div','','ed-line'),open=element('a','Open print / save PDF view','live-matrix-link'),download=element('a','Download review (HTML)','live-matrix-link');
  open.href=url;open.target='_blank';open.rel='noopener noreferrer';download.href=url;download.download='employer-training-verification.html';line.append(open,download);parent.append(line);
 }
 function validateReview(value){
  return value&&uuid(value.id)&&Object.hasOwn(courseNames,value.course)&&(!value.matchesEvidence||value.course===record.course)&&value.statementVersion==='employer-evidence-review-v1'&&instant(value.recordedAt)&&
   typeof value.matchesEvidence==='boolean'&&typeof value.employeeName==='string'&&value.employeeName.trim()&&[...value.employeeName].length<=161&&
   typeof value.sourceEvidence==='string'&&value.sourceEvidence.trim()&&[...value.sourceEvidence].length<=300&&
   typeof value.completedOn==='string'&&(/^\d{4}-\d{2}-\d{2}$/.test(value.completedOn)||(value.course==='air'&&/^\d{4}-\d{2}$/.test(value.completedOn)))&&
   Object.entries(sizes).every(([k,max])=>clean(value[k],max)===value[k])&&
   (value.withdrawnAt===null?value.withdrawalReason===null:instant(value.withdrawnAt)&&Date.parse(value.withdrawnAt)>=Date.parse(value.recordedAt)&&clean(value.withdrawalReason,300)===value.withdrawalReason);
 }
 function validState(result){
  return result&&result.source===record.source&&result.recordId===record.id&&result.course===record.course&&result.sourceWithdrawn===record.withdrawn&&result.evidenceVersion===evidenceVersion&&
   instant(result.retrievedAt)&&Number.isSafeInteger(result.total)&&result.total>=0&&Array.isArray(result.history)&&result.history.length===Math.min(pageSize,Math.max(0,result.total-offset))&&
   result.history.every(r=>validateReview(r)&&Date.parse(r.withdrawnAt||r.recordedAt)<=Date.parse(result.retrievedAt))&&
   (result.current===null||(result.total>0&&validateReview(result.current)&&result.current.withdrawnAt===null&&Date.parse(result.current.recordedAt)<=Date.parse(result.retrievedAt)));
 }
 function availability(){
  loadButton.disabled=busy||!!frozen||!digest(evidenceVersion);
  previous.disabled=busy||!!frozen||offset===0;
  next.disabled=busy||!!frozen||!state||offset+pageSize>=state.total;
 }
 function validateForm(){
  if(!state||state.current||state.sourceWithdrawn||frozen)return;
  const invalid=Object.entries(sizes).filter(([k,max])=>!clean(form.elements[k].value,max)).map(([k,max])=>(k==='modeBasis'?modeLabels[record.course]:labels[k])+' (1–'+max+' characters)');
  get('liveReviewMissing').textContent=invalid.length?'Missing or invalid documentation: '+invalid.join('; ')+'.':!form.elements.confirmed.checked?'Confirm you reviewed the referenced evidence.':'All documentation fields entered. Regulatory completeness is not independently established.';
  save.disabled=busy||invalid.length>0||!form.elements.confirmed.checked;
 }
 form.addEventListener('input',validateForm);form.addEventListener('change',validateForm);
 function render(result){
  clearContent();state=result;content.hidden=false;
  if(result.current){
   currentBox.append(element('p',reviewState(result.current),'live-review-state'));
   addFields(currentBox,result.current);downloadLinks(currentBox,result.current);
   withdrawForm.hidden=false;
  }else if(result.sourceWithdrawn){
   currentBox.append(element('p','Underlying training record withdrawn. No new verification can be recorded.','live-review-state'));
  }else{
   currentBox.append(element('p','No active employer verification. Complete the missing documentation below.','live-review-state'));
   form.hidden=false;get('liveReviewModeLabel').textContent=modeLabels[record.course];
   if(record.source==='external')for(const key of ['scope','provider','providerAddress','materials'])form.elements[key].value=record.details[key];
   validateForm();
  }
  for(const review of result.history){
   const detail=element('details','','live-review-history-row');
   detail.append(element('summary',review.reviewerName+' — '+when(review.recordedAt)+' — '+reviewState(review)));
   addFields(detail,review);downloadLinks(detail,review);history.append(detail);
  }
  if(!result.history.length)history.append(element('p','No verification history.','live-muted'));
  get('liveReviewPages').hidden=result.total<=pageSize;availability();
 }
 async function load(message=''){
  if(!record||!visible()||!digest(evidenceVersion)||busy||frozen)return;
  const turn=++generation;busy=true;clearContent();availability();status.textContent=message||'Loading employer verification…';
  const active=()=>visible()&&record&&turn===generation;
  try{
   const result=await request('training-reviews?'+new URLSearchParams({source:record.source,recordId:record.id,offset:String(offset)}));
   if(!active())return;
   if(!validState(result))throw Error('Review or evidence changed');
   if(offset>0&&offset>=result.total){offset=Math.max(0,Math.floor((result.total-1)/pageSize)*pageSize);busy=false;return load(message);}
   busy=false;render(result);status.textContent=message||'Verification history retrieved.';status.focus();
  }catch(error){
   if(!active())return;
   if(error.status===401){unauthorized(error);return;}
   clearContent();status.textContent=(message?message+' ':'')+'Verification unavailable or underlying evidence changed. Refresh the record before trying again.';status.focus();
  }finally{if(active()){busy=false;availability();validateForm();}}
 }
 function freeze(mode,payload){
  frozen={mode,payload};fields.disabled=true;withdrawFields.disabled=true;availability();
  discard.hidden=mode!=='record';withdrawDiscard.hidden=mode!=='withdraw';
 }
 async function submit(mode){
  if(!record||!state||busy||!visible()||(frozen&&frozen.mode!==mode))return;
  const button=mode==='record'?save:withdrawSave;
  if(!frozen){
   if(mode==='record'){
    if(state.current||state.sourceWithdrawn||!form.elements.confirmed.checked)return;
    const data=Object.fromEntries(Object.entries(sizes).map(([k,max])=>[k,clean(form.elements[k].value,max)]));
    if(Object.values(data).some(v=>!v)){validateForm();return;}
    freeze(mode,{source:record.source,recordId:record.id,reviewId:crypto.randomUUID(),evidenceVersion,confirmed:true,...data});
   }else{
    const reason=clean(withdrawForm.elements.reason.value,300);
    if(!state.current||!reason||!withdrawForm.elements.confirmed.checked){status.textContent='Enter a correction reason (1–300 characters) and confirm withdrawal.';return;}
    freeze(mode,{source:record.source,recordId:record.id,reviewId:state.current.id,reason,confirmed:true});
   }
  }
  const turn=++generation,payload=frozen.payload;busy=true;availability();button.disabled=true;discard.disabled=true;withdrawDiscard.disabled=true;
  // Hide old printable links during uncertain mutation; a stale active snapshot
  // must not be downloadable while withdrawal may have committed.
  clearUrls();currentBox.querySelectorAll('a').forEach(a=>{a.hidden=true;a.removeAttribute('href');});history.querySelectorAll('a').forEach(a=>{a.hidden=true;a.removeAttribute('href');});
  status.textContent=mode==='record'?'Recording employer verification…':'Withdrawing employer verification…';
  const active=()=>visible()&&record&&generation===turn;
  try{
   const result=await request(mode==='record'?'training-reviews':'training-reviews/withdraw',payload);
   if(!active())return;
   if(!result||result.id!==payload.reviewId||typeof result.withdrawn!=='boolean'||(mode==='withdraw'&&!result.withdrawn))throw Error('Unconfirmed receipt');
   frozen=null;busy=false;offset=0;
   await load(result.withdrawn?'Verification withdrawn; original history retained.':'Employer verification recorded.');
  }catch(error){
   if(!active())return;
   if(error.status===401){unauthorized(error);return;}
   if([400,404,409].includes(error.status)){
    frozen=null;busy=false;offset=0;await load('Review rejected or changed. An earlier attempt may have saved; check the refreshed history.');
   }else{
    status.textContent='The outcome is unconfirmed. Retry the exact same request or close it and refresh verification history.';
    button.textContent=mode==='record'?'Retry recording verification':'Retry withdrawal';button.disabled=false;button.focus();
   }
  }finally{if(active()){busy=false;discard.disabled=false;withdrawDiscard.disabled=false;availability();}}
 }
 function closeUnconfirmed(){
  if(busy||!frozen)return;frozen=null;offset=0;load('Unconfirmed request closed; it may have saved. Check the refreshed history before making another review.');
 }
 loadButton.onclick=()=>{offset=0;load();};
 previous.onclick=()=>{if(offset>0&&!frozen){offset=Math.max(0,offset-pageSize);load();}};
 next.onclick=()=>{if(state&&offset+pageSize<state.total&&!frozen){offset+=pageSize;load();}};
 form.onsubmit=event=>{event.preventDefault();submit('record');};
 withdrawForm.onsubmit=event=>{event.preventDefault();submit('withdraw');};
 discard.onclick=closeUnconfirmed;withdrawDiscard.onclick=closeUnconfirmed;
 return {setRecord,reset};
};
