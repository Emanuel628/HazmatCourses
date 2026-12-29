// Read-only purchase history and verified local payment record snapshots.
const employerPurchaseWorkspace=({get,request,visible,unauthorized})=>{
 const form=get('livePurchaseFilters'),root=get('livePurchaseRows'),status=get('livePurchaseStatus'),pager=get('livePurchasePagination'),
  previous=get('livePurchasePrevious'),next=get('livePurchaseNext'),detail=get('livePurchaseDetail'),heading=get('livePurchaseDetailHeading'),
  detailStatus=get('livePurchaseDetailStatus'),fields=get('livePurchaseFields'),note=get('livePurchaseNotice'),print=get('livePurchasePrint'),download=get('livePurchaseDownload');
 const element=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 const courseNames={ground:'DOT / 49 CFR',air:'Air / ICAO & IATA',sea:'Sea / IMDG',forklift:'Forklift operator theory'};
 const courseLabel=course=>Object.hasOwn(courseNames,course)?courseNames[course]:'Other course ('+course+')';
 const stateNames={pending:'Payment pending',paid:'Payment confirmed',refunded:'Full refund recorded',review:'Payment review needed'};
 const formatMoney=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
 const money=v=>formatMoney.format(v/100), when=v=>new Date(v).toISOString().replace('T',' ').replace(/\.\d{3}Z$/,' UTC');
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const instant=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
 const str=(v,n)=>typeof v==='string'&&v.trim().length>0&&[...v].length<=n;
 const validRow=(r,retrieved)=>r&&uuid(r.id)&&str(r.employeeName,161)&&str(r.course,100)&&r.currency==='usd'&&
  Number.isSafeInteger(r.amountMinor)&&r.amountMinor>0&&r.amountMinor<=2147483647&&Object.hasOwn(stateNames,r.status)&&instant(r.createdAt)&&Date.parse(r.createdAt)<=Date.parse(retrieved)&&
  (r.paidAt===null?['pending','review'].includes(r.status):r.status!=='pending'&&instant(r.paidAt)&&Date.parse(r.paidAt)>=Date.parse(r.createdAt)&&Date.parse(r.paidAt)<=Date.parse(retrieved))&&
  (r.status==='refunded'?instant(r.refundRecordedAt)&&Date.parse(r.refundRecordedAt)>=Date.parse(r.paidAt)&&Date.parse(r.refundRecordedAt)<=Date.parse(retrieved):r.refundRecordedAt===null);
 const checkout=get('liveCheckout'),checkoutRows=get('liveCheckoutRows'),checkoutStatus=get('liveCheckoutStatus'),checkoutMode=get('liveCheckoutMode'),checkoutPages=get('liveCheckoutPages'),
  checkoutRefresh=get('liveCheckoutRefresh'),checkoutPrevious=get('liveCheckoutPrevious'),checkoutNext=get('liveCheckoutNext');
 const checkoutLimit=25;
 let checkoutGeneration=0,checkoutOffset=0,checkoutTotal=0,checkoutBusy=false;
 const checkoutEnabled=()=>window.__HAZMAT_PAYMENTS_LIVE__===true;
 function checkoutControls(){
  checkoutRefresh.disabled=checkoutBusy;
  checkoutPrevious.disabled=checkoutBusy||checkoutOffset===0;
  checkoutNext.disabled=checkoutBusy||checkoutOffset+checkoutLimit>=checkoutTotal;
  checkoutRows.querySelectorAll('button').forEach(button=>button.disabled=checkoutBusy);
 }
 function resetCheckout(){
  checkoutGeneration++;checkout.hidden=true;checkoutRows.replaceChildren();checkoutRows.setAttribute('aria-busy','false');
  checkoutMode.hidden=true;checkoutStatus.textContent='';checkoutPages.hidden=true;checkoutOffset=0;checkoutTotal=0;checkoutBusy=false;checkoutControls();
 }
 async function loadCheckout(page=0){
  if(!checkoutEnabled()||!visible()||checkoutBusy)return;
  const marker=++checkoutGeneration;checkout.hidden=false;checkoutRows.replaceChildren();checkoutRows.setAttribute('aria-busy','true');
  checkoutMode.hidden=true;checkoutPages.hidden=true;checkoutStatus.textContent='Retrieving pending training requests…';
  try{
   const result=await request('checkout-requests?'+new URLSearchParams({offset:page}));
   if(marker!==checkoutGeneration||!visible())return;
   if(result.configured!==true||result.available!==true){checkoutStatus.textContent='Checkout is unavailable until this course is approved for release.';return;}
   if(!Array.isArray(result.requests)||!Number.isSafeInteger(result.total)||result.total<0||typeof result.live!=='boolean'||
    result.requests.length!==Math.min(checkoutLimit,Math.max(0,result.total-page))||
    new Set(result.requests.map(r=>r?.id)).size!==result.requests.length||
    result.requests.some(r=>!r||!uuid(r.id)||!str(r.employee,161)||!['ground','forklift'].includes(r.course_key)||!Number.isSafeInteger(r.amount)||r.amount<50||r.amount>2147483647||!['ready','pending'].includes(r.state)))throw Error('Invalid checkout request list');
   checkoutOffset=page;checkoutTotal=result.total;checkoutMode.hidden=result.live;
   if(page>0&&!result.requests.length){
    checkoutStatus.textContent='No requests remain on this page. Return to the previous page or refresh.';
    checkoutPages.hidden=false;checkoutControls();return;
   }
   checkoutStatus.textContent=result.total?(page+1)+'–'+(page+result.requests.length)+' of '+result.total+' '+(result.total===1?'request awaiting payment.':'requests awaiting payment.'):'No training requests awaiting payment.';
   for(const row of result.requests){
    const item=element('div','','live-evidence-row live-checkout-row'),identity=element('div'),payment=element('div');
    identity.append(element('strong',row.employee),element('p',courseLabel(row.course_key),'live-muted'));
    payment.append(element('strong',money(row.amount)+' USD'),element('p',row.state==='pending'?'Payment pending':'Ready for checkout','live-purchase-state'));
    const button=element('button',row.state==='pending'?'Continue checkout':'Pay '+money(row.amount),'ed-primary');
    button.type='button';button.setAttribute('aria-label',button.textContent+' for '+row.employee);
    button.onclick=async()=>{
     if(checkoutBusy||!visible()||marker!==checkoutGeneration)return;
     checkoutBusy=true;checkoutControls();checkoutStatus.textContent='Preparing secure Stripe checkout…';
     let redirecting=false;
     try{
      const response=await request('checkout',{requestId:row.id,expectedAmount:row.amount});
      if(marker!==checkoutGeneration||!visible())return;
      const url=new URL(response.url);
      if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.username||url.password||url.port||response.amountMinor!==row.amount||response.currency!=='usd'||response.live!==result.live)throw Error('Invalid checkout response');
      location.assign(url.href);redirecting=true;
     }catch(error){
      if(marker!==checkoutGeneration||!visible())return;
      if(error.status===401){unauthorized(error);return;}
      checkoutStatus.textContent=error.status===409?'The order changed or requires payment reconciliation. Refresh before attempting payment again.':'Checkout is unavailable. No payment has been confirmed.';
     }finally{
      if(marker===checkoutGeneration&&visible()&&!redirecting){checkoutBusy=false;checkoutControls();if(document.activeElement===document.body)button.focus();}
     }
    };
    item.append(identity,payment,button);checkoutRows.append(item);
   }
   checkoutPages.hidden=checkoutTotal<=checkoutLimit;checkoutControls();
  }catch(error){if(marker===checkoutGeneration&&visible()){if(error.status===401)unauthorized(error);else checkoutStatus.textContent='Checkout requests unavailable. Refresh to retry.';}}
  finally{if(marker===checkoutGeneration)checkoutRows.setAttribute('aria-busy','false');}
 }
 checkoutRefresh.onclick=()=>loadCheckout(0);
 checkoutPrevious.onclick=()=>{loadCheckout(Math.max(0,checkoutOffset-checkoutLimit));checkoutStatus.focus();};
 checkoutNext.onclick=()=>{loadCheckout(checkoutOffset+checkoutLimit);checkoutStatus.focus();};
 const filterNames=['search','course','status'],read=()=>Object.fromEntries(filterNames.map(k=>[k,form.elements[k].value.trim()])),limit=25;
 let generation=0,detailGeneration=0,offset=0,total=0,applied=read(),url=null,opener=null;
 const filtersMatch=()=>filterNames.every(k=>read()[k]===applied[k]);
 function clearPrint(){
  for(const link of [print,download]){link.hidden=true;link.removeAttribute('href');}
  if(url){URL.revokeObjectURL(url);url=null;}
 }
 function closeDetail(restore=false){
  detailGeneration++;detail.hidden=true;detailStatus.textContent='';fields.replaceChildren();note.textContent='';clearPrint();
  if(restore&&opener?.isConnected)opener.focus();opener=null;
 }
 function clearResults(){
  generation++;closeDetail();root.replaceChildren();pager.hidden=true;previous.disabled=true;next.disabled=true;total=0;
 }
 function reset(){resetCheckout();clearResults();form.reset();offset=0;applied=read();status.textContent='';}
 const explanation=r=>r.status==='pending'?'Payment has not been confirmed. This order is not a receipt or proof of payment.':
  r.status==='review'?'The stored payment record requires review. A refund or incomplete payment evidence may be involved. The net amount and any partial refund amount are not established; no payment document is available.':
  r.status==='refunded'?'The ledger records a full refund. This historical payment record is not proof of an active paid enrollment.':
   'The ledger records a confirmed payment. This does not establish course access or completion.';
 function values(r,retrieved){
  return [['Order reference',r.id],['Employer (current account name)',r.company],['Employee',r.employeeName],['Course',courseLabel(r.course)],
   ['Payment status',stateNames[r.status]],['Original order amount',money(r.amountMinor)+' USD'],['Order created (UTC)',when(r.createdAt)],
   ['Payment recorded (UTC)',r.paidAt?when(r.paidAt):'Not confirmed'],...(r.refundRecordedAt?[['Full refund recorded (UTC)',when(r.refundRecordedAt)]]:[]),['Retrieved (UTC)',when(retrieved)]];
 }
 function addFields(doc,dl,items){
  for(const [label,value] of items){const div=doc.createElement('div'),dt=doc.createElement('dt'),dd=doc.createElement('dd');dt.textContent=label;dd.textContent=value;div.append(dt,dd);dl.append(div);}
 }
 function printable(r,retrieved){
  const doc=document.implementation.createHTMLDocument('Payment record — '+r.id);
  doc.documentElement.lang='en';const charset=doc.createElement('meta');charset.charset='utf-8';doc.head.prepend(charset);
  const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";doc.head.append(policy);
  const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';doc.head.append(viewport);
  const style=doc.createElement('style');style.textContent='@page{size:letter;margin:16mm}*{box-sizing:border-box}body{font:15px/1.5 system-ui,sans-serif;color:#183348;background:#f4f7fa;margin:0;padding:24px;overflow-wrap:anywhere}main{max-width:800px;margin:auto;background:#fff;border:1px solid #bac7d3;border-top:7px solid #183348;padding:28px}h1{font-size:27px;margin:0 0 8px}header{border-bottom:1px solid #bac7d3;padding-bottom:16px}header p{margin:6px 0}.amount{font-size:26px;font-weight:700}.state{font-weight:700}dl{display:grid;grid-template-columns:1fr 1fr;gap:16px}dt{font-weight:700;font-size:12px}dd{margin:3px 0 0}footer{border-top:1px solid #bac7d3;padding-top:12px;font-size:13px}@media(max-width:520px){body{padding:8px}main{padding:16px}dl{grid-template-columns:1fr}}@media print{body{padding:0;background:white;font-size:12px}main{border:0;padding:0}div{break-inside:avoid}.print-note{display:none}}';doc.head.append(style);
  const append=(parent,tag,text,cls)=>{const n=doc.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;};
  const main=append(doc.body,'main',''),header=append(main,'header','');
  append(header,'h1','Payment record');append(header,'p',stateNames[r.status],'state');append(header,'p','Original order amount: '+money(r.amountMinor)+' USD','amount');
  const dl=append(main,'dl','');addFields(doc,dl,values(r,retrieved));
  const footer=append(main,'footer','');append(footer,'p',explanation(r));append(footer,'p','This is a local ledger snapshot, not an invoice, tax document or payment processor-issued receipt. The current ledger and original processor receipt remain authoritative.');
  append(footer,'p','Use your browser’s Print command to print or save as PDF.','print-note');
  return '<!doctype html>\n'+doc.documentElement.outerHTML;
 }
 async function showOrder(row,button){
  closeDetail();opener=button;const marker=detailGeneration;detail.hidden=false;heading.focus();detailStatus.textContent='Retrieving current order…';
  const current=()=>visible()&&marker===detailGeneration&&filtersMatch();
  try{
   const result=await request('purchase-order?'+new URLSearchParams({id:row.id}));
   if(!current())return;
   const r=result?.order;
   if(!instant(result?.retrievedAt)||!validRow(r,result.retrievedAt)||r.id!==row.id||r.course!==row.course||r.amountMinor!==row.amountMinor||r.employeeName!==row.employeeName||!str(r.company,120))throw Error('Invalid order');
   addFields(document,fields,values(r,result.retrievedAt));note.textContent=explanation(r);
   if(['paid','refunded'].includes(r.status)){
    url=URL.createObjectURL(new Blob([printable(r,result.retrievedAt)],{type:'text/html;charset=utf-8'}));print.href=url;download.href=url;download.download='payment-record-'+r.id+'.html';print.hidden=false;download.hidden=false;
   }
   detailStatus.textContent=r.status===row.status?'Current order retrieved.':'Order status changed since the list was retrieved. The current status is shown here.';
  }catch(error){
   if(!current())return;
   if(error.status===401){unauthorized(error);return;}
   clearPrint();fields.replaceChildren();note.textContent='';detailStatus.textContent='Order unavailable. Refresh the purchase history and try again.';
  }
 }
 function render(r){
  const item=element('div','','live-evidence-row live-purchase-row'),identity=element('div'),payment=element('div'),timing=element('div');
  identity.append(element('strong',r.employeeName),element('p',courseLabel(r.course)),element('p','Order '+r.id,'live-muted'));
  payment.append(element('strong',money(r.amountMinor)+' USD'),element('p',stateNames[r.status],'live-purchase-state'));
  timing.append(element('p','Created '+when(r.createdAt)),...(r.paidAt?[element('p','Payment recorded '+when(r.paidAt),'live-muted')]:[]));
  const button=element('button','View order');button.type='button';button.setAttribute('aria-label','View order for '+r.employeeName+', '+courseLabel(r.course)+', '+r.id);
  button.onclick=()=>showOrder(r,button);item.append(identity,payment,timing,button);root.append(item);
 }
 async function load(page=0){
  if(!visible())return;clearResults();const marker=generation;status.textContent='Loading purchase history…';
  const current=()=>visible()&&marker===generation&&filtersMatch();
  try{
   const result=await request('purchases?'+new URLSearchParams({...applied,limit,offset:page}));
   if(!current())return;
   if(!instant(result?.retrievedAt)||!Number.isSafeInteger(result.total)||result.total<0||!Array.isArray(result.orders)||result.orders.length!==Math.min(limit,Math.max(0,result.total-page))||
    !result.orders.every(r=>validRow(r,result.retrievedAt))||new Set(result.orders.map(r=>r.id)).size!==result.orders.length)throw Error('Invalid result');
   total=result.total;offset=page;
   if(page>0&&!result.orders.length){status.textContent='No orders remain on this page. Apply filters to refresh.';pager.hidden=false;previous.disabled=false;return;}
   if(!total){status.textContent=filterNames.some(k=>applied[k])?'No orders match these filters.':'No stored orders yet. Enrollment requests alone are not purchases.';return;}
   result.orders.forEach(render);pager.hidden=total<=limit;previous.disabled=page===0;next.disabled=page+limit>=total;
   status.textContent=(page+1)+'–'+(page+result.orders.length)+' of '+total+' '+(total===1?'order':'orders')+' · Retrieved '+when(result.retrievedAt);
  }catch(error){
   if(!current())return;
   if(error.status===401){unauthorized(error);return;}
   status.textContent='Purchase history unavailable. No payment status can be confirmed. Apply filters to retry.';
  }
 }
 form.onsubmit=event=>{event.preventDefault();applied=read();load(0);};
 const changed=()=>{clearResults();status.textContent='Apply filters to retrieve matching orders.';};
 form.addEventListener('input',changed);form.addEventListener('change',changed);
 get('livePurchaseClear').onclick=()=>{form.reset();applied=read();load(0);};
 get('livePurchaseClose').onclick=()=>closeDetail(true);previous.onclick=()=>{load(Math.max(0,offset-limit));status.focus();};next.onclick=()=>{load(offset+limit);status.focus();};
 return {load:()=>{applied=read();if(checkoutEnabled())loadCheckout(0);return load(0);},reset};
};
