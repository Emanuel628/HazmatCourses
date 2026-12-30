// Read-only, authenticated evidence retrieval and a local printable snapshot.
const employerRecordWorkspace=({get,request,visible,unauthorized})=>{
 const form=get('liveRecordsFilters'),rows=get('liveRecordsRows'),detailPanel=get('liveRecordDetail');
 const courseNames={ground:'DOT / 49 CFR',air:'Air / ICAO & IATA',sea:'Sea / IMDG'};
 const sourceNames={platform:'Verified platform completion',external:'Employer-reviewed external evidence'};
 const keys=['search','course','source','status'],limit=25;
 const readFilters=()=>Object.fromEntries(keys.map(key=>[key,form.elements[key].value.trim()]));
 const element=(tag,text='',className='')=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;};
 const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
 const str=(value,max)=>typeof value==='string'&&value.trim().length>0&&[...value].length<=max;
 const instant=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value));
 const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
 const month=value=>typeof value==='string'&&/^\d{4}-\d{2}$/.test(value)&&day(value+'-01');
 const common=r=>r&&uuid(r.id)&&Object.hasOwn(courseNames,r.course)&&Object.hasOwn(sourceNames,r.source)&&str(r.first,80)&&str(r.last,80)&&(r.email===null||str(r.email,254))&&
  (day(r.completedOn)||(r.source==='external'&&r.course==='air'&&month(r.completedOn)))&&typeof r.withdrawn==='boolean'&&!(r.source==='platform'&&r.withdrawn);
 const validDetail=(result,summary)=>{
  const r=result?.record,d=r?.details;
  if(!common(r)||r.id!==summary.id||r.source!==summary.source||!instant(result.retrievedAt)||!d||!instant(d.recordedAt)||Date.parse(d.recordedAt)>Date.parse(result.retrievedAt))return false;
  if(r.source==='platform')return str(d.revision,120)&&str(d.evidence,200)&&instant(d.startedAt)&&instant(d.completedAt)&&
   Date.parse(d.startedAt)<=Date.parse(d.completedAt)&&Date.parse(d.completedAt)<=Date.parse(d.recordedAt)&&new Date(d.completedAt).toISOString().slice(0,10)===r.completedOn&&
   Number.isSafeInteger(d.correct)&&Number.isSafeInteger(d.total)&&d.total>=1&&d.total<=10000&&d.correct>=0&&d.correct<=d.total&&d.correct*5>=d.total*4&&['granted','revoked'].includes(d.access);
  return str(d.title,160)&&str(d.scope,500)&&str(d.provider,160)&&str(d.providerAddress,300)&&str(d.materials,300)&&str(d.evidence,300)&&
   (d.reviewOn===null?d.reviewBasis===null:day(d.reviewOn)&&str(d.reviewBasis,300))&&
   (r.withdrawn?instant(d.withdrawnAt)&&Date.parse(d.withdrawnAt)<=Date.parse(result.retrievedAt):d.withdrawnAt===null);
 };
 const when=value=>new Date(value).toISOString().replace('T',' ').replace(/\.\d{3}Z$/,' UTC');
 const certificates=employerCourseCertificates({get,request,visible,unauthorized,element,when,courseNames});
 const verification=employerTrainingReview({get,request,visible,unauthorized,element,when,courseNames});
 const completion=r=>month(r.completedOn)?r.completedOn+' (month precision)':r.completedOn+' (UTC date)';
 const notice=r=>r.source==='platform'?'Supporting platform completion evidence only. This is not an issued certificate, employer certification, or a determination of regulatory compliance.':
  r.withdrawn?'Withdrawn — entered in error. Retained for correction history only; do not rely on this record as active training evidence.':
   'Employer-reviewed external evidence only. The platform has not independently verified the provider, competency or certification. Retain the original supporting records.';
 function recordFields(r,retrievedAt){
  const d=r.details,fields=[['Employee',r.first+' '+r.last],['Course / mode',courseNames[r.course]],['Source',sourceNames[r.source]],['Completion date',completion(r)]];
  if(r.source==='platform')fields.push(['Curriculum revision',d.revision],['Training materials','Curriculum revision recorded; separate materials reference not provided'],['Assessment result',d.correct+' of '+d.total+' correct'],['Learning started (UTC)',when(d.startedAt)],['Completion timestamp (UTC)',when(d.completedAt)],['Evidence reference',d.evidence],['Course access',d.access==='revoked'?'Revoked — completion evidence retained':'Granted'],['Employer certification','Not established by this record'],['Provider name / address','Not recorded in the platform completion record']);
  else fields.push(['Course title',d.title],['Training / assessment scope',d.scope],['Provider',d.provider],['Provider business address',d.providerAddress],['Training materials reference',d.materials],['Completion evidence reference',d.evidence],['Employer review date',d.reviewOn||'Not recorded'],['Review date basis',d.reviewBasis||'Not recorded'],['Record status',r.withdrawn?'Withdrawn — entered in error':'Employer reviewed'],...(r.withdrawn?[['Withdrawn (UTC)',when(d.withdrawnAt)]]:[]));
  fields.push(['Recorded on (UTC)',when(d.recordedAt)],['Retrieved on (UTC)',when(retrievedAt)]);
  return fields;
 }
 function printable(r,retrievedAt,fields){
  const doc=document.implementation.createHTMLDocument('Training evidence record');
  doc.documentElement.lang='en';
  const charset=doc.createElement('meta');charset.setAttribute('charset','utf-8');doc.head.prepend(charset);
  const csp=doc.createElement('meta');csp.httpEquiv='Content-Security-Policy';csp.content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";doc.head.append(csp);
  const style=doc.createElement('style');style.textContent='*{box-sizing:border-box}body{font:16px/1.55 Arial,sans-serif;color:#142b40;margin:2rem auto;padding:0 1.25rem;max-width:55rem;overflow-wrap:anywhere}h1{font-size:1.7rem;line-height:1.2;margin:0 0 1rem}p{margin:.75rem 0}dl{margin:1.5rem 0}dl div{display:grid;grid-template-columns:1fr 2fr;gap:1rem;border-bottom:1px solid #cbd5e1;padding:.6rem 0;break-inside:avoid}dt{font-weight:bold}dd{margin:0}aside{border:1px solid #64748b;padding:.8rem} @media(max-width:35rem){dl div{grid-template-columns:1fr;gap:.2rem}} @media print{body{margin:0;padding:0;font-size:11pt;color:black}h1{font-size:18pt}.print-note{display:none}}';doc.head.append(style);
  const add=(parent,tag,value)=>{const node=doc.createElement(tag);node.textContent=value;parent.append(node);return node;};
  add(doc.body,'h1','Training evidence record');
  add(doc.body,'aside',notice(r));
  const list=doc.createElement('dl');
  for(const [label,value] of fields){const group=doc.createElement('div');add(group,'dt',label);add(group,'dd',value);list.append(group);}
  doc.body.append(list);
  add(doc.body,'p','Snapshot of the evidence retrieved on '+when(retrievedAt)+'. Check the current record and retain supporting documentation before relying on it.');
  const note=add(doc.body,'p','Use your browser’s Print command to print or save this record as a PDF.');note.className='print-note';
  return '<!doctype html>\n'+doc.documentElement.outerHTML;
 }
 let version=0,detailVersion=0,offset=0,total=0,applied=readFilters(),blobUrl=null,opener=null;
 let exportVersion=0,exportUrl=null,exportBusy=false,listReady=false;
 const exportButton=get('liveRecordsExport'),exportLink=get('liveRecordsExportDownload'),exportStatus=get('liveRecordsExportStatus'),exportLimit=1000;
 const filtersApplied=()=>keys.every(key=>readFilters()[key]===applied[key]);
 function syncExport(){
  exportButton.disabled=!listReady||!filtersApplied()||total===0||total>exportLimit||exportBusy;
 }
 function clearExport(){
  exportVersion++;exportBusy=false;exportLink.hidden=true;exportLink.removeAttribute('href');
  if(exportUrl){URL.revokeObjectURL(exportUrl);exportUrl=null;}
  exportStatus.textContent='';syncExport();
 }
 function exportAvailability(){
  syncExport();
  if(!listReady)return;
  if(!filtersApplied())exportStatus.textContent='Apply the changed filters before preparing an export.';
  else if(total>exportLimit)exportStatus.textContent='More than 1,000 records match. Narrow the filters before exporting.';
 }
 async function prepareExport(){
  if(exportButton.disabled||!visible()||!filtersApplied())return;
  clearExport();const current=exportVersion;exportBusy=true;syncExport();exportStatus.textContent='Preparing training evidence CSV…';
  const stillCurrent=()=>visible()&&current===exportVersion&&filtersApplied();
  try{
   const result=await request('training-records/export?'+new URLSearchParams(applied));
   if(!stillCurrent())return;
   if(!result||!Number.isSafeInteger(result.count)||result.count<0||result.count>exportLimit||!instant(result.retrievedAt)||typeof result.csv!=='string'||!result.csv.startsWith('\ufeff"Employee first name",')||!result.csv.endsWith('\r\n')||new Blob([result.csv]).size>8*1024*1024)throw Error('Invalid export');
   if(result.count===0){exportStatus.textContent='No records currently match. Apply filters to refresh.';return;}
   exportUrl=URL.createObjectURL(new Blob([result.csv],{type:'text/csv;charset=utf-8'}));
   exportLink.href=exportUrl;exportLink.hidden=false;
   exportStatus.textContent=new Intl.NumberFormat().format(result.count)+' matching '+(result.count===1?'record':'records')+' ready to download (retrieved '+when(result.retrievedAt)+').';
  }catch(error){
   if(!stillCurrent())return;
   if(error.status===401){unauthorized(error);return;}
   exportStatus.textContent=error.code==='TRAINING_EXPORT_LIMIT'?'More than the allowed export size matches. Narrow the filters and try again.':'Export unavailable. No CSV was prepared. Try again.';
  }finally{if(stillCurrent()){exportBusy=false;syncExport();}}
 }
 exportButton.onclick=prepareExport;
 const onFilterEdit=()=>{clearExport();exportAvailability();if(!detailPanel.hidden)clearDetail();};
 form.addEventListener('input',onFilterEdit);form.addEventListener('change',onFilterEdit);
 function clearDetail(restore=false){
  detailVersion++;certificates.reset();verification.reset();detailPanel.hidden=true;get('liveRecordDetailFields').replaceChildren();get('liveRecordDetailStatus').textContent='';get('liveRecordNotice').textContent='';
  for(const id of ['liveRecordPrint','liveRecordDownload']){get(id).hidden=true;get(id).removeAttribute('href');}
  if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}
  if(restore&&opener?.isConnected)opener.focus();
  opener=null;
 }
 function clearResults(){listReady=false;clearExport();rows.replaceChildren();get('liveRecordsPagination').hidden=true;get('liveRecordsPrevious').disabled=true;get('liveRecordsNext').disabled=true;total=0;}
 function reset(){version++;clearDetail();clearResults();form.reset();applied=readFilters();offset=0;get('liveRecordsStatus').textContent='';}
 async function showRecord(summary,button){
  clearDetail();opener=button;const current=detailVersion;detailPanel.hidden=false;get('liveRecordDetailHeading').focus();get('liveRecordDetailStatus').textContent='Loading record…';
  const stillCurrent=()=>visible()&&current===detailVersion;
  try{
   const result=await request('training-record?'+new URLSearchParams({source:summary.source,id:summary.id}));
   if(!stillCurrent())return;
   if(!validDetail(result,summary))throw Error('Invalid record');
   const r=result.record,fields=recordFields(r,result.retrievedAt),list=get('liveRecordDetailFields');
   get('liveRecordNotice').textContent=notice(r);
   for(const [label,value] of fields){const group=element('div');group.append(element('dt',label),element('dd',value));list.append(group);}
   blobUrl=URL.createObjectURL(new Blob([printable(r,result.retrievedAt,fields)],{type:'text/html;charset=utf-8'}));
   for(const id of ['liveRecordPrint','liveRecordDownload']){get(id).href=blobUrl;get(id).hidden=false;}
   certificates.setRecord(r,result.evidenceVersion);
   verification.setRecord(r,result.evidenceVersion);
   get('liveRecordDetailStatus').textContent='Record retrieved.';
  }catch(error){
   if(!stillCurrent())return;
   if(error.status===401){unauthorized(error);return;}
   get('liveRecordDetailFields').replaceChildren();get('liveRecordNotice').textContent='';
   if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}
   for(const id of ['liveRecordPrint','liveRecordDownload']){get(id).hidden=true;get(id).removeAttribute('href');}
   get('liveRecordDetailStatus').textContent='Record unavailable. Close this view and refresh the results before trying again.';
  }
 }
 async function load(){
  if(!visible())return;
  const current=++version;clearDetail();clearResults();get('liveRecordsStatus').textContent='Loading training records…';
  const stillCurrent=()=>visible()&&current===version;
  try{
   const result=await request('training-records?'+new URLSearchParams({...applied,limit:String(limit),offset:String(offset)}));
   if(!stillCurrent())return;
   if(!result||!Number.isSafeInteger(result.total)||result.total<0||!Array.isArray(result.records)||result.records.length!==Math.min(limit,Math.max(0,result.total-offset))||!result.records.every(common))throw Error('Invalid record results');
   if(offset>0&&offset>=result.total){offset=Math.max(0,Math.floor((result.total-1)/limit)*limit);return load();}
   total=result.total;
   const list=element('ul','','live-evidence-list');
   for(const r of result.records){
    const item=element('li','','live-evidence-row'),identity=element('div'),source=element('div'),dates=element('div');
    identity.append(element('strong',r.first+' '+r.last),...(r.email?[element('p',r.email,'live-muted')]:[]));
    source.append(element('strong',courseNames[r.course]),element('p',sourceNames[r.source],'live-muted'));
    dates.append(element('p',completion(r)),...(r.withdrawn?[element('span','Withdrawn — entered in error','live-renewal-status live-renewal-past')]:[]));
    const button=element('button','View record');button.type='button';button.setAttribute('aria-label','View record for '+r.first+' '+r.last+', '+courseNames[r.course]+', '+r.completedOn+', '+sourceNames[r.source]);
    button.onclick=()=>showRecord(r,button);item.append(identity,source,dates,button);list.append(item);
   }
   if(result.records.length)rows.replaceChildren(list);else{const empty=element('div','','live-record-empty');empty.append(element('h3','No matching training records'),element('p','Try adjusting your filters or clearing them to see all available records.','live-muted'));const clear=element('button','Clear filters');clear.type='button';clear.onclick=()=>get('liveRecordsClear').click();empty.append(clear);rows.replaceChildren(empty);}
   get('liveRecordsStatus').textContent=total?new Intl.NumberFormat().format(offset+1)+'–'+new Intl.NumberFormat().format(offset+result.records.length)+' of '+new Intl.NumberFormat().format(total)+' records':'No matching records.';
   get('liveRecordsPagination').hidden=total<=limit;get('liveRecordsPrevious').disabled=offset===0;get('liveRecordsNext').disabled=offset+limit>=total;
   listReady=true;exportAvailability();
  }catch(error){if(!stillCurrent())return;if(error.status===401){unauthorized(error);return;}clearResults();get('liveRecordsStatus').textContent='Training records unavailable. Apply filters to retry.';}
 }
 form.onsubmit=event=>{event.preventDefault();applied=readFilters();offset=0;load();};
 get('liveRecordsClear').onclick=()=>{form.reset();applied=readFilters();offset=0;load();};
 get('liveRecordsPrevious').onclick=()=>{if(offset>0){offset=Math.max(0,offset-limit);load();get('liveRecordsStatus').focus();}};
 get('liveRecordsNext').onclick=()=>{if(offset+limit<total){offset+=limit;load();get('liveRecordsStatus').focus();}};
 get('liveRecordClose').onclick=()=>clearDetail(true);
 return Object.freeze({load,reset});
};
