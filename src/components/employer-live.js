const liveEmployer=(()=>{
 const get=id=>document.getElementById(id), directory=get('liveEmployerDirectory'), form=get('liveEmployerContact'), search=get('liveEmployerSearch');
 let routeEpoch=0,active=false,poll=null,generation=0,offset=0,editing=null,contactOpener=null,busy=false,selected=new Map(),displayed=[],choicesRequest=null;
 function selection(){get('liveEmployeeBulkActions').hidden=!selected.size;const all=get('liveEmployerSelectAll');if(all){all.checked=displayed.length>0&&selected.size===displayed.length;all.indeterminate=selected.size>0&&!all.checked;}get('liveEmployerAssignSelected').disabled=!selected.size;get('liveEmployerDeleteSelected').disabled=!selected.size;get('liveEmployerClearSelection').disabled=!selected.size;get('liveEmployerSelection').textContent=selected.size+' selected';}
 function resetSelection(){selected.clear();for(const check of get('liveEmployerRows').querySelectorAll('tbody input[type=checkbox]'))check.checked=false;selection();}
 get('liveEmployerClearSelection').onclick=()=>{resetSelection();get('liveEmployerSelectAll')?.focus();};
 let statusTimer=null;
 const status=(message,success=false)=>{clearTimeout(statusTimer);if(!active)return;const node=get('liveEmployerStatus');node.textContent=message;node.classList.toggle('live-success-toast',success&&Boolean(message));if(success&&message)statusTimer=setTimeout(()=>{if(node.textContent===message){node.textContent='';node.classList.remove('live-success-toast');}},5000);};
 let openRowMenu=null,filterTimer=null,filterPending=false;
 function closeRowMenu(restore=false){if(!openRowMenu)return;const {menu,trigger}=openRowMenu;openRowMenu=null;if(menu.matches(':popover-open'))menu.hidePopover();trigger.setAttribute('aria-expanded','false');if(restore&&trigger.isConnected)trigger.focus();}
 function positionRowMenu(menu,trigger){const r=trigger.getBoundingClientRect(),width=menu.offsetWidth,height=menu.offsetHeight;menu.style.left=Math.max(8,Math.min(innerWidth-width-8,r.right-width))+'px';menu.style.top=Math.max(8,Math.min(innerHeight-height-8,r.bottom+height+8<=innerHeight?r.bottom+4:r.top-height-4))+'px';}
 function repositionOpenRowMenu(){if(!openRowMenu)return;const {menu,trigger}=openRowMenu;if(!trigger.isConnected||!menu.matches(':popover-open'))return;positionRowMenu(menu,trigger);}
 document.addEventListener('pointerdown',event=>{if(openRowMenu&&!openRowMenu.menu.contains(event.target)&&!openRowMenu.trigger.contains(event.target))closeRowMenu();},true);
 window.addEventListener('resize',repositionOpenRowMenu);
 document.addEventListener('scroll',event=>{if(openRowMenu&&!openRowMenu.menu.contains(event.target))repositionOpenRowMenu();},true);
 function rowMenu(trigger,menu){trigger.type='button';trigger.className='live-row-trigger';trigger.textContent='…';trigger.setAttribute('aria-expanded','false');menu.className='live-row-menu';menu.setAttribute('popover','manual');
  trigger.onclick=()=>{if(openRowMenu?.menu===menu){closeRowMenu(true);return;}closeRowMenu();openRowMenu={menu,trigger};menu.showPopover();trigger.setAttribute('aria-expanded','true');positionRowMenu(menu,trigger);menu.querySelector('button').focus({preventScroll:true});};
  menu.addEventListener('toggle',()=>{if(!menu.matches(':popover-open')){trigger.setAttribute('aria-expanded','false');if(openRowMenu?.menu===menu)openRowMenu=null;}});
  menu.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeRowMenu(true);}else if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();const items=[...menu.querySelectorAll('button')],i=items.indexOf(document.activeElement);items[event.key==='Home'?0:event.key==='End'?items.length-1:i<0?(event.key==='ArrowDown'?0:items.length-1):(i+(event.key==='ArrowDown'?1:-1)+items.length)%items.length].focus({preventScroll:true});}});
 }
 const viewRoutes={overview:'employer-live',people:'employer-live-people',training:'employer-live-training',external:'employer-live-external',notices:'employer-live-notices',certs:'employer-live-certs',assign:'employer-live-assign',settings:'employer-live-settings',purchases:'employer-live-purchases'};
 const recordWorkspace=employerRecordWorkspace({get,request,visible:()=>active&&!directory.hidden&&!get('live-panel-certs').hidden,unauthorized:failure});
 const settingsWorkspace=employerAccountSettings({get,request,visible:()=>active&&!directory.hidden&&!get('live-panel-settings').hidden,unauthorized:failure,sessionEpoch:()=>routeEpoch,
  onCompany:name=>{if(active&&!directory.hidden){const heading=get('liveEmployerCompany');heading.textContent=name;heading.title=name;}},
  onDirectoryChanged:async()=>{if(!active||directory.hidden)return;resetImport();clear();offset=0;await list();if(!get('live-panel-settings').hidden)await loadDepartments();}});
 const purchaseWorkspace=employerPurchaseWorkspace({get,request,visible:()=>active&&!directory.hidden&&!get('live-panel-purchases').hidden,unauthorized:failure});
 let setupAction=null,overviewVersion=0;
 const overviewNumber=new Intl.NumberFormat();
 const courseNames={ground:'DOT / 49 CFR',air:'Air / ICAO & IATA',sea:'Sea / IMDG',forklift:'Forklift safety theory',other:'Other courses'};
 const renewalNames={past:'Planning date passed',today:'Planning date today',future:'Future planning date',review:'Employer review needed'};
 const coursePaths={ground:'/courses/ground',air:'/courses/air',sea:'/courses/sea'};
 const accessNames={granted:'Access granted',unissued:'Access not issued',revoked:'Access revoked'};
 function focusView(name){closeRowMenu();clearTimeout(filterTimer);get('liveAccountMenu').open=false;if(get('liveEmployerStatus').classList.contains('live-success-toast'))status('');if(name!=='people'){const unresolved=Boolean(importCommit);resetImport();get('liveImportDetails').open=false;if(unresolved)status('Import result was not confirmed before leaving Employees. Check the directory before starting another import.');}if(name==='assign'&&bulkTarget){const targets=bulkTarget;bulkTarget=null;startBulk(targets);}else if(name!=='assign'){resetBulk();resetSelection();clearSuggestions();if(!pendingEnrollment)invalidateEnrollment();}get('live-heading-'+name).focus();if(name==='overview')loadOverview();else{overviewVersion++;resetForklift();}if(name==='training')loadTraining(true);else{trainingVersion++;clearTrainingResults();get('liveTrainingStatus').textContent='';}if(name==='external'){if(externalTarget){externalContact=externalTarget;externalTarget=null;externalApplied=readExternalFilters();externalOffset=0;}loadExternal();}else resetExternal();if(name==='notices')loadNotices();else resetNotices();if(name==='certs')recordWorkspace.load();else recordWorkspace.reset();if(name==='purchases')purchaseWorkspace.load();else purchaseWorkspace.reset();if(name==='settings'){settingsWorkspace.load();loadDepartments();}else{departmentVersion++;settingsWorkspace.reset();}if(name==='people'&&filterPending)scheduleFilter(0);if(name==='people'&&setupAction){const action=setupAction;setupAction=null;if(action==='add')get('liveAddContact').click();else{get('liveOpenImport').click();}}}
 directory.addEventListener('click',event=>{const action=event.target.closest('[data-live-setup]');if(action){setupAction=action.dataset.liveSetup;location.hash=viewRoutes.people;}});
 function view(name){for(const panel of directory.querySelectorAll('[data-live-panel]'))panel.hidden=panel.dataset.livePanel!==name;for(const link of get('liveAccountMenu').querySelectorAll('.live-nav a')){if(link.dataset.liveView===name)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}}
 directory.addEventListener('click',event=>{const button=event.target.closest('[data-live-view]');if(button&&!button.matches('a')){const route=viewRoutes[button.dataset.liveView];if(route)location.hash=route;}});
 get('liveAddContact').onclick=()=>{clear();contactOpener=get('liveAddContact');form.hidden=false;get('liveAddContact').setAttribute('aria-expanded','true');form.elements.first.focus();};
 get('liveOpenImport').onclick=()=>{const details=get('liveImportDetails');if(details.open){if(importCommit&&!confirm('Close this import review? A submitted import may already be committed. Check the directory before starting another import.'))return;details.open=false;get('liveOpenImport').focus();return;}details.open=true;get('liveOpenImport').setAttribute('aria-expanded','true');get('liveImportForm').elements.file.focus();};
 get('liveImportDetails').addEventListener('toggle',()=>{const open=get('liveImportDetails').open;get('liveOpenImport').setAttribute('aria-expanded',String(open));if(!open){const unresolved=Boolean(importCommit);resetImport();if(unresolved)status('Import review closed. Check the directory before importing again; closing does not cancel a submitted import.');}});
 get('liveImportDetails').querySelector('summary').addEventListener('click',event=>{if(importCommit&&get('liveImportDetails').open&&!confirm('Close this import review? A submitted import may already be committed. Check the directory before starting another import.'))event.preventDefault();else if(get('liveImportDetails').open)get('liveOpenImport').focus();});
 function header(signedIn){const menu=get('liveAccountMenu'),bar=document.querySelector('body>header .bar');document.body.toggleAttribute('data-employer-session',signedIn);if(signedIn&&bar){if(menu.parentElement!==bar)bar.append(menu);}else{menu.open=false;directory.querySelector('.live-workspace-head').append(menu);}for(const link of document.querySelectorAll('[data-portal="employer"]')){link.hash=signedIn?'employer-live':employerPracticePreview&&demoPortalSessions.has('employer')?'team':'employer-login';link.textContent=signedIn?'Employer Dashboard':'Employer Sign In';}}
 function clear(){editing=null;contactOpener=null;form.reset();for(const input of form.querySelectorAll('input'))input.setCustomValidity('');get('liveContactHeading').textContent='Add employee';get('liveContactSave').textContent='Add employee';form.hidden=true;get('liveAddContact').setAttribute('aria-expanded','false');}
 function overview(total){get('liveDirectoryEmpty').hidden=total!==0;search.hidden=total===null||total===0;get('liveDirectoryResults').hidden=total===null||total===0;get('liveOverviewTotal').textContent=total===null?'—':overviewNumber.format(total);get('liveOverviewSetup').hidden=total!==0;get('liveOverviewReady').hidden=total===null||total===0;get('liveOverviewContactHint').hidden=total!==null&&total!==0;}
 function overviewElement(tag,className='',value=''){const node=document.createElement(tag);if(className)node.className=className;node.textContent=value;return node;}
 function clearOverview(message=''){get('liveOverviewAttention').classList.remove('live-needs-action');
  for(const id of ['liveOverviewRequests','liveOverviewGranted','liveOverviewUnissued','liveOverviewFollowupUnissued','liveOverviewRevoked','liveOverviewCompleted','liveOverviewStarted','liveOverviewUnknown','liveOverviewRenewalPast','liveOverviewRenewalToday','liveOverviewRenewalFuture','liveOverviewRenewalReview','liveExternalTotal','liveExternalPast','liveExternalToday','liveExternalReview'])get(id).textContent='—';
  get('liveOverviewRenewalAsOf').textContent='';
  for(const id of ['liveOverviewCourses','liveOverviewRecent','liveOverviewRenewalRows'])get(id).replaceChildren(overviewElement('p','live-muted',message||'Enrollment data not loaded.'));
 }
 function calendarDate(value){
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!value.startsWith('0000')&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 }
 function validRenewal(value,mode){
  if(!value||!calendarDate(value.asOf)||!Object.hasOwn(renewalNames,value.state))return false;
  if(mode!=='ground')return value.state==='review'&&value.dueOn===null&&value.daysRemaining===null;
  if(!calendarDate(value.dueOn)||!Number.isSafeInteger(value.daysRemaining))return false;
  const days=(Date.parse(value.dueOn)-Date.parse(value.asOf))/86400000;
  return days===value.daysRemaining&&value.state===(days<0?'past':days===0?'today':'future');
 }
 function renewalTime(value){
  const time=document.createElement('time');time.dateTime=value;
  time.textContent=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));return time;
 }
 function renewalDescription(value){
  const block=overviewElement('div','live-renewal-summary'),badge=overviewElement('span','live-renewal-status live-renewal-'+value.state,renewalNames[value.state]);block.append(badge);
  if(value.dueOn){
   const line=overviewElement('span','live-renewal-date');line.append(renewalTime(value.dueOn),overviewElement('span','',value.daysRemaining===0?'Today':value.daysRemaining<0?overviewNumber.format(-value.daysRemaining)+(value.daysRemaining===-1?' day past date':' days past date'):overviewNumber.format(value.daysRemaining)+(value.daysRemaining===1?' day remaining':' days remaining')));block.append(line);
  }
  return block;
 }
 function renderRenewals(data){
  for(const [id,state] of [['liveOverviewRenewalPast','past'],['liveOverviewRenewalToday','today'],['liveOverviewRenewalFuture','future'],['liveOverviewRenewalReview','review']])get(id).textContent=overviewNumber.format(data[state]);
  const asOf=get('liveOverviewRenewalAsOf');asOf.replaceChildren(document.createTextNode('As of '),renewalTime(data.asOf),document.createTextNode(' UTC'));
  const list=overviewElement('ul','live-renewal-list');
  for(const entry of data.next){
   const row=overviewElement('li','live-renewal-row'),identity=overviewElement('div','live-renewal-person');
   identity.append(overviewElement('strong','',entry.employee),overviewElement('span','live-muted',courseNames[entry.course]));
   row.append(identity,renewalDescription(entry));list.append(row);
  }
  get('liveOverviewRenewalRows').replaceChildren(data.next.length?list:overviewElement('p','live-muted',data.review?'No calculated planning dates. Review the completed air and sea records in the training matrix.':'No verified completions with planning dates yet.'));
 }
 function renderOverview(data){
  const validCount=n=>Number.isSafeInteger(n)&&n>=0;
  const keys=['requests','granted','unissued','revoked'];
  const validCounts=row=>row&&keys.every(k=>validCount(row[k]))&&row.requests===row.granted+row.unissued+row.revoked;
  if(!validCount(data.contacts)||!validCounts(data.totals)||!Array.isArray(data.courses)||data.courses.length<3||data.courses.length>4||
    !data.courses.every(c=>Object.hasOwn(courseNames,c.course)&&validCounts(c))||!Array.isArray(data.recent)||data.recent.length>5||
    !data.recent.every(r=>typeof r.employee==='string'&&Object.hasOwn(courseNames,r.course)&&Object.hasOwn(accessNames,r.access)&&Number.isFinite(Date.parse(r.requestedAt))))throw Error('Invalid overview data');
  if(!data.training||!['started','completed','unknown'].every(key=>validCount(data.training[key]))||
   data.training.started+data.training.completed+data.training.unknown!==data.courses.filter(c=>c.course!=='other').reduce((sum,c)=>sum+c.requests,0))throw Error('Invalid training counts');
  const renewals=data.renewals,states=['past','today','future','review'];
  if(!renewals||!calendarDate(renewals.asOf)||!states.every(key=>validCount(renewals[key]))||
   states.reduce((sum,state)=>sum+renewals[state],0)!==data.training.completed||!Array.isArray(renewals.next)||
   renewals.next.length!==Math.min(5,renewals.past+renewals.today+renewals.future)||
   !renewals.next.every((entry,i)=>typeof entry.employee==='string'&&entry.course==='ground'&&validRenewal({...entry,asOf:renewals.asOf},entry.course)&&(!i||entry.dueOn>=renewals.next[i-1].dueOn)))throw Error('Invalid renewal data');
  const external=data.external;
  if(!external||!['total',...states].every(key=>validCount(external[key]))||states.reduce((sum,key)=>sum+external[key],0)!==external.total)throw Error('Invalid external record counts');
  for(const [id,key] of [['liveExternalTotal','total'],['liveExternalPast','past'],['liveExternalToday','today'],['liveExternalReview','review']])get(id).textContent=overviewNumber.format(external[key]);
  overview(data.contacts);get('liveOverviewAttention').classList.toggle('live-needs-action',data.totals.unissued>0);
  renderRenewals(renewals);
  for(const [id,value] of Object.entries({liveOverviewRequests:data.totals.requests,liveOverviewGranted:data.totals.granted,liveOverviewUnissued:data.totals.unissued,liveOverviewFollowupUnissued:data.totals.unissued,liveOverviewRevoked:data.totals.revoked,liveOverviewCompleted:data.training.completed,liveOverviewStarted:data.training.started,liveOverviewUnknown:data.training.unknown}))get(id).textContent=overviewNumber.format(value);
  const courses=document.createElement('ul');courses.className='live-course-list';
  for(const course of data.courses){
   const row=overviewElement('li','live-course-row'),head=overviewElement('div','live-course-head'),name=courseNames[course.course];
   head.append(overviewElement('strong','',name),overviewElement('span','live-muted',overviewNumber.format(course.requests)+(course.requests===1?' request':' requests')));
   row.append(head);
   if(course.requests){
    const track=overviewElement('div','live-course-track'),progress=document.createElement('progress');
    progress.max=course.requests;progress.value=course.granted;progress.setAttribute('aria-label',name+' active access grants');
    track.append(progress,overviewElement('span','',overviewNumber.format(course.granted)+' of '+overviewNumber.format(course.requests)+' active'));
    row.append(track,overviewElement('small','live-muted',overviewNumber.format(course.unissued)+' not issued · '+overviewNumber.format(course.revoked)+' revoked'));
   }
   courses.append(row);
  }
  get('liveOverviewCourses').replaceChildren(courses);
  const list=overviewElement('ul','live-recent-list');
  for(const item of data.recent){
   const row=overviewElement('li','live-recent-row'),learner=overviewElement('div','live-recent-person'),date=document.createElement('time');
   learner.append(overviewElement('strong','',item.employee),overviewElement('span','live-muted',courseNames[item.course]));
   date.dateTime=item.requestedAt;date.textContent=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(item.requestedAt))+' UTC';
   row.append(learner,date,overviewElement('span','live-access-status live-access-'+item.access,accessNames[item.access]));list.append(row);
  }
  get('liveOverviewRecent').replaceChildren(data.recent.length?list:overviewElement('p','live-muted','No enrollment requests yet. Use Assign training to prepare a request.'));
 }
 async function loadOverview(){
  if(!active||directory.hidden)return;
  const version=++overviewVersion,refresh=get('liveOverviewRefresh'),message=get('liveOverviewStatus');
  refresh.disabled=true;message.textContent='Loading overview…';clearOverview('Loading enrollment data…');
  try{
   const result=await request('overview');
   if(version!==overviewVersion||!active)return;
   renderOverview(result);message.textContent='';
  }catch(error){
   if(version!==overviewVersion||!active)return;
   if(error.status===401){failure(error);return;}
   clearOverview('Enrollment data unavailable.');message.textContent='Could not load the overview. Refresh to retry.';
  }finally{if(version===overviewVersion&&active)refresh.disabled=false;}
 }
 get('liveOverviewRefresh').onclick=()=>loadOverview();
 const trainingForm=get('liveTrainingFilters'),trainingKeys=['search','department','location','course','access','learning','renewal','through'],trainingModes=['ground','air','sea'],trainingLimit=25;
 let trainingVersion=0,trainingOffset=0,trainingTotal=0,trainingChoicesReady=false,trainingApplied=Object.fromEntries(trainingKeys.map(key=>[key,'']));
 const readTrainingFilters=()=>Object.fromEntries(trainingKeys.map(key=>[key,trainingForm.elements[key].value.trim()]));
 directory.addEventListener('click',event=>{const link=event.target.closest('[data-live-training-filter]');if(!link)return;trainingForm.reset();trainingApplied=readTrainingFilters();trainingApplied.access=link.dataset.liveTrainingFilter==='unissued'?'unissued':'';trainingForm.elements.access.value=trainingApplied.access;trainingOffset=0;});
 get('liveOverviewRenewalLink').addEventListener('click',()=>{
  trainingForm.reset();trainingApplied=readTrainingFilters();trainingApplied.learning='completed';trainingOffset=0;
 });
 function clearTrainingResults(){get('liveTrainingRows').replaceChildren();get('liveTrainingPagination').hidden=true;get('liveTrainingPrevious').disabled=get('liveTrainingNext').disabled=true;get('liveTrainingCount').textContent='';trainingTotal=0;}
 function resetTraining(){
  trainingVersion++;trainingOffset=0;trainingChoicesReady=false;clearTrainingResults();get('liveTrainingStatus').textContent='';trainingForm.reset();
  for(const [key,label] of [['department','All departments'],['location','All locations']])trainingForm.elements[key].replaceChildren(new Option(label,''));
  trainingApplied=readTrainingFilters();
 }
 function matrixBadge(entry){return overviewElement('span','live-access-status live-access-'+(entry?.access||'none'),entry?accessNames[entry.access]:'No request');}
 function progressBadge(entry){
  const progress=entry?.progress,state=progress?.completedAt?'completed':progress?'started':'unknown';
  return overviewElement('span','live-progress-status live-progress-'+state,state==='completed'?'Course completed':state==='started'?'Started · no completion recorded':'No verified progress');
 }
 function validProgress(value){
  if(value===null)return true;
  if(!value||typeof value.revision!=='string'||!value.revision.trim()||value.revision.length>120||typeof value.startedAt!=='string'||!Number.isFinite(Date.parse(value.startedAt)))return false;
  if(value.completedAt===null)return value.correct===null&&value.total===null;
  return typeof value.completedAt==='string'&&Number.isFinite(Date.parse(value.completedAt))&&Date.parse(value.completedAt)>=Date.parse(value.startedAt)&&
   Number.isSafeInteger(value.correct)&&Number.isSafeInteger(value.total)&&value.total>=1&&value.total<=10000&&value.correct<=value.total&&value.correct*5>=value.total*4;
 }
 function validTrainingRow(row){
  const nullable=value=>value===null||typeof value==='string';
  return row&&typeof row.first==='string'&&typeof row.last==='string'&&[row.email,row.department,row.location].every(nullable)&&typeof row.inDirectory==='boolean'&&
   row.courses&&typeof row.courses==='object'&&!Array.isArray(row.courses)&&Object.entries(row.courses).every(([key,value])=>trainingModes.includes(key)&&value&&Object.hasOwn(accessNames,value.access)&&Number.isFinite(Date.parse(value.requestedAt))&&validProgress(value.progress)&&(value.progress?.completedAt?validRenewal(value.renewal,key):value.renewal===null))&&
   Number.isSafeInteger(row.otherRequests)&&row.otherRequests>=0;
 }
 function renderTraining(result){
  if(!result||!Number.isSafeInteger(result.total)||result.total<0||!Array.isArray(result.employees)||result.employees.length>trainingLimit||!result.employees.every(validTrainingRow))throw Error('Invalid training matrix');
  const table=document.createElement('table');table.className='live-matrix-table';table.setAttribute('role','table');
  const caption=table.createCaption();caption.textContent='Employee enrollment access and verified training progress by course';caption.className='live-matrix-caption';
  const thead=table.createTHead(),head=thead.insertRow(),headers=['Employee','Department / location',...trainingModes.map(key=>courseNames[key]),'Activity'];
  thead.setAttribute('role','rowgroup');head.setAttribute('role','row');
  for(const title of headers){const th=document.createElement('th');th.scope='col';th.setAttribute('role','columnheader');th.textContent=title;head.append(th);}
  const body=table.createTBody();body.setAttribute('role','rowgroup');
  result.employees.forEach((employee,index)=>{
   const row=body.insertRow(),name=employee.first+' '+employee.last,identity=document.createElement('th');
   row.className='live-matrix-row';row.setAttribute('role','row');identity.scope='row';identity.setAttribute('role','rowheader');identity.className='live-matrix-identity';
   identity.append(overviewElement('strong','',name),overviewElement('span','live-muted',employee.email||'No saved email'));
   if(!employee.inDirectory)identity.append(overviewElement('span','live-matrix-source','Request-only identity'));
   row.append(identity);
   const dept=row.insertCell();dept.setAttribute('role','cell');dept.dataset.label=headers[1];dept.append(overviewElement('span','',employee.department||'—'),overviewElement('small','live-muted',employee.location||''));
   for(const key of trainingModes){const cell=row.insertCell();cell.setAttribute('role','cell');cell.dataset.label=courseNames[key];const entry=employee.courses[key];cell.append(matrixBadge(entry));if(entry)cell.append(progressBadge(entry));if(entry?.renewal)cell.append(renewalDescription(entry.renewal));}
   const actions=row.insertCell();actions.setAttribute('role','cell');actions.dataset.label='Activity';
   if(employee.inDirectory&&externalUuid(employee.contactId)){
    const externalButton=overviewElement('button','','External records');externalButton.type='button';externalButton.setAttribute('aria-label','External records for '+name+(employee.email?' ('+employee.email+')':''));externalButton.onclick=()=>openExternalHistory(employee.contactId,name);actions.append(externalButton);
   }
   if(!Object.keys(employee.courses).length&&!employee.otherRequests){if(!actions.children.length)actions.textContent='—';return;}
   const button=overviewElement('button','','View activity'),detail=body.insertRow();detail.className='live-matrix-detail';detail.setAttribute('role','row');detail.hidden=true;detail.id='live-training-detail-'+index;
   button.type='button';button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls',detail.id);button.setAttribute('aria-label','View activity for '+name+(employee.email?' ('+employee.email+')':''));
   button.onclick=()=>{detail.hidden=!detail.hidden;button.setAttribute('aria-expanded',String(!detail.hidden));button.textContent=detail.hidden?'View activity':'Hide activity';button.setAttribute('aria-label',(detail.hidden?'View':'Hide')+' activity for '+name+(employee.email?' ('+employee.email+')':''));};
   actions.append(button);
   const content=detail.insertCell();content.setAttribute('role','cell');content.colSpan=headers.length;content.append(overviewElement('h3','','Training activity — '+name));
   const history=overviewElement('ul','live-matrix-history');
   for(const key of trainingModes){
    const entry=employee.courses[key];if(!entry)continue;
    const item=overviewElement('li',''),when=document.createElement('time');when.dateTime=entry.requestedAt;when.textContent=new Intl.DateTimeFormat('en-US',{dateStyle:'medium'}).format(new Date(entry.requestedAt));
    const requested=overviewElement('span','live-muted','Requested ');requested.append(when);
    item.append(overviewElement('strong','',courseNames[key]),requested,matrixBadge(entry),progressBadge(entry));
    if(entry.progress){
     const progress=entry.progress,record=overviewElement('div','live-progress-detail');
     for(const [label,value] of [['Started (UTC)',progress.startedAt],['Completed (UTC)',progress.completedAt]]){
      if(!value)continue;
      const line=overviewElement('span','',label+' '),when=document.createElement('time');
      when.dateTime=value;when.textContent=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value));line.append(when);record.append(line);
     }
     record.append(overviewElement('span','','Curriculum revision: '+progress.revision));
     if(progress.completedAt)record.append(overviewElement('span','','Final assessment: '+progress.correct+' / '+progress.total+' ('+Math.round(progress.correct/progress.total*100)+'%)'));
     item.append(record);
     if(entry.renewal){
      const details=overviewElement('div','live-renewal-detail');
      details.append(renewalDescription(entry.renewal),overviewElement('p','live-muted',key==='ground'?'Three-year planning date based on this platform completion. Confirm applicable employer obligations.':key==='air'?'Verify competency, prior validity month and current applicable air requirements.':'Confirm refresher training needs and applicable employer and competent-authority requirements.'));
      const courseLink=overviewElement('a','live-matrix-link','View '+courseNames[key]+' course');courseLink.href=coursePaths[key];details.append(courseLink);item.append(details);
     }
    }
    history.append(item);
   }
   if(history.childElementCount)content.append(history);
   if(employee.otherRequests)content.append(overviewElement('p','live-muted',overviewNumber.format(employee.otherRequests)+' additional course request(s) outside the three displayed modes.'));
   content.append(overviewElement('p','live-muted','Platform course evidence and planning dates do not establish employer certification or compliance. External records and repeated renewal enrollment are not yet connected.'));
  });
  get('liveTrainingRows').replaceChildren(result.employees.length?table:overviewElement('p','live-muted','No matching employee contacts or enrollment requests. Try changing the filters.'));
  trainingTotal=result.total;
  const count=result.employees.length?overviewNumber.format(trainingOffset+1)+'–'+overviewNumber.format(trainingOffset+result.employees.length)+' of '+overviewNumber.format(result.total)+' entries':overviewNumber.format(result.total)+' entries';
  get('liveTrainingStatus').textContent=count;get('liveTrainingCount').textContent=count;
  get('liveTrainingPagination').hidden=trainingTotal<=trainingLimit;get('liveTrainingPrevious').disabled=trainingOffset===0;get('liveTrainingNext').disabled=trainingOffset+trainingLimit>=trainingTotal;
 }
 async function loadTraining(refreshChoices=false){
  if(!active||directory.hidden||get('live-panel-training').hidden)return;
  const version=++trainingVersion,stillCurrent=()=>active&&version===trainingVersion&&!get('live-panel-training').hidden;
  clearTrainingResults();get('liveTrainingStatus').textContent='Loading training matrix…';
  try{
   if(refreshChoices||!trainingChoicesReady){
    const choices=await directoryChoices();if(!stillCurrent())return;
    for(const [key,label,values] of [['department','All departments',choices.departments],['location','All locations',choices.locations]]){
     trainingForm.elements[key].replaceChildren(new Option(label,''),...values.map(value=>new Option(value,value)));
     if(trainingApplied[key]&&!values.includes(trainingApplied[key])){trainingApplied[key]='';trainingOffset=0;}
    }
    for(const key of trainingKeys)trainingForm.elements[key].value=trainingApplied[key];
    trainingChoicesReady=true;
   }
   const params=new URLSearchParams({...trainingApplied,limit:String(trainingLimit),offset:String(trainingOffset)});
   const result=await request('training-matrix?'+params);if(!stillCurrent())return;
   if(Number.isSafeInteger(result.total)&&result.total>=0&&trainingOffset>0&&trainingOffset>=result.total){trainingOffset=Math.max(0,Math.floor((result.total-1)/trainingLimit)*trainingLimit);return loadTraining();}
   renderTraining(result);
  }catch(error){
   if(!stillCurrent())return;
   if(error.status===401){failure(error);return;}
   clearTrainingResults();get('liveTrainingStatus').textContent='Could not load the training matrix. Apply filters to retry.';
  }
 }
 trainingForm.onsubmit=e=>{e.preventDefault();trainingOffset=0;trainingApplied=readTrainingFilters();loadTraining();};
 get('liveTrainingClear').onclick=()=>{trainingForm.reset();trainingApplied=readTrainingFilters();trainingOffset=0;loadTraining();};
 get('liveTrainingPrevious').onclick=()=>{if(trainingOffset>0){trainingOffset=Math.max(0,trainingOffset-trainingLimit);loadTraining();get('liveTrainingStatus').focus();}};
 get('liveTrainingNext').onclick=()=>{if(trainingOffset+trainingLimit<trainingTotal){trainingOffset+=trainingLimit;loadTraining();get('liveTrainingStatus').focus();}};
 // Phase 5E: separate employer-reviewed evidence; never reuse platform status.
 const externalForm=get('liveExternalForm'),externalFilters=get('liveExternalFilters'),externalSearch=get('liveExternalContactSearch');
 const externalKeys=['search','course','state','through'],externalFields=['course','completedOn','reviewOn','reviewBasis','title','scope','provider','providerAddress','materials','evidence'];
 const externalUuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
 const externalStates={past:'Review date passed',today:'Review date today',future:'Future review date',review:'Review date not recorded',withdrawn:'Withdrawn · entered in error'};
 const readExternalFilters=()=>Object.fromEntries(externalKeys.map(key=>[key,externalFilters.elements[key].value.trim()]));
 let externalVersion=0,externalPickerVersion=0,externalOffset=0,externalContact=null,externalTarget=null,externalApplied=readExternalFilters(),externalChoices=new Map(),externalPending=null,externalSaving=false;
 const externalVisible=()=>active&&!get('live-panel-external').hidden&&!directory.hidden;
 function openExternalHistory(id,name){
  externalTarget={id,name};location.hash=viewRoutes.external;
 }
 function clearExternalResults(){
  get('liveExternalRows').replaceChildren();get('liveExternalPagination').hidden=true;get('liveExternalPrevious').disabled=get('liveExternalNext').disabled=true;
 }
 function externalCompletionFields(){
  const air=externalForm.elements.course.value==='air',month=air&&externalForm.elements.monthOnly.checked;
  get('liveExternalMonthChoice').hidden=!air;if(!air)externalForm.elements.monthOnly.checked=false;
  get('liveExternalDay').hidden=month;get('liveExternalMonth').hidden=!month;
  externalForm.elements.completedOn.disabled=month;externalForm.elements.completedOn.required=!month;
  externalForm.elements.completedMonth.disabled=!month;externalForm.elements.completedMonth.required=month;
 }
 externalForm.elements.course.onchange=externalCompletionFields;externalForm.elements.monthOnly.onchange=externalCompletionFields;
 function clearExternalEntry(){
  externalPickerVersion++;externalPending=null;externalSaving=false;externalChoices.clear();externalSearch.reset();externalForm.reset();
  for(const el of [...externalForm.elements,...externalSearch.elements])el.disabled=false;get('liveExternalAdd').disabled=false;get('liveExternalSave').textContent='Save external record';externalCompletionFields();
  externalForm.elements.contact.replaceChildren(new Option('Choose a contact',''));
  get('liveExternalContactStatus').textContent='';get('liveExternalEntryStatus').textContent='';get('liveExternalEntry').hidden=true;get('liveExternalAdd').setAttribute('aria-expanded','false');
 }
 function resetExternal(){
  externalVersion++;externalOffset=0;externalContact=null;externalFilters.reset();externalApplied=readExternalFilters();clearExternalResults();clearExternalEntry();
  get('liveExternalEmployeeFilter').hidden=true;get('liveExternalEmployeeFilter').textContent='';get('liveExternalStatus').textContent='';
 }
 function validExternal(record){
  if(!record||!externalUuid(record.id)||!externalUuid(record.contactId)||!trainingModes.includes(record.course)||!Object.hasOwn(externalStates,record.state)||
   !['first','last','title','scope','provider','providerAddress','materials','evidence'].every(key=>typeof record[key]==='string'&&record[key].trim())||
   !(record.email===null||typeof record.email==='string')||typeof record.inDirectory!=='boolean'||!(calendarDate(record.completedOn)||(record.course==='air'&&typeof record.completedOn==='string'&&/^\d{4}-\d{2}$/.test(record.completedOn)&&calendarDate(record.completedOn+'-01')))||!calendarDate(record.asOf)||
   record.completedOn>record.asOf||!Number.isFinite(Date.parse(record.recordedAt)))return false;
  if(record.reviewOn===null?record.reviewBasis!==null:(!calendarDate(record.reviewOn)||record.reviewOn<record.completedOn||typeof record.reviewBasis!=='string'||!record.reviewBasis.trim()))return false;
  if(record.state==='withdrawn')return Number.isFinite(Date.parse(record.withdrawnAt));
  return record.withdrawnAt===null&&record.state===(record.reviewOn===null?'review':record.reviewOn<record.asOf?'past':record.reviewOn===record.asOf?'today':'future');
 }
 function renderExternal(result){
  if(!result||!Number.isSafeInteger(result.total)||result.total<0||!Array.isArray(result.records)||result.records.length>25||!result.records.every(validExternal))throw Error('Invalid external record data');
  const list=overviewElement('ul','live-external-list');
  for(const record of result.records){
   const item=overviewElement('li','live-external-record'),head=overviewElement('div','live-external-record-head'),identity=overviewElement('div'),name=record.first+' '+record.last;
   identity.append(overviewElement('h3','',record.title),overviewElement('p','',name),overviewElement('p','live-muted',record.email||'No recorded email'),overviewElement('p','live-muted',courseNames[record.course]+' · '+record.provider));
   if(!record.inDirectory)identity.append(overviewElement('p','live-matrix-source','Contact removed · record retained'));
   const dates=overviewElement('div'),completion=overviewElement('p');if(record.completedOn.length===7){const month=document.createElement('time');month.dateTime=record.completedOn;month.textContent=new Intl.DateTimeFormat('en-US',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(record.completedOn+'-01T00:00:00Z'));completion.append('Completion month: ',month);}else completion.append('Completed: ',renewalTime(record.completedOn));dates.append(overviewElement('p','live-matrix-source','External · employer reviewed'),completion);
   dates.append(overviewElement('span','live-renewal-status live-renewal-'+(record.state==='withdrawn'?'review':record.state),externalStates[record.state]));
   if(record.reviewOn){const line=overviewElement('p','live-muted');line.append('Employer review: ',renewalTime(record.reviewOn));if(record.state!=='withdrawn'){const days=(Date.parse(record.reviewOn)-Date.parse(record.asOf))/86400000;line.append(' · '+(days===0?'Today':days<0?overviewNumber.format(-days)+' days past date':overviewNumber.format(days)+' days remaining'));}dates.append(line);}
   head.append(identity,dates);item.append(head);
   const details=document.createElement('details');details.append(overviewElement('summary','','View record details'));const fields=overviewElement('dl','live-external-details');
   for(const [label,value] of [['Training and assessment scope',record.scope],['Provider address',record.providerAddress],['Materials reference',record.materials],['Evidence reference',record.evidence],['Review date basis',record.reviewBasis||'Not recorded'],['Recorded (UTC)',new Date(record.recordedAt).toISOString().slice(0,10)],...(record.withdrawnAt?[['Withdrawn (UTC)',new Date(record.withdrawnAt).toISOString().slice(0,10)]]:[])]){
    const field=overviewElement('div');field.append(overviewElement('dt','',label),overviewElement('dd','',value));fields.append(field);
   }
   details.append(fields);
   if(record.state!=='withdrawn'){
    const withdraw=overviewElement('button','','Mark entered in error');withdraw.type='button';withdraw.setAttribute('aria-label','Mark entered in error: '+record.title+' for '+name);
    withdraw.onclick=async()=>{if(externalSaving||!confirm('Withdraw this external record from active review planning? The original record will be retained.'))return;
     const version=externalVersion;withdraw.disabled=true;
     try{await request('external-records/withdraw',{id:record.id,confirm:true});if(version===externalVersion&&externalVisible()){await loadExternal();get('liveExternalStatus').textContent='Record withdrawn. '+get('liveExternalStatus').textContent;get('live-heading-external').focus();}}
     catch(error){if(version===externalVersion&&externalVisible()){if(error.status===401)failure(error);else{get('liveExternalStatus').textContent='Withdrawal not confirmed. Refresh the records before retrying.';withdraw.disabled=false;}}}
    };details.append(withdraw);
   }
   item.append(details);list.append(item);
  }
  get('liveExternalRows').replaceChildren(result.records.length?list:overviewElement('p','live-muted','No matching external training records. Change the filters or record training from another provider.'));
  get('liveExternalStatus').textContent=result.total?overviewNumber.format(externalOffset+1)+'–'+overviewNumber.format(externalOffset+result.records.length)+' of '+overviewNumber.format(result.total)+' records':'No matching records.';
  get('liveExternalPagination').hidden=result.total<=25;get('liveExternalPrevious').disabled=externalOffset===0;get('liveExternalNext').disabled=externalOffset+25>=result.total;
 }
 async function loadExternal(){
  if(!externalVisible())return;
  const version=++externalVersion;clearExternalResults();get('liveExternalStatus').textContent='Loading external records…';
  const scope=get('liveExternalEmployeeFilter');scope.hidden=!externalContact;scope.textContent=externalContact?'Employee history: '+externalContact.name+'. Clear filters to view all employees.':'';
  try{
   const params=new URLSearchParams({...externalApplied,contact:externalContact?.id||'',limit:'25',offset:String(externalOffset)});
   const result=await request('external-records?'+params);
   if(version!==externalVersion||!externalVisible())return;
   if(externalOffset>0&&externalOffset>=result.total){externalOffset=Math.max(0,Math.floor((result.total-1)/25)*25);return loadExternal();}
   renderExternal(result);
  }catch(error){if(version===externalVersion&&externalVisible()){if(error.status===401)failure(error);else get('liveExternalStatus').textContent='Could not load external records. Apply filters to retry.';}}
 }
 async function findExternalContacts(){
  if(!externalVisible()||get('liveExternalEntry').hidden||externalSaving)return;
  const version=++externalPickerVersion,select=externalForm.elements.contact,status=get('liveExternalContactStatus');externalChoices.clear();select.replaceChildren(new Option('Choose a contact',''));status.textContent='Searching contacts…';
  try{
   const result=await request('contacts?'+new URLSearchParams({search:externalSearch.elements.search.value.trim(),limit:'25'}));
   if(version!==externalPickerVersion||!externalVisible()||get('liveExternalEntry').hidden)return;
   if(!Array.isArray(result.contacts)||result.contacts.length>25||!Number.isSafeInteger(result.total))throw Error('Invalid contacts');
   for(const c of result.contacts){
    if(!externalUuid(c.id)||typeof c.version!=='string'||typeof c.first_name!=='string'||typeof c.last_name!=='string')throw Error('Invalid contact');
    externalChoices.set(c.id,c);
    select.add(new Option(c.first_name+' '+c.last_name+' · '+(c.email||'No email')+(c.department?' · '+c.department:'')+(c.location?' · '+c.location:''),c.id));
   }
   status.textContent=result.total>25?'Showing first 25 matches. Refine your search to find the exact employee.':result.total?result.total+' matching contacts. Choose the exact employee.':'No contacts match. Add an employee in the directory before recording training.';
   if(externalContact&&externalChoices.has(externalContact.id))select.value=externalContact.id;
  }catch(error){if(version===externalPickerVersion&&externalVisible()){externalChoices.clear();select.replaceChildren(new Option('Choose a contact',''));if(error.status===401)failure(error);else status.textContent='Could not load contacts. Search again to retry.';}}
 }
 get('liveExternalAdd').onclick=()=>{if(!externalVisible()||!get('liveExternalEntry').hidden)return;clearExternalEntry();get('liveExternalEntry').hidden=false;get('liveExternalAdd').setAttribute('aria-expanded','true');externalSearch.elements.search.value=externalContact?.name||'';externalSearch.elements.search.focus();findExternalContacts();};
 externalSearch.onsubmit=event=>{event.preventDefault();findExternalContacts();};
 get('liveExternalCancel').onclick=()=>{if(externalSaving)return;if(externalPending&&!confirm('A save was not confirmed. Cancel this form and review the records before adding another copy?'))return;clearExternalEntry();loadExternal();get('liveExternalAdd').focus();};
 externalForm.onsubmit=async event=>{
  event.preventDefault();if(!externalVisible()||externalSaving)return;
  const contact=externalChoices.get(externalForm.elements.contact.value),notice=get('liveExternalEntryStatus'),save=get('liveExternalSave');
  if(!contact&&!externalPending){notice.textContent='Choose a matching employee contact.';return;}
  if(!externalPending){
   const values=Object.fromEntries(externalFields.map(key=>[key,externalForm.elements[key].value.trim()]));if(values.course==='air'&&externalForm.elements.monthOnly.checked)values.completedOn=externalForm.elements.completedMonth.value;
   if(!['title','scope','provider','providerAddress','materials','evidence'].every(key=>values[key])){notice.textContent='Complete all required evidence fields.';return;}
   if(Boolean(values.reviewOn)!==Boolean(values.reviewBasis)||(values.reviewOn&&values.reviewOn<values.completedOn)){notice.textContent='Enter both review date and basis, or leave both blank. Review date cannot precede completion.';return;}
   if(!externalForm.elements.reviewed.checked)return;
   externalPending={id:crypto.randomUUID(),contactId:contact.id,contactVersion:contact.version,reviewed:true,...values};
  }
  const version=externalPickerVersion;externalSaving=true;for(const el of externalForm.elements)el.disabled=true;for(const el of externalSearch.elements)el.disabled=true;get('liveExternalAdd').disabled=true;notice.textContent='Saving external record…';
  try{
   const result=await request('external-records',externalPending);
   if(version!==externalPickerVersion||!externalVisible())return;
   if(result.id!==externalPending.id)throw Error('Invalid save result');
   clearExternalEntry();externalFilters.reset();externalApplied=readExternalFilters();externalContact=null;externalOffset=0;await loadExternal();if(externalVisible()){get('liveExternalStatus').textContent='External record saved. '+get('liveExternalStatus').textContent;get('liveExternalAdd').focus();}
  }catch(error){
   if(version!==externalPickerVersion||!externalVisible())return;
   if(error.status===401){failure(error);return;}
   if(error.status===400||error.status===409){externalPending=null;for(const el of externalForm.elements)el.disabled=false;for(const el of externalSearch.elements)el.disabled=false;externalCompletionFields();save.textContent='Save external record';notice.textContent=error.code==='EXTERNAL_RECORD_CONFLICT'?'This evidence already exists or its request conflicts. Review existing records before adding a new entry.':error.status===409?'Contact changed. Search for the current contact and try again.':'Record rejected. Check the dates and required evidence.';}
   else{notice.textContent='Save not confirmed. Retry the same submission or cancel and review the records.';save.textContent='Retry save';save.disabled=false;get('liveExternalCancel').disabled=false;}
  }finally{if(version===externalPickerVersion&&externalVisible()){externalSaving=false;get('liveExternalAdd').disabled=false;}}
 };
 externalFilters.onsubmit=event=>{event.preventDefault();externalApplied=readExternalFilters();externalOffset=0;loadExternal();};
 get('liveExternalClear').onclick=()=>{externalFilters.reset();externalContact=null;externalApplied=readExternalFilters();externalOffset=0;loadExternal();};
 get('liveExternalPrevious').onclick=()=>{externalOffset=Math.max(0,externalOffset-25);loadExternal();get('liveExternalStatus').focus();};
 get('liveExternalNext').onclick=()=>{externalOffset+=25;loadExternal();get('liveExternalStatus').focus();};
 const noticeFilters=get('liveNoticeFilters'),noticeForm=get('liveNoticePreferences'),noticeNames={waiting:'Waiting to send',sent:'Accepted by email service',stopped:'Stopped'};
 const noticeReasons={delivery_failed:'Sending could not be confirmed after several attempts.',withdrawn:'The external record was withdrawn.',access_revoked:'Course access was revoked.',contact_changed:'The contact was deleted or their name or email changed.',superseded:'Stopped under an earlier notice policy.',not_authorized:'Renewal email authorization was unavailable or withdrawn.',date_changed:'The planning date changed.',retry_window:'The safe retry window ended; acceptance could not be confirmed.'};
 let noticeVersion=0,noticeOffset=0,noticeStatus='',noticePreference=null,noticeSaving=false;
 const noticesVisible=()=>active&&!get('live-panel-notices').hidden&&!directory.hidden;
 function clearNotices(){
  get('liveNoticeRows').replaceChildren();get('liveNoticePagination').hidden=true;get('liveNoticeEnabled').textContent='';
  noticePreference=null;noticeSaving=false;noticeForm.reset();noticeForm.hidden=true;get('liveNoticePreferenceStatus').textContent='';
  for(const id of ['liveNoticeWaiting','liveNoticeSent','liveNoticeStopped'])get(id).textContent='—';
 }
 function resetNotices(){noticeVersion++;noticeOffset=0;noticeStatus='';noticeFilters.reset();clearNotices();get('liveNoticeStatus').textContent='';}
 function noticeTime(label,value){
  const line=overviewElement('p','live-muted',label),when=document.createElement('time'),date=new Date(value);
  when.dateTime=value;when.textContent=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short'}).format(date);line.append(when);return line;
 }
 function renderNotices(result){
  const validCount=n=>Number.isSafeInteger(n)&&n>=0;
  const valid=n=>n&&typeof n.first==='string'&&typeof n.last==='string'&&trainingModes.includes(n.course)&&['platform','external'].includes(n.source)&&Object.hasOwn(noticeNames,n.status)&&calendarDate(n.planningDate)&&Number.isSafeInteger(n.attempts)&&typeof n.queuedAt==='string';
  if(!result||typeof result.enabled!=='boolean'||!validCount(result.total)||!result.counts||!Object.keys(noticeNames).every(key=>validCount(result.counts[key]))||!Array.isArray(result.notices)||result.notices.length>25||!result.notices.every(valid))throw Error('Invalid notice data');
  const pref=result.preferences;
  if(typeof result.configured!=='boolean'||!pref||typeof pref.verified!=='boolean'||typeof pref.enabled!=='boolean'||typeof pref.includeOverdue!=='boolean'||typeof pref.version!=='string'||!/^(0|[1-9][0-9]{0,17})$/.test(pref.version)||result.enabled!==(result.configured&&pref.verified&&pref.enabled))throw Error('Invalid notice preferences');
  noticePreference={...pref,available:result.configured&&pref.verified};
  get('liveNoticeEnabled').textContent=result.enabled?'Automatic renewal emails are on for this company.':'Automatic renewal emails are off for this company.'+(!result.configured?' Email delivery is not configured.':!pref.verified?' Verified account email ownership is required.':'');
  noticeForm.elements.enabled.checked=pref.enabled;
  noticeForm.elements.includeOverdue.checked=pref.includeOverdue;
  noticeForm.hidden=false;updateNoticeForm();
  for(const [id,key] of [['liveNoticeWaiting','waiting'],['liveNoticeSent','sent'],['liveNoticeStopped','stopped']])get(id).textContent=overviewNumber.format(result.counts[key]);
  const list=overviewElement('ul','live-external-list');
  for(const notice of result.notices){
   const item=overviewElement('li','live-external-record'),head=overviewElement('div','live-external-record-head'),identity=overviewElement('div'),state=overviewElement('div');
   identity.append(overviewElement('h3','',notice.first+' '+notice.last),overviewElement('p','',courseNames[notice.course]),overviewElement('p','live-muted',(notice.source==='platform'?'Platform completion':'External record')+' · date reached: '+notice.planningDate));
   state.append(overviewElement('span','live-renewal-status',noticeNames[notice.status]));
   if(notice.status==='sent'&&notice.sentAt)state.append(noticeTime('Accepted by the email service ',notice.sentAt));
   else if(notice.status==='stopped')state.append(overviewElement('p','live-muted',Object.hasOwn(noticeReasons,notice.reason)?noticeReasons[notice.reason]:'Reason not recorded.'));
   else state.append(overviewElement('p','live-muted',notice.attempts?'Attempts so far: '+notice.attempts+'. Another attempt is scheduled.':'Not attempted yet.'));
   head.append(identity,state);item.append(head);list.append(item);
  }
  get('liveNoticeRows').replaceChildren(result.notices.length?list:overviewElement('p','live-muted',noticeStatus?'No renewal emails with this status. Choose another status to view more results.':'No renewal emails yet.'));
  get('liveNoticeStatus').textContent=result.total?overviewNumber.format(noticeOffset+1)+'–'+overviewNumber.format(noticeOffset+result.notices.length)+' of '+overviewNumber.format(result.total)+' emails':'No matching emails.';
  get('liveNoticePagination').hidden=result.total<=25;get('liveNoticePrevious').disabled=noticeOffset===0;get('liveNoticeNext').disabled=noticeOffset+25>=result.total;
 }
 function updateNoticeForm(){
  if(!noticePreference)return;
  const enabled=noticeForm.elements.enabled,overdue=noticeForm.elements.includeOverdue;
  enabled.disabled=noticeSaving||(!noticePreference.available&&!noticePreference.enabled);
  if(!enabled.checked)overdue.checked=false;
  overdue.disabled=noticeSaving||!enabled.checked||!noticePreference.available;
  noticeForm.querySelector('button').disabled=noticeSaving||(!noticePreference.available&&enabled.checked)||(!noticePreference.available&&!noticePreference.enabled);
 }
 noticeForm.onchange=updateNoticeForm;
 noticeForm.onsubmit=async event=>{
  event.preventDefault();
  if(!noticePreference||noticeSaving||!noticesVisible())return;
  const version=noticeVersion,enabled=noticeForm.elements.enabled.checked;
  const data={enabled,includeOverdue:enabled&&noticeForm.elements.includeOverdue.checked,version:noticePreference.version};
  if(enabled&&!noticePreference.available)return;
  noticeSaving=true;updateNoticeForm();get('liveNoticePreferenceStatus').textContent='Saving preferences…';
  let message;
  try{
   await request('renewal-notice-preferences',data);message='Renewal email preferences saved.';
  }catch(error){
   if(version!==noticeVersion||!noticesVisible())return;
   if(error.status===401){failure(error);return;}
   message=error.status===409?'Preferences changed. Review the latest preferences and try again.':error.status===403?'Email delivery or account verification is unavailable.':'Save not confirmed. Review the latest preferences before retrying.';
  }
  if(version!==noticeVersion||!noticesVisible())return;
  await loadNotices(message);
 };
 async function loadNotices(message=''){
  if(!noticesVisible()||noticeSaving&&!message)return;
  const version=++noticeVersion;clearNotices();get('liveNoticeStatus').textContent='Loading renewal emails…';
  try{
   const result=await request('renewal-notices?'+new URLSearchParams({status:noticeStatus,limit:'25',offset:String(noticeOffset)}));
   if(version!==noticeVersion||!noticesVisible())return;
   if(noticeOffset>0&&noticeOffset>=result.total){noticeOffset=Math.max(0,Math.floor((result.total-1)/25)*25);return loadNotices();}
   renderNotices(result);if(message)get('liveNoticePreferenceStatus').textContent=message;
  }catch(error){if(version===noticeVersion&&noticesVisible()){if(error.status===401)failure(error);else{clearNotices();get('liveNoticeStatus').textContent='Could not load renewal emails. Apply the filter to retry.';}}}
 }
 noticeFilters.onsubmit=event=>{event.preventDefault();noticeStatus=noticeFilters.elements.status.value;noticeOffset=0;loadNotices();};
 get('liveNoticePrevious').onclick=()=>{noticeOffset=Math.max(0,noticeOffset-25);loadNotices();get('liveNoticeStatus').focus();};
 get('liveNoticeNext').onclick=()=>{noticeOffset+=25;loadNotices();get('liveNoticeStatus').focus();};
 let forkliftVersion=0,forkliftOffset=0,forkliftPrintUrls=[];
 const clearForkliftPrints=()=>{for(const url of forkliftPrintUrls)URL.revokeObjectURL(url);forkliftPrintUrls=[];};
 const forkliftTasks={inspection:'Pre-use inspection',controls:'Controls and operating position',travel:'Travel, steering and visibility',loadHandling:'Load handling and stacking',pedestrians:'Pedestrian separation',parking:'Parking and securing',energy:'Fueling or charging duties',siteHazards:'Actual workplace hazards and applicable tasks'};
 const forkliftCore=new Set(['inspection','controls','travel','parking','siteHazards']);
 const forkliftVisible=()=>active&&!directory.hidden&&!get('live-panel-overview').hidden;
 function forkliftText(tag,text){const el=document.createElement(tag);el.textContent=text;return el;}
 function forkliftField(form,name,label,kind='input',max=2000){
  const wrap=document.createElement('label');wrap.textContent=label;
  const input=document.createElement(kind);input.name=name;input.required=true;
  if(kind==='input')input.type='text';input.maxLength=max;wrap.append(input);form.append(wrap);return input;
 }
 function forkliftButton(label,handler){const b=forkliftText('button',label);b.type='button';b.onclick=handler;return b;}
 function forkliftForm(title,action,read,onSuccess,endpoint='forklift-practical/'){
  const root=get('liveForkliftEditor');root.replaceChildren();const form=document.createElement('form');form.className='ed-box';
  const heading=forkliftText('h4',title),status=forkliftText('p','');status.setAttribute('role','status');heading.tabIndex=-1;
  form.append(heading);root.append(form);let pending=null,busy=false;
  const controls=()=>[...form.querySelectorAll('input,select,textarea,button')];
  const finish=()=>{if(!forkliftVisible())return;const save=forkliftText('button','Save record');save.type='submit';form.append(save,forkliftButton('Cancel',()=>{if(!busy&&(!pending||confirm('Save may already have succeeded. Close and review the record list before submitting another record?'))){root.replaceChildren();get('liveForkliftLoad').focus();}}),status);
   form.onsubmit=async event=>{
    event.preventDefault();if(busy)return;
    const input=read(form),fingerprint=JSON.stringify(input);
    if(pending&&pending.fingerprint!==fingerprint){status.textContent='Check the record history before changing a submission whose result was not confirmed.';return;}
    if(!pending)pending={fingerprint,data:{...input,requestId:crypto.randomUUID()}};
    busy=true;for(const el of controls())el.disabled=true;status.textContent='Saving…';
    try{const result=await request(endpoint+action,pending.data);if(!form.isConnected||!forkliftVisible())return;pending=null;root.replaceChildren();await onSuccess(result);}
    catch(error){if(!form.isConnected||!forkliftVisible())return;if(error.status===401){failure(error);return;}if(error.status===400||error.status===404||error.status===409)pending=null;status.textContent=error.status===400?'Check the required fields and dates.':error.code==='FORKLIFT_RETRAINING_REQUIRED'?'Record relevant corrective practical training before a competent reassessment.':error.status===409?'The evidence has changed. Close and refresh the record.':error.status===404?'The eligible learner or scope is no longer available.':'Save could not be confirmed. Retry unchanged to avoid duplicate records.';}
    finally{busy=false;for(const el of controls())el.disabled=false;}
   };heading.focus();
  };
  return {form,finish};
 }
 async function forkliftCandidates(offset=0,search=''){
  if(!forkliftVisible())return;
  const root=get('liveForkliftEditor'),version=forkliftVersion;root.replaceChildren();
  const heading=forkliftText('h4','Select learner with verified theory pass'),filter=document.createElement('form'),field=forkliftField(filter,'search','Search employee','input',160);field.required=false;field.value=search;
  const button=forkliftText('button','Search');button.type='submit';filter.append(button);root.append(heading,filter);filter.onsubmit=e=>{e.preventDefault();forkliftCandidates(0,field.value);};
  const results=forkliftText('p','Loading eligible learners…');results.setAttribute('role','status');root.append(results);
  try{const data=await request('forklift-candidates?'+new URLSearchParams({offset:String(offset),search}));if(version!==forkliftVersion||!results.isConnected)return;
   results.textContent=data.records.length?'Choose the employee and theory record.':'No matching eligible employees. Verify the employee name/email and completed assigned theory exam.';
   for(const row of data.records)root.append(forkliftButton(row.operatorName+' — theory passed '+row.completedOn,()=>forkliftScopeForm(row)));
   if(offset)root.append(forkliftButton('Previous',()=>forkliftCandidates(Math.max(0,offset-25),search)));
   if(data.hasMore)root.append(forkliftButton('Next',()=>forkliftCandidates(offset+25,search)));
  }catch(error){if(results.isConnected){if(error.status===401)failure(error);else results.textContent='Eligible learners unavailable.';}}
 }
 function forkliftScopeForm(row){
  const {form,finish}=forkliftForm('Create evaluation scope for '+row.operatorName,'scope',f=>({contactId:row.contactId,attemptId:row.attemptId,equipmentScope:f.elements.equipmentScope.value,workplaceScope:f.elements.workplaceScope.value}),async()=>{await loadForklift(0,'Evaluation scope created.');});
  forkliftField(form,'equipmentScope','Truck type, attachment and equipment scope','textarea',600);forkliftField(form,'workplaceScope','Workplace, locations and applicable tasks','textarea',600);finish();
 }
 function forkliftEvidenceForm(row,action){
  const evaluation=action==='evaluation';
  const {form,finish}=forkliftForm((evaluation?'Record workplace evaluation — ':'Record hands-on training — ')+row.operatorName,action,f=>{
   const data={scopeId:row.id,date:f.elements.date.value,person:f.elements.person.value,qualifications:f.elements.qualifications.value,attested:f.elements.attested.checked,notes:f.elements.notes.value};
   if(!evaluation)return {...data,demonstrations:f.elements.demonstrations.value,exercises:f.elements.exercises.value};
   return {...data,practicalId:row.practical.id,tasks:Object.fromEntries(Object.keys(forkliftTasks).map(k=>[k,{status:f.elements[k].value,reason:f.elements[k+'Reason'].value}]))};
  },async result=>{await loadForklift(forkliftOffset,evaluation?(result.outcome==='competent'?'Workplace evaluation recorded. Employer certification is still required.':'Evaluation recorded; reassessment needed.'):'Hands-on training recorded.');});
  form.append(forkliftText('p','Equipment: '+row.equipmentScope),forkliftText('p','Workplace: '+row.workplaceScope));
  const date=forkliftField(form,'date',evaluation?'Evaluation date':'Training completion date');date.type='date';date.max=new Date().toISOString().slice(0,10);
  forkliftField(form,'person',evaluation?'Evaluator full name':'Trainer full name','input',161);
  forkliftField(form,'qualifications','Knowledge, training and experience supporting qualification','textarea');
  if(!evaluation){forkliftField(form,'demonstrations','Demonstrations performed by trainer','textarea');forkliftField(form,'exercises','Supervised practical exercises performed by trainee','textarea');}
  else {
   form.append(forkliftText('p','Record only observed performance. For needs improvement, not observed or an inapplicable task, explain why and required follow-up. Include any additional site-specific duties.'));
   for(const [key,label] of Object.entries(forkliftTasks)){
    const group=document.createElement('fieldset');group.append(forkliftText('legend',label));
    const wrap=forkliftText('label','Result'),select=document.createElement('select');select.name=key;select.required=true;
    select.append(new Option('Select result',''),new Option('Competent','competent'),new Option('Needs improvement','needs_improvement'),new Option('Not observed','not_observed'));
    if(!forkliftCore.has(key))select.append(new Option('Not applicable','not_applicable'));
    wrap.append(select);group.append(wrap);const reason=forkliftField(group,key+'Reason','Reason / corrective action','textarea',1000);reason.required=false;select.onchange=()=>{reason.required=select.value!==''&&select.value!=='competent';};form.append(group);
   }
  }
  forkliftField(form,'notes','Additional evidence or notes (optional)','textarea').required=false;
  const attest=forkliftField(form,'attested',evaluation?'I confirm this evaluation was conducted in the workplace by the named qualified evaluator.':'I confirm the named qualified trainer conducted the demonstrations and supervised exercises safely.');attest.type='checkbox';
  finish();
 }

 const forkliftStates={authorized:'Authorized for this scope',authorization_pending:'Employer authorization pending',certification_pending:'Employer certification pending',refresher_required:'Refresher training required — not authorized',evaluation_due:'Evaluation due — not authorized',evaluation_pending:'Workplace evaluation or reassessment required',practical_pending:'Practical training required',theory_unverified:'Theory evidence unverified',legacy_unverified:'Legacy record — not verified',unavailable:'Authorization status unavailable'};
 function forkliftCertificationControls(item,row){
  const st=row.certificationState;
  const group=document.createElement('section');group.className='ed-box';group.append(forkliftText('h4',forkliftStates[st.status]||'Authorization status unavailable'));
  if(st.nextEvaluationOn)group.append(forkliftText('p','Next evaluation by '+st.nextEvaluationOn));
  if(st.asOf)group.append(forkliftText('p','Status as of '+st.asOf+' (UTC).'));
  if(st.canCertify)group.append(forkliftButton('Record employer certification',()=>forkliftCertificationForm(row,'certify')));
  if(st.certified&&!st.authorized)group.append(forkliftButton('Grant employer authorization',()=>forkliftCertificationForm(row,'authorize')));
  if(st.authorized)group.append(forkliftButton('Suspend authorization',()=>forkliftCertificationForm(row,'suspend',st.authorizationId)));
  if(st.refresherId){
   group.append(forkliftText('p','Open refresher: '+st.refresherReason+' ('+st.refresherDate+')'));
   if(st.canResolveRefresher)group.append(forkliftButton('Resolve refresher requirement',()=>forkliftCertificationForm(row,'resolve',st.refresherId)));
  }
  if(st.asOf)group.append(forkliftButton('Record refresher trigger',()=>forkliftCertificationForm(row,'refresher')));
  item.append(group);
 }
 function forkliftCertificationForm(row,action,targetId){
  const st=row.certificationState||{},titles={certify:'Record employer certification',authorize:'Grant employer authorization',suspend:'Suspend authorization',refresher:'Record refresher trigger',resolve:'Resolve refresher requirement',withdraw:'Withdraw evidence'};
  const {form,finish}=forkliftForm(titles[action]+' — '+row.operatorName,action,f=>{
   const data={scopeId:row.id};
   if(action==='certify')return {...data,evaluationId:st.evaluationId,practicalId:st.practicalId,person:f.elements.person.value,attested:f.elements.attested.checked};
   if(action==='authorize')return {...data,certificationId:st.certificationId,attested:f.elements.attested.checked};
   if(action==='refresher')return {...data,trigger:f.elements.trigger.value,reason:f.elements.reason.value};
   return {...data,targetId,reason:f.elements.reason.value};
  },async()=>loadForklift(forkliftOffset,titles[action]+' saved.'),'forklift-certification/');
  if(row.equipmentScope)form.append(forkliftText('p','Equipment: '+row.equipmentScope),forkliftText('p','Workplace: '+row.workplaceScope));
  if(action==='certify'){
   form.append(forkliftText('p','This employer record documents training and a competent workplace evaluation. It does not grant operating authorization.'));
   forkliftField(form,'person','Certifying employer representative full name','input',161);
   forkliftField(form,'attested','I certify that this operator has received all applicable truck and workplace training and has been evaluated by qualified personnel as required by 29 CFR 1910.178(l).').type='checkbox';
  }else if(action==='authorize'){
   forkliftField(form,'attested','I authorize this operator to operate only the recorded truck/equipment and workplace scope, subject to company safety rules and current competency.').type='checkbox';
  }else{
   if(action==='refresher'){
    const select=forkliftField(form,'trigger','Refresher trigger','select');select.append(new Option('Select trigger',''));
    for(const [value,label] of Object.entries({unsafe_operation:'Unsafe operation observed',accident_near_miss:'Accident or near miss',unsafe_evaluation:'Unsafe evaluation',different_truck:'Different truck type',workplace_change:'Changed workplace conditions',other:'Other safety or evidence concern'}))select.append(new Option(label,value));
    form.append(forkliftText('p','This blocks authorization for the selected scope. Create a new scope if the equipment or workplace description changes.'));
   }
   if(action==='resolve')form.append(forkliftText('p','Confirm corrective training and evaluation addressed the trigger and this equipment and workplace scope is still accurate. Certification and authorization must be recorded again.'));
   if(action==='withdraw')form.append(forkliftText('p','The original record remains in history. Withdrawal blocks authorization until corrective review. Confirm the evidence reference: '+targetId));
   forkliftField(form,'reason',action==='resolve'?'Describe corrective training, evaluation and resolution':'Reason and relevant details','textarea');
  }
  finish();
 }
 function forkliftPrintable(root,event){
  const r=event.evidence.record,fields={operatorName:'Operator',employerName:'Employer',equipmentScope:'Equipment scope',workplaceScope:'Workplace scope',theoryDate:'Online theory completed',theoryProvider:'Formal instruction provider',trainingDate:'Practical training date',trainerName:'Practical trainer',evaluationDate:'Workplace evaluation date',evaluatorName:'Evaluator',nextEvaluationOn:'Next evaluation by',certifiedBy:'Employer representative',certifiedOn:'Date certified'};
  const doc=document.implementation.createHTMLDocument('Employer forklift certification record');
  doc.documentElement.lang='en';
  const meta=doc.createElement('meta');meta.charset='utf-8';doc.head.prepend(meta);
  const csp=doc.createElement('meta');csp.httpEquiv='Content-Security-Policy';csp.content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";doc.head.append(csp);
  const style=doc.createElement('style');style.textContent='body{font:16px/1.5 system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:1rem;color:#142b40;overflow-wrap:anywhere}dt{font-weight:bold}dd{margin:0 0 .6rem} @media print{body{margin:0;padding:0;font-size:12pt}}';doc.head.append(style);
  const add=(parent,tag,text)=>{const node=doc.createElement(tag);node.textContent=text;parent.append(node);return node;};
  add(doc.body,'h1','Employer forklift certification record');add(doc.body,'p','Historical record — not proof of current authorization. Verify the current status in the employer dashboard before relying on this record.');
  if(event.withdrawn)add(doc.body,'p','WITHDRAWN — do not rely on this record.');
  add(doc.body,'p','Record reference: '+event.id);add(doc.body,'p','29 CFR 1910.178(l)(6)');
  const dl=add(doc.body,'dl',''),details=document.createElement('details');details.append(forkliftText('summary','Employer certification details'));
  for(const [key,label] of Object.entries(fields)){add(dl,'dt',label);add(dl,'dd',r[key]||'');details.append(forkliftText('p',label+': '+(r[key]||'')));}
  add(doc.body,'p','Retrieved '+new Date().toISOString()+'. This is an employer record, not a license or OSHA-issued certificate.');
  const url=URL.createObjectURL(new Blob(['<!doctype html>\n'+doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'}));forkliftPrintUrls.push(url);
  const link=forkliftText('a','Open printable employer certification');link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  details.append(link);root.append(details);
 }
 function resetForklift(){clearForkliftPrints();forkliftVersion++;forkliftOffset=0;get('liveForkliftEditor').replaceChildren();get('liveForkliftCreate').hidden=true;get('liveForkliftRows').replaceChildren();get('liveForkliftHistory').replaceChildren();get('liveForkliftHistoryStatus').textContent='';get('liveForkliftStatus').textContent='';get('liveForkliftPager').hidden=true;}
 async function loadForklift(offset=0,message=''){
  if(!active||directory.hidden||get('live-panel-overview').hidden)return;
  clearForkliftPrints();const version=++forkliftVersion;get('liveForkliftEditor').replaceChildren();get('liveForkliftCreate').hidden=true;get('liveForkliftRows').replaceChildren();get('liveForkliftHistory').replaceChildren();get('liveForkliftHistoryStatus').textContent='';get('liveForkliftPager').hidden=true;get('liveForkliftStatus').textContent='Loading forklift records…';
  try{
   const result=await request('forklift-scopes?limit=25&offset='+offset);
   if(version!==forkliftVersion)return;
   forkliftOffset=offset;get('liveForkliftCreate').hidden=!result.practicalEnabled;
   for(const row of result.records){
    const item=document.createElement('article');item.className='ed-box';
    for(const value of [row.operatorName,'Equipment: '+row.equipmentScope,'Workplace: '+row.workplaceScope]){const p=document.createElement('p');p.textContent=value;item.append(p);}
    const b=document.createElement('button');b.type='button';b.textContent='View evidence history';b.setAttribute('aria-label','View evidence history for '+row.operatorName+' — '+row.equipmentScope+' — '+row.workplaceScope);b.onclick=()=>loadForkliftHistory(row.id,0);item.append(b);
    if(result.practicalEnabled&&row.workflowAvailable){
     item.append(forkliftText('p',row.practical?'Hands-on training recorded '+row.practical.date:'Hands-on training pending'));
     const ev=row.evaluation&&row.practical&&row.evaluation.practicalId===row.practical.id?row.evaluation:null;
     item.append(forkliftText('p',ev?(ev.outcome==='competent'?(ev.nextEvaluationOn<=new Date().toISOString().slice(0,10)?'Evaluation due (last recorded deadline '+ev.nextEvaluationOn+')':'Competent evaluation recorded; next evaluation by '+ev.nextEvaluationOn):'Reassessment needed'):'Workplace evaluation pending'));
     item.append(forkliftButton(row.practical?'Record additional practical training':'Record practical training',()=>forkliftEvidenceForm(row,'practical')));
     if(row.practical)item.append(forkliftButton('Record workplace evaluation',()=>forkliftEvidenceForm(row,'evaluation')));
    }
    if(result.certificationEnabled&&row.workflowAvailable&&row.certificationState)forkliftCertificationControls(item,row);
    get('liveForkliftRows').append(item);
   }
   get('liveForkliftStatus').textContent=message||(result.records.length?(result.records.length+' '+(result.records.length===1?'scope':'scopes')+' shown. '+(result.certificationEnabled?'Employer records by equipment and workplace.':'Recorded scopes — authorization not verified.')):'No forklift scopes recorded.');
   get('liveForkliftPager').hidden=false;get('liveForkliftPrevious').disabled=offset===0;get('liveForkliftNext').disabled=!result.hasMore;
  }catch(error){if(version===forkliftVersion){if(error.status===401)failure(error);else get('liveForkliftStatus').textContent='Forklift records unavailable. No authorization status can be determined.';}}
 }
 let forkliftHistoryVersion=0;
 async function loadForkliftHistory(id,offset){
  if(!active||directory.hidden||get('live-panel-overview').hidden)return;
  clearForkliftPrints();const version=forkliftVersion,hv=++forkliftHistoryVersion,root=get('liveForkliftHistory'),historyStatus=get('liveForkliftHistoryStatus');root.replaceChildren();historyStatus.textContent='Loading evidence history…';historyStatus.focus();
  try{
   const result=await request('forklift-history?id='+encodeURIComponent(id)+'&limit=25&offset='+offset);
   if(version!==forkliftVersion||hv!==forkliftHistoryVersion)return;
   root.replaceChildren();const heading=document.createElement('h4');heading.textContent='Evidence history (not current authorization)';root.append(heading);
   for(const row of result.records){const p=document.createElement('p');p.textContent=row.occurredOn+' — '+row.kind.replaceAll('_',' ')+(row.withdrawn?' — withdrawn':'');root.append(p);
    const input=row.evidence?.input;if(input&&['practical_completed','evaluation_recorded'].includes(row.kind)){
     const details=document.createElement('details');details.append(forkliftText('summary','Recorded evidence'));
     for(const key of ['person','qualifications','demonstrations','exercises','notes'])if(input[key])details.append(forkliftText('p',key+': '+input[key]));
     for(const [key,value] of Object.entries(input.tasks||{}))details.append(forkliftText('p',(forkliftTasks[key]||key)+': '+value.status.replaceAll('_',' ')+(value.reason?' — '+value.reason:'')));
     root.append(details);
    }
    if(input&&row.kind==='certification_recorded'&&row.evidence.record)forkliftPrintable(root,row);
    if(input?.reason)root.append(forkliftText('p',(input.trigger?input.trigger.replaceAll('_',' ')+': ':'Reason: ')+input.reason));
    if(row.relatedEventId)root.append(forkliftText('p','Related evidence: '+row.relatedEventId));
    if(result.certificationEnabled&&!row.withdrawn&&input&&['practical_completed','evaluation_recorded','certification_recorded','authorization_granted'].includes(row.kind)){
     root.append(forkliftButton('Withdraw '+row.kind.replaceAll('_',' ')+' ('+row.occurredOn+')',()=>forkliftCertificationForm({id,operatorName:'selected scope'},'withdraw',row.id)));
    }
   }
   historyStatus.textContent=result.records.length?'Evidence history retrieved: '+result.records.length+(result.records.length===1?' event':' events')+' on this page.':'No evidence events recorded.';
   for(const [label,next,disabled] of [['Previous',offset-25,offset===0],['Next',offset+25,!result.hasMore]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;b.onclick=()=>loadForkliftHistory(id,next);root.append(b);}
  }catch(error){if(version===forkliftVersion&&hv===forkliftHistoryVersion){if(error.status===401)failure(error);else historyStatus.textContent='Evidence history unavailable.';}}
 }
 get('liveForkliftLoad').onclick=()=>loadForklift();
 get('liveForkliftCreate').onclick=()=>forkliftCandidates();
 get('liveForkliftPrevious').onclick=()=>{loadForklift(forkliftOffset-25);get('liveForkliftStatus').focus();};
 get('liveForkliftNext').onclick=()=>{loadForklift(forkliftOffset+25);get('liveForkliftStatus').focus();};
 function hide(){closeRowMenu();clearTimeout(filterTimer);filterPending=false;status('');get('liveAccountMenu').open=false;get('liveEmployerPasswordSetup').hidden=true;settingsWorkspace.reset();purchaseWorkspace.reset();resetForklift();setupAction=null;overviewVersion++;header(false);view('overview');overview(null);clearOverview();resetTraining();externalTarget=null;resetExternal();resetNotices();recordWorkspace.reset();get('liveOverviewStatus').textContent='';get('liveOverviewRefresh').disabled=false;active=false;routeEpoch++;choicesRequest=null;clearInterval(poll);poll=null;resetEnrollment();bulkTarget=null;resetBulk();resetImport();get('liveImportDetails').open=false;departmentForm.reset();departmentForm.hidden=true;departmentForm.elements.previous.replaceChildren();get('liveDepartmentStatus').textContent='';generation++;displayed=[];resetSelection();directory.hidden=true;get('liveEmployerRows').replaceChildren();get('liveEmployerCompany').textContent='Employer Dashboard';directoryFeedback('');clear();search.reset();for(const [key,label] of [['department','All departments'],['location','All locations']])search.elements[key].replaceChildren(new Option(label,''));offset=0;}
 async function request(path,data){
  const epoch=routeEpoch;if(!active)throw Error('Inactive workspace');
  const response=await fetch('/api/employer/'+path,{credentials:'same-origin',cache:'no-store',...(data===undefined?{signal:AbortSignal.timeout(30000)}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
  if(epoch!==routeEpoch||!active)throw Error('Inactive workspace');
  if(!response.ok){
   const error=await response.json().catch(()=>null);
   if(epoch!==routeEpoch||!active)throw Error('Inactive workspace');
   throw Object.assign(Error('Request failed'),{status:response.status,code:error?.error});
  }
  const result=await response.json();if(epoch!==routeEpoch||!active)throw Error('Inactive workspace');if(data!==undefined)choicesRequest=null;return result;
 }
 function failure(error){
  if(!active)return;
  if(error.status===401){hide();location.replace('#employer-login');}
  else if(error.status===409)status('The record changed or already exists. Refresh and try again.');
  else if(error.status===429)status('Too many requests. Try again shortly.');
  else status('Employer service unavailable or request rejected. No success has been confirmed.');
 }
 function directoryChoices(){
  // Coalesce concurrent reads only; never cache tenant choices across sessions.
  if(choicesRequest)return choicesRequest;
  const pending=request('contacts/departments').then(result=>{
   if(!result||!['departments','locations'].every(key=>Array.isArray(result[key])&&result[key].every(value=>typeof value==='string')))throw Error('Invalid contact choices');
   return result;
  }).finally(()=>{if(choicesRequest===pending)choicesRequest=null;});
  choicesRequest=pending;return pending;
 }
 function directoryFeedback(message,retry=false){
  get('liveDirectoryFeedback').hidden=!message;get('liveDirectoryStatus').textContent=message;get('liveDirectoryRetry').hidden=!retry;
 }
 function validDirectoryPage(result,limit){
  return result&&Number.isSafeInteger(result.total)&&result.total>=0&&Array.isArray(result.contacts)&&result.contacts.length<=limit&&result.contacts.length<=result.total&&
   result.contacts.every(c=>c&&typeof c.id==='string'&&typeof c.version==='string'&&typeof c.first_name==='string'&&typeof c.last_name==='string'&&['email','department','location'].every(key=>c[key]==null||typeof c[key]==='string'));
 }
 async function list(){
  if(!active||directory.hidden)return;
  closeRowMenu();displayed=[];resetSelection();get('liveEmployerRows').replaceChildren();
  get('liveEmployerPrevious').disabled=get('liveEmployerNext').disabled=true;get('liveEmployerPagination').hidden=true;
  directoryFeedback('Loading employees…');
  const current=++generation;
  try{
   const choices=await directoryChoices();
   if(current!==generation||directory.hidden)return;
   get('liveEnrollmentDepartments').replaceChildren(...choices.departments.map(value=>new Option(value,value)));
   for(const [key,label,values] of [['department','All departments',choices.departments],['location','All locations',choices.locations]]){
    const select=search.elements[key],previous=select.value;
    select.replaceChildren(new Option(label,''),...values.map(value=>new Option(value,value)));
    if(values.includes(previous))select.value=previous;else if(previous)offset=0;
   }
   const params=new URLSearchParams({search:search.elements.search.value,department:search.elements.department.value,location:search.elements.location.value,limit:'50',offset:String(offset)});
   const filtered=Boolean(params.get('search')||params.get('department')||params.get('location'));
   // Fetch the independent count and page concurrently, and render only when both succeed.
   const [result,summary]=await Promise.all([request('contacts?'+params),filtered?request('contacts?limit=1'):Promise.resolve(null)]);
   if(current!==generation||directory.hidden)return;
   if(!validDirectoryPage(result,50)||(filtered&&(!summary||!Number.isSafeInteger(summary.total)||summary.total<0)))throw Error('Invalid directory page');
   if(offset>0&&offset>=result.total){offset=Math.max(0,Math.floor((result.total-1)/50)*50);return list();}
   displayed=result.contacts;
   const table=document.createElement('table'),head=table.createTHead().insertRow();
   for(const name of ['Select','First name','Last name','Email','Department','Location','Actions']){const th=document.createElement('th');th.scope='col';th.textContent=name;head.append(th);}
   const body=table.createTBody();
   for(const c of result.contacts){
    const row=body.insertRow(),check=document.createElement('input'),name=c.first_name+' '+c.last_name;
    const sameName=result.contacts.filter(other=>other.first_name===c.first_name&&other.last_name===c.last_name),identity=name+(sameName.length>1?' ('+(c.email||'No email')+(c.department?' — '+c.department:'')+(c.location?' — '+c.location:'')+'; contact '+(sameName.indexOf(c)+1)+' of '+sameName.length+')':'');
    check.type='checkbox';check.setAttribute('aria-label','Select '+identity);check.onchange=()=>{if(check.checked)selected.set(c.id,c.version);else selected.delete(c.id);selection();};row.insertCell().append(check);
    for(const field of ['first_name','last_name','email','department','location']){const cell=row.insertCell();cell.textContent=c[field]||'—';if(field==='email'&&c.email)cell.title=c.email;}
    const actions=row.insertCell(),edit=document.createElement('button'),remove=document.createElement('button'),trigger=document.createElement('button'),menu=document.createElement('div');trigger.setAttribute('aria-label','Actions for '+identity);trigger.dataset.editContact=c.id;rowMenu(trigger,menu);
    edit.textContent='Edit employee';remove.textContent='Delete employee';remove.className='live-destructive';edit.setAttribute('aria-label','Edit '+identity);remove.setAttribute('aria-label','Delete '+identity);edit.type=remove.type='button';
    edit.onclick=()=>{closeRowMenu();contactOpener=trigger;form.hidden=false;get('liveAddContact').setAttribute('aria-expanded','true');editing=c;for(const input of form.querySelectorAll('input'))input.setCustomValidity('');get('liveContactHeading').textContent='Edit employee';get('liveContactSave').textContent='Save changes';for(const [key,value] of Object.entries({first:c.first_name,last:c.last_name,email:c.email,department:c.department,location:c.location}))form.elements[key].value=value||'';form.elements.first.focus();};
    remove.onclick=()=>{closeRowMenu(true);if(confirm('Delete this employee from the directory? Training records remain.'))run(async()=>{await request('contacts/delete',{targets:[{id:c.id,version:c.version}]});const restore=document.activeElement===trigger||document.activeElement===document.body;clear();offset=0;await list();status('Employee deleted.',true);if(restore&&peopleVisible()&&document.activeElement===document.body)get('live-heading-people').focus();});};
    const history=overviewElement('button','','External records');history.type='button';history.setAttribute('aria-label','External records for '+identity+(sameName.length===1&&c.email?' ('+c.email+')':''));history.onclick=()=>{closeRowMenu(true);openExternalHistory(c.id,c.first_name+' '+c.last_name);};menu.append(edit,history,remove);actions.append(trigger,menu);
   }
   const all=document.createElement('input');all.type='checkbox';all.id='liveEmployerSelectAll';all.setAttribute('aria-label','Select all displayed employees');all.disabled=!displayed.length;
   all.onchange=()=>{const checked=all.checked;for(const check of body.querySelectorAll('input[type=checkbox]')){check.checked=checked;check.onchange();}};
   head.cells[0].replaceChildren(all);
   if(!result.contacts.length){const empty=body.insertRow().insertCell();empty.colSpan=7;empty.textContent='No employees match these filters.';}
   get('liveEmployerRows').replaceChildren(table);
   get('liveEmployerPagination').hidden=result.total<=50;get('liveEmployerPrevious').hidden=get('liveEmployerNext').hidden=result.total<=50;overview(filtered?summary.total:result.total);
   get('liveEmployerPrevious').disabled=offset===0;get('liveEmployerNext').disabled=offset+50>=result.total;
   directoryFeedback('');
  }catch(error){
   if(current!==generation||!active||directory.hidden)return;
   directoryFeedback('Employees unavailable. Retry to refresh the directory.',true);throw error;
  }
 }
 const peopleVisible=()=>active&&!directory.hidden&&!get('live-panel-people').hidden;
 function restoreContactFocus(id=null){if(!peopleVisible())return;const edit=id&&[...get('liveEmployerRows').querySelectorAll('[data-edit-contact]')].find(button=>button.dataset.editContact===id);(edit||get('liveAddContact')).focus();}
 async function run(work){if(busy||!active)return;const epoch=routeEpoch;busy=true;try{await work();}catch(error){if(epoch===routeEpoch)failure(error);}finally{busy=false;}}
 async function open(name='overview'){
  if(active&&!directory.hidden){header(true);view(name);focusView(name);return;}
  hide();active=true;const epoch=routeEpoch;status('Checking employer session…');const current=generation;
  try{
   const session=await request('session');if(current!==generation)return;
   const heading=get('liveEmployerCompany');heading.textContent=session.company;heading.title=session.company;get('liveEmployerPasswordSetup').hidden=session.passwordSetupRequired!==true;header(true);directory.hidden=false;status('');
   // Session expiry monitoring is independent of workspace data loading.
   let checking=false;
   poll=setInterval(async()=>{
    if(checking||busy||!active||directory.hidden)return;
    checking=true;
    try{await request('session');}catch(error){if(epoch===routeEpoch){if(error.status===401){hide();location.replace('#employer-login');}else status('Session check unavailable. Please try again shortly.');}}finally{checking=false;}
   },30000);
   view(name);focusView(name);
   try{await list();}catch(error){if(epoch===routeEpoch&&error.status===401)failure(error);}
  }catch(error){if(epoch===routeEpoch)failure(error);}
 }
 form.addEventListener('input',event=>{if(event.target.matches('input'))event.target.setCustomValidity('');});
 form.onsubmit=e=>{e.preventDefault();for(const key of ['first','last']){const input=form.elements[key];input.setCustomValidity(input.value.trim()?'':'Enter a '+(key==='first'?'first':'last')+' name.');}if(!form.reportValidity())return;run(async()=>{const contact=Object.fromEntries(['first','last','email','department','location'].map(k=>[k,form.elements[k].value]));const editedId=editing?.id;await request(editing?'contacts/update':'contacts',editing?{id:editing.id,version:editing.version,contact}:contact);const restore=form.contains(document.activeElement)||document.activeElement===document.body;clear();offset=0;await list();status('Employee saved.',true);if(restore&&(document.activeElement===document.body||form.contains(document.activeElement)||document.activeElement===get('liveAddContact')))restoreContactFocus(editedId);});};
 function scheduleFilter(delay=250){filterPending=true;clearTimeout(filterTimer);resetSelection();closeRowMenu();generation++;displayed=[];get('liveEmployerRows').replaceChildren();get('liveEmployerPagination').hidden=true;directoryFeedback('Updating employees…');const epoch=routeEpoch;const apply=()=>{if(!peopleVisible()||epoch!==routeEpoch)return;if(busy){filterTimer=setTimeout(apply,100);return;}filterPending=false;run(async()=>{offset=0;await list();});};filterTimer=setTimeout(apply,delay);}
 search.elements.search.addEventListener('input',()=>scheduleFilter());
 for(const key of ['department','location'])search.elements[key].addEventListener('change',()=>scheduleFilter(0));
 get('liveEmployerAssignSelected').onclick=()=>{
  if(busy||!active||get('live-panel-people').hidden)return;
  if(pendingEnrollment?.submitted){status('Resolve or close the unconfirmed individual enrollment review before preparing a new batch.');location.hash=viewRoutes.assign;return;}
  const targets=displayed.filter(c=>selected.has(c.id)&&selected.get(c.id)===c.version).map(c=>({...c}));
  if(!targets.length||targets.length!==selected.size||targets.length>50)return;
  bulkTarget=targets;resetSelection();location.hash=viewRoutes.assign;
 };
 search.onsubmit=e=>{e.preventDefault();scheduleFilter(0);};
 get('liveDirectoryRetry').onclick=()=>run(async()=>{get('live-heading-people').focus();await list();status('');});
 get('liveEmployerDeleteSelected').onclick=()=>run(async()=>{
  const targets=[...selected].map(([id,version])=>({id,version}));
  if(!targets.length||!confirm('Delete '+targets.length+' selected employees from the directory? Training records remain.'))return;
  await request('contacts/delete',{targets});const restore=document.activeElement===get('liveEmployerDeleteSelected')||document.activeElement===document.body;clear();offset=0;await list();status('Selected employees deleted.',true);if(restore&&peopleVisible()&&document.activeElement===document.body)get('live-heading-people').focus();
 });
 get('liveEmployerClearFilters').onclick=()=>{search.reset();scheduleFilter(0);};
 get('liveEmployerCancel').onclick=()=>{const opener=contactOpener;clear();if(opener?.isConnected)opener.focus();else restoreContactFocus();};
 get('liveEmployerPrevious').onclick=()=>run(async()=>{get('liveEmployerRows').focus();offset=Math.max(0,offset-50);await list();});
 get('liveEmployerNext').onclick=()=>run(async()=>{get('liveEmployerRows').focus();offset+=50;await list();});
 const employerMenu=get('liveAccountMenu');
 document.addEventListener('click',event=>{if(employerMenu.open&&!employerMenu.contains(event.target))employerMenu.open=false;});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&employerMenu.open){employerMenu.open=false;employerMenu.querySelector('summary').focus();}});
 employerMenu.addEventListener('click',event=>{const link=event.target.closest('a');if(!link)return;employerMenu.open=false;if(link.hash===location.hash)employerMenu.querySelector('summary').focus();});
 get('liveEmployerLogout').onclick=()=>run(async()=>{try{await request('logout',{});hide();location.hash='home';}catch(error){hide();active=true;status('Local data cleared. Server sign-out could not be confirmed. Close this browser on a shared device.');}});
 const importForm=get('liveImportForm'),mapForm=get('liveImportMap'),confirmForm=get('liveImportConfirm'),departmentForm=get('liveDepartment');
 const keys=['first','last','email','department'];
 let sourceRows=[],previewRows=[],importVersion=0,importReviewVersion=0,importReview=null,importCommit=null;
 const importLocks=new Map(),importCommitButton=get('liveImportCommit'),importCloseButton=get('liveImportCloseReview');
 const importReceiptStatus=message=>{get('liveImportCommitStatus').textContent=message;};
 const importStatus=message=>{get('liveImportStatus').textContent=message;};
 function unlockImportControls(){for(const [control,wasDisabled] of importLocks)control.disabled=wasDisabled;importLocks.clear();}
 function freezeImportControls(){for(const control of get('liveImportDetails').querySelectorAll('input,select,textarea,button'))if(control!==importCommitButton&&control!==importCloseButton){importLocks.set(control,control.disabled);control.disabled=true;}}
 function clearImportCommit(){
  unlockImportControls();importCommit=null;importCloseButton.hidden=true;importCloseButton.disabled=false;importCommitButton.textContent='Import selected employees';importReceiptStatus('');
 }
 function invalidateImportReview(){
  clearImportCommit();
  importReviewVersion++;importReview=null;get('liveImportDirectoryReview').hidden=true;get('liveImportDirectoryResult').textContent='';get('liveImportCommit').disabled=true;get('liveImportCheck').disabled=false;
  confirmForm.elements.allowSameNames.checked=confirmForm.elements.allowNewDepartments.checked=false;
  for(const node of get('liveImportPreview').querySelectorAll('.live-import-classification'))node.textContent='';
 }
 function importValidationSummary(){
  const invalid=previewRows.filter(row=>!validateImportContact(row).valid).length;
  const selected=confirmForm.querySelectorAll('[name=include]:checked:not(:disabled)').length;
  get('liveImportValidationSummary').textContent=previewRows.length+' rows · '+invalid+' need correction · '+selected+' selected';
 }
 function clearImportPreview(){invalidateImportReview();previewRows=[];confirmForm.reset();confirmForm.hidden=true;get('liveImportPreview').replaceChildren();get('liveImportReviewHint').textContent='';get('liveImportValidationSummary').textContent='';}
 function clearImportMapping(){sourceRows=[];clearImportPreview();mapForm.reset();mapForm.hidden=true;get('liveImportFields').replaceChildren();get('liveImportMappingHint').textContent='';}
 get('liveImportTemplate').onclick=()=>{
  const url=URL.createObjectURL(new Blob(['First name,Last name,Email,Department\r\n'],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='employee-import-template.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 function updateImportNameMode(){
  const full=mapForm.elements.nameMode.value==='full';
  for(const key of ['first','last','full','nameStyle']){
   const control=mapForm.elements[key];control.disabled=full?['first','last'].includes(key):['full','nameStyle'].includes(key);
   control.closest('label').hidden=control.disabled;
  }
 }
 mapForm.onchange=()=>{if(importCommit)return;importVersion++;clearImportPreview();updateImportNameMode();importStatus('Mapping changed. Preview the mapped contacts again.');};
 function resetImport(){importVersion++;clearImportMapping();importForm.reset();get('liveImportRead').disabled=false;importStatus('');}
 function sourceChanged(){importVersion++;clearImportMapping();get('liveImportRead').disabled=false;importStatus('');}
 importForm.elements.file.addEventListener('change',sourceChanged);
 importForm.elements.paste.addEventListener('input',sourceChanged);
 get('liveImportClear').onclick=()=>{resetImport();importForm.elements.file.focus();};
 importForm.onsubmit=async e=>{e.preventDefault();if(importCommit)return;
  if(!active||directory.hidden||get('live-panel-people').hidden||!get('liveImportDetails').open)return;
  const version=++importVersion,epoch=routeEpoch, file=importForm.elements.file.files[0],paste=importForm.elements.paste.value;
  const current=()=>version===importVersion&&epoch===routeEpoch&&active&&!directory.hidden&&!get('live-panel-people').hidden&&get('liveImportDetails').open;
  clearImportMapping();
  if(file&&paste.trim()){importStatus('Choose either a file or pasted data, not both.');return;}
  get('liveImportRead').disabled=true;importStatus('Reading data on this device…');
  let rows;
  try{rows=file?await contactImportParser.parseFile(file):contactImportParser.parseText(paste);}
  catch(error){if(current()){importStatus(error.message);get('liveImportRead').disabled=false;}return;}
  if(!current())return;
  importForm.reset();get('liveImportRead').disabled=false;sourceRows=rows;
  const suggested=contactImportMapping.suggest(rows[0]);
  const fields=[['first','First name'],['last','Last name'],['full','Full name'],['nameStyle','Full-name format'],['email','Email (optional)'],['department','Department (optional)']];
  get('liveImportFields').replaceChildren(...fields.map(([key,title])=>{
   const label=document.createElement('label'),select=document.createElement('select');label.textContent=title;select.name=key;
   if(key==='nameStyle'){
    select.add(new Option('Choose a format',''));select.add(new Option('First name Last name (two words)','first-last'));select.add(new Option('Last name, First name (comma separated)','last-comma-first'));select.add(new Option('Enter each name manually','manual'));
   }else{
    select.add(new Option('Not mapped',''));
    rows[0].forEach((header,index)=>select.add(new Option('Column '+(index+1)+(header?' — '+header.slice(0,120):''),String(index))));
    select.value=suggested.columns[key];
   }
   label.append(select);return label;
  }));
  mapForm.elements.nameMode.value=suggested.mode;updateImportNameMode();
  get('liveImportMappingHint').textContent=suggested.ambiguous.length?'Multiple possible matches for '+suggested.ambiguous.join(', ')+'. Choose the intended columns. Unmapped columns are not imported.':'Check the suggested columns. Unmapped columns are not imported.';
  mapForm.hidden=false;importStatus((rows.length-1)+' employee rows read locally. Map the four approved fields.');
  if(document.activeElement===document.body||document.activeElement===get('liveImportRead'))get('liveImportMapHeading').focus();
 };
 mapForm.onsubmit=e=>{e.preventDefault();if(importCommit)return;clearImportPreview();
  if(!sourceRows.length)return;
  const mapping=Object.fromEntries([...keys,'full'].map(k=>[k,mapForm.elements[k].value]));
  mapping.mode=mapForm.elements.nameMode.value;mapping.style=mapForm.elements.nameStyle.value;
  let projected;
  try{projected=contactImportMapping.project(sourceRows,mapping);}catch(error){importStatus(error.message);return;}
  previewRows=projected.map(row=>row.contact);
  get('liveImportReviewHint').textContent=mapping.mode==='full'?'Review the original full name and both resulting name fields for every selected contact. Correct ambiguous names before including them.':'Review the mapped fields and select the contacts to import.';
  get('liveImportPreview').replaceChildren(...projected.map(({contact:row,originalName,reviewName,manualName},i)=>{
   const group=document.createElement('fieldset'),legend=document.createElement('legend'),check=document.createElement('input');check.type='checkbox';check.name='include';check.value=String(i);legend.textContent='Row '+(i+1);group.append(legend);
   if(reviewName){
    const original=document.createElement('p');original.className='live-import-original';
    original.textContent='Source full name: '+(originalName?originalName.slice(0,200)+(originalName.length>200?'… (truncated)':''):'(blank)');group.append(original);
    if(manualName){const notice=document.createElement('p');notice.className='live-muted';notice.textContent='Enter first and last name manually; this source name cannot be split using the chosen format.';group.append(notice);}
   }
   const fields=document.createElement('div');fields.className='ed-fields';
   const error=document.createElement('p');error.className='live-import-errors';error.id='liveImportErrors'+i;
   const classification=document.createElement('p');classification.className='live-import-classification';
   function updateEligibility(){const validation=validateImportContact(row);check.disabled=!validation.valid;if(check.disabled)check.checked=false;
    error.textContent=Object.values(validation.errors).join(' ');error.hidden=validation.valid;
    for(const input of fields.querySelectorAll('input')){if(validation.errors[input.dataset.importField]){input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',error.id);}else{input.removeAttribute('aria-invalid');input.removeAttribute('aria-describedby');}}
   }
   for(const [k,title] of [['first','First name'],['last','Last name'],['email','Email (optional)'],['department','Department (optional)']]){
    const l=document.createElement('label'),input=document.createElement('input');l.textContent=title;
    // Native single-line inputs drop newlines. Present an editable space for
    // each control character but retain the original invalid value in row
    // until the employer explicitly corrects it. Bounds are checked on the
    // whole edited value, not silently truncated by a maxlength attribute.
    input.value=row[k].replace(/[\u0000-\u001f\u007f]/g,' ');input.dataset.importField=k;
    input.oninput=()=>{row[k]=input.value;check.checked=false;invalidateImportReview();updateEligibility();importValidationSummary();};
    l.append(input);fields.append(l);
   }
   group.append(fields,error,classification);
   const label=document.createElement('label');label.className='live-import-include';label.append(check,reviewName?' Confirm reviewed name and include contact':' Include contact');group.append(label);check.onchange=()=>{invalidateImportReview();importValidationSummary();};updateEligibility();return group;
  }));confirmForm.hidden=false;importValidationSummary();importStatus('Review and select employees to check against your directory.');get('liveImportConfirmHeading').focus();
 };
 const selectedImportRows=()=>[...confirmForm.querySelectorAll('[name=include]:checked:not(:disabled)')].map(c=>({index:Number(c.value),...validateImportContact(previewRows[Number(c.value)])}));
 function updateImportCommit(){
  if(importCommit)return;get('liveImportCommit').disabled=!importReview||!importReview.additions||(importReview.same&&!confirmForm.elements.allowSameNames.checked)||(importReview.departments&&!confirmForm.elements.allowNewDepartments.checked);
 }
 confirmForm.elements.allowSameNames.onchange=updateImportCommit;confirmForm.elements.allowNewDepartments.onchange=updateImportCommit;
 get('liveImportCheck').onclick=async()=>{
  if(importCommit)return;invalidateImportReview();const chosen=selectedImportRows();
  if(!chosen.length||chosen.some(row=>!row.valid)){importStatus('Select at least one valid, reviewed contact.');return;}
  const items=chosen.map(row=>row.contact);
  if(new TextEncoder().encode(JSON.stringify({items,options:{allowSameNames:true,allowNewDepartments:true}})).length>250000){importStatus('Selected contacts exceed the request size. Check a smaller selection.');return;}
  const version=importReviewVersion,epoch=routeEpoch;
  const current=()=>version===importReviewVersion&&epoch===routeEpoch&&active&&!confirmForm.hidden;
  get('liveImportCheck').disabled=true;importStatus('Checking selected employees against your directory…');
  try{
   const result=await request('contacts/import-preview',{items});
   if(!current())return;
   const kinds=['new','same_name','duplicate','possible_update','batch_duplicate'];
   if(!Array.isArray(result.rows)||result.rows.length!==items.length||result.rows.some(r=>!r||!kinds.includes(r.kind)||typeof r.newDepartment!=='boolean'))throw Error('Invalid directory review');
   const hasAdditions=result.rows.some(r=>r.kind==='new'||r.kind==='same_name');
   if(hasAdditions?typeof result.reviewId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(result.reviewId):result.reviewId!==null)throw Error('Invalid review identifier');
   const labels={new:'New contact',same_name:'Same name — confirm separate person',duplicate:'Already in directory — will be skipped',possible_update:'Existing contact has a different department — will be skipped; edit the directory contact separately',batch_duplicate:'Repeated in selection — will be skipped'};
   let additions=0,same=0,departments=0,duplicates=0;const additionsOnly=[];
   result.rows.forEach((r,i)=>{
    const add=['new','same_name'].includes(r.kind);if(add){additions++;additionsOnly.push(items[i]);}else duplicates++;
    if(r.kind==='same_name')same++;if(add&&r.newDepartment)departments++;
    get('liveImportPreview').children[chosen[i].index].querySelector('.live-import-classification').textContent=labels[r.kind]+(add&&r.newDepartment?' · New department: '+items[i].department:'');
   });
   importReview={reviewId:result.reviewId,items:additionsOnly,additions,same,departments,duplicates};
   get('liveImportSameNames').hidden=!same;get('liveImportNewDepartments').hidden=!departments;get('liveImportDirectoryReview').hidden=false;
   get('liveImportDirectoryResult').textContent=additions+' potential additions · '+duplicates+' duplicates or existing contacts to skip · '+same+' same-name reviews · '+departments+' rows with new departments. The review expires after 15 minutes. The directory is checked again when importing.';
   updateImportCommit();importStatus(additions?'Directory check complete. Review the results before importing.':'No new contacts to import. Existing and repeated contacts were excluded.');
   if(document.activeElement===document.body||document.activeElement===get('liveImportCheck'))get('liveImportDirectoryHeading').focus();
  }catch(error){if(current()){if(error.status===401)failure(error);else importStatus('Unable to check the directory. No contacts imported. Try again.');}}
  finally{if(current())get('liveImportCheck').disabled=false;}
 };
 importCloseButton.onclick=()=>{
  if(!importCommit||importCommit.saving||!confirm('Close this unconfirmed import? Closing does not cancel a submitted import. Check the directory before importing again.'))return;
  resetImport();search.reset();offset=0;
  status('Import result was not confirmed. Check the directory before starting another import.');
  run(async()=>{try{await list();}catch(error){if(error.status===401)failure(error);else status('Import result was not confirmed and the directory could not be refreshed. Refresh the employee list before importing again.');}});
 };
 confirmForm.onsubmit=e=>{e.preventDefault();run(async()=>{
  if(importCommit?.saving)return;
  if(!importCommit){
   if(!importReview||importCommitButton.disabled){importStatus('Check the selected contacts and complete the required confirmations first.');return;}
   const {reviewId,items,additions,duplicates}=importReview;
   const payload=Object.freeze({reviewId,items:Object.freeze(items.map(item=>Object.freeze({...item}))),options:Object.freeze({allowSameNames:confirmForm.elements.allowSameNames.checked,allowNewDepartments:confirmForm.elements.allowNewDepartments.checked})});
   importCommit={payload,additions,duplicates,saving:false,uncertain:false};freezeImportControls();
  }
  const current=importCommit,epoch=routeEpoch;
  current.saving=true;importCloseButton.disabled=true;importCommitButton.disabled=true;importReceiptStatus('Saving the reviewed employees…');
  try{
   const result=await request('contacts/import',current.payload);
   if(!result||result.reviewId!==current.payload.reviewId||result.added!==current.additions||result.duplicates!==current.duplicates)throw Error('Unconfirmed import receipt');
   if(epoch!==routeEpoch||!active)return;
   if(importCommit===current){resetImport();search.reset();offset=0;get('live-heading-people').focus();}
   const message=result.added+' added; '+result.duplicates+' duplicate'+(result.duplicates===1?' or existing contact':'s or existing contacts')+' skipped.';
   status(message,true);
   try{await list();}catch(error){if(error.status===401)failure(error);else if(epoch===routeEpoch)status(message+' The directory could not be refreshed. Refresh the employee list.');}
  }catch(error){
   if(epoch!==routeEpoch||!active||importCommit!==current)return;
   if(error.status===401){failure(error);return;}
   if([400,403,409,413].includes(error.status)){
    const prior=current.uncertain;
    invalidateImportReview();importStatus('The import review expired, changed or was rejected. No new contacts were committed by this attempt. '+(prior?'An earlier unconfirmed attempt may have saved contacts. Check Employees before reviewing or importing again.':'Check the directory and review again.'));get('liveImportCheck').focus();return;
   }
   current.uncertain=true;importReceiptStatus('Import not confirmed. Retry the same reviewed batch; it cannot be saved twice. If you close this review or leave Employees, check the directory before starting another import.');
   importCommitButton.textContent='Retry import';importCommitButton.disabled=false;importCloseButton.hidden=false;importCloseButton.disabled=false;
  }finally{if(importCommit===current)current.saving=false;}
 });};
 let departmentVersion=0;
 async function loadDepartments(){const version=++departmentVersion,epoch=routeEpoch;departmentForm.hidden=true;get('liveDepartmentStatus').textContent='Loading departments…';try{const result=await directoryChoices();if(version!==departmentVersion||epoch!==routeEpoch)return;const select=departmentForm.elements.previous;select.replaceChildren(new Option('Select a department',''),...result.departments.map(name=>new Option(name,name)));departmentForm.hidden=!result.departments.length;get('liveDepartmentStatus').textContent=result.departments.length?'':'No departments yet. Add a department to an employee contact first.';}catch(error){if(version===departmentVersion&&epoch===routeEpoch){get('liveDepartmentStatus').textContent='Unable to load departments. Reopen Settings to retry.';failure(error);}}}
 departmentForm.onsubmit=e=>{e.preventDefault();run(async()=>{
  const previous=departmentForm.elements.previous.value.trim(),next=departmentForm.elements.next.value.trim();
  if(!previous||!next||previous===next)return;if(!confirm('Rename department '+previous+' for all matching employees?'))return;
  const result=await request('contacts/department',{previous,next});departmentForm.reset();clear();offset=0;await list();await loadDepartments();status(result.updated+' employees updated.',true);
 });};

 get('liveRemoveDepartment').onclick=()=>run(async()=>{const previous=departmentForm.elements.previous.value.trim();if(!previous||!confirm('Remove department '+previous+' from all matching employees? Employees and training records will remain.'))return;const result=await request('contacts/department',{previous,next:''});departmentForm.reset();clear();offset=0;await list();await loadDepartments();status(result.updated+' employees updated.',true);});

 // Bulk assignment is a memory-only snapshot of the exact displayed selection.
 // A lost/uncertain response can be retried with the same immutable request keys.
 const bulk=get('liveBulkEnrollment'),bulkForm=get('liveBulkForm'),bulkReview=get('liveBulkReview');
 let bulkTarget=null,bulkDraft=null,bulkPayload=null,bulkEpoch=0,bulkSaving=false,bulkSubmitted=false;
 const bulkVisible=()=>active&&!directory.hidden&&!get('live-panel-assign').hidden&&!bulk.hidden;
 function resetBulk(){
  bulkEpoch++;bulkTarget=null;bulkDraft=null;bulkPayload=null;bulkSaving=false;bulkSubmitted=false;
  bulk.hidden=true;bulkForm.hidden=false;bulkForm.reset();get('liveBulkRows').replaceChildren();
  bulkReview.hidden=true;get('liveBulkResult').hidden=true;get('liveBulkStatus').textContent='';
  get('liveBulkConfirm').disabled=false;get('liveBulkConfirm').textContent='Prepare enrollment requests';get('liveBulkEdit').disabled=false;
  get('liveBulkContacts').disabled=false;get('liveBulkCourse').disabled=false;get('liveBulkReviewButton').hidden=false;
  get('liveSingleEnrollmentIntro').hidden=false;get('liveEnrollment').hidden=false;
 }
 function startBulk(targets){
  resetBulk();clearIndividualDraft();get('liveSingleEnrollmentIntro').hidden=true;get('liveEnrollment').hidden=true;
  get('liveBulkCount').textContent=targets.length+' selected '+(targets.length===1?'employee':'employees')+'. Only these displayed employees are included.';
  bulkDraft=targets.map((c,index)=>{
   const item=overviewElement('div','live-bulk-row'),identity=overviewElement('div'),delivery=overviewElement('div'),name=c.first_name+' '+c.last_name;
   identity.append(overviewElement('h4','',name),overviewElement('p','live-muted',[c.department,c.location].filter(Boolean).join(' · ')||'No department or location'));
   let emailInput=null,saveInput=null;
   if(c.email){
    delivery.append(overviewElement('p','live-muted','Saved delivery email'),overviewElement('p','',c.email));
   }else{
    const label=overviewElement('label','','Delivery email for '+name);
    emailInput=document.createElement('input');emailInput.type='email';emailInput.required=true;emailInput.maxLength=254;emailInput.autocomplete='off';emailInput.name='delivery-'+index;
    label.append(emailInput);
    const save=overviewElement('label','live-bulk-save');saveInput=document.createElement('input');saveInput.type='checkbox';saveInput.name='save-'+index;
    save.append(saveInput,document.createTextNode('Save this email to '+name+'’s contact'));delivery.append(label,save);
   }
   item.append(identity,delivery);get('liveBulkRows').append(item);
   return {contact:c,emailInput,saveInput};
  });
  bulk.hidden=false;
 }
 function lockBulk(locked){
  get('liveBulkContacts').disabled=locked;get('liveBulkCourse').disabled=locked;
  get('liveBulkReviewButton').hidden=locked;
 }
 bulkForm.onsubmit=event=>{
  event.preventDefault();if(!bulkVisible()||!bulkDraft||bulkSubmitted||bulkSaving||!bulkForm.reportValidity())return;
  const targets=bulkDraft.map(({contact:c,emailInput,saveInput})=>({id:c.id,version:c.version,requestKey:crypto.randomUUID(),first:c.first_name,last:c.last_name,email:(emailInput?emailInput.value:c.email).trim(),saveEmail:Boolean(saveInput?.checked)}));
  const identities=targets.map(t=>JSON.stringify([t.first.toLowerCase(),t.last.toLowerCase(),t.email.toLowerCase()]));
  if(new Set(identities).size!==targets.length){get('liveBulkStatus').textContent='Two selected contacts have the same name and delivery email. Review these contacts individually before preparing requests.';return;}
  const course=bulkForm.elements.course.value;
  bulkPayload={course,targets};lockBulk(true);
  get('liveBulkSummary').textContent=targets.length+' enrollment '+(targets.length===1?'request':'requests')+' for '+courseNames[course]+'. '+targets.filter(t=>t.saveEmail).length+' missing '+(targets.filter(t=>t.saveEmail).length===1?'email will':'emails will')+' be saved to selected contacts.';
  get('liveBulkStatus').textContent='';bulkReview.hidden=false;get('liveBulkReviewHeading').focus();
 };
 get('liveBulkEdit').onclick=()=>{
  if(bulkSubmitted||bulkSaving||!bulkVisible())return;
  bulkPayload=null;bulkReview.hidden=true;lockBulk(false);get('liveBulkReviewButton').focus();
 };
 get('liveBulkConfirm').onclick=async()=>{
  if(!bulkPayload||bulkSaving||!bulkVisible())return;
  const payload=bulkPayload,epoch=bulkEpoch,confirmButton=get('liveBulkConfirm'),message=get('liveBulkStatus');
  bulkSaving=true;bulkSubmitted=true;confirmButton.disabled=true;get('liveBulkEdit').disabled=true;
  message.textContent='Preparing enrollment requests…';
  try{
   const result=await request('enrollment/bulk',payload);
   if(epoch!==bulkEpoch||!bulkVisible())return;
   const receipt=result?.requests,keys=new Set(payload.targets.map(t=>t.requestKey));
   if(result.paymentRequired!==true||!Array.isArray(receipt)||receipt.length!==keys.size||receipt.some(r=>typeof r?.id!=='string'||!r.id||!keys.delete(r.requestKey))||new Set(receipt.map(r=>r.id)).size!==receipt.length)throw Error('Unconfirmed bulk receipt');
   bulkPayload=null;bulkDraft=null;bulkForm.hidden=true;bulkReview.hidden=true;get('liveBulkRows').replaceChildren();
   get('liveBulkResultText').textContent=receipt.length+' enrollment '+(receipt.length===1?'request was':'requests were')+(window.__HAZMAT_PAYMENTS_LIVE__?' prepared. Open Purchase history to pay.':' prepared. No payment or invitation was issued.');
   message.textContent='';get('liveBulkResult').hidden=false;get('liveBulkResultHeading').focus();
   try{await list();}catch(error){if(error.status===401)failure(error);else if(epoch===bulkEpoch)message.textContent='Requests prepared, but the directory could not be refreshed. Reopen the workspace to refresh it.';}
  }catch(error){
   if(epoch!==bulkEpoch||!bulkVisible())return;
   if(error.status===401){failure(error);return;}
   if(error.status===409||error.status===400){
    message.textContent=error.code==='ENROLLMENT_CONFLICT'?'An enrollment request already exists for a selected employee and course. No new requests were created by this batch. Review the training matrix and reselect employees.':error.status===409?'A selected contact or request changed or conflicts with another record. No new requests were created by this batch. Return to Employees and review the selection.':'The selected enrollment details were rejected. Return to Employees and review the selection.';
    confirmButton.disabled=true;
   }else{
    message.textContent='Preparation not confirmed. Retry the same requests; do not submit a new batch until you review the training matrix.';
    confirmButton.textContent='Retry enrollment requests';confirmButton.disabled=false;
   }
  }finally{if(epoch===bulkEpoch)bulkSaving=false;}
 };
 const enrollment=get('liveEnrollment'),suggestions=get('liveSuggestions'),review=get('liveEnrollmentReview');
 const resolutionSelect=get('liveEnrollmentResolution'),confirmEnrollment=get('liveEnrollmentConfirm'),closeEnrollment=get('liveEnrollmentClose');
 const nameFields=[enrollment.elements.first,enrollment.elements.last];
 let suggestionTimer,suggestionVersion=0,suggestionField=null,suggestionRows=[],activeSuggestion=-1,autofilled=null;
 let enrollmentVersion=0,pendingEnrollment=null;
 const individualVisible=()=>active&&!directory.hidden&&!get('live-panel-assign').hidden&&!enrollment.hidden;
 function clearSuggestions(){
  clearTimeout(suggestionTimer);suggestionVersion++;suggestionField=null;suggestionRows=[];activeSuggestion=-1;
  suggestions.replaceChildren();suggestions.hidden=true;get('liveSuggestionStatus').textContent='';
  for(const input of nameFields){input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');}
 }
 function lockIndividual(locked){
  for(const control of enrollment.querySelectorAll('fieldset,button[type=submit]'))control.disabled=locked;
 }
 function clearIndividualDraft(){clearSuggestions();invalidateEnrollment();enrollment.reset();autofilled=null;}
 function resetEnrollment(){clearIndividualDraft();get('liveEnrollmentDepartments').replaceChildren();}
 function invalidateEnrollment(){
  enrollmentVersion++;pendingEnrollment=null;review.hidden=true;get('liveEnrollmentSummary').textContent='';get('liveEnrollmentMatch').textContent='';get('liveEnrollmentStatus').textContent='';
  get('liveContactResolution').hidden=true;resolutionSelect.replaceChildren();resolutionSelect.disabled=false;confirmEnrollment.disabled=true;
  confirmEnrollment.textContent='Prepare enrollment request';closeEnrollment.disabled=false;closeEnrollment.textContent='Close review';lockIndividual(false);
 }
 const contactLabel=c=>c.first_name+' '+c.last_name+' — '+(c.email||'No email')+(c.department?' — '+c.department:'')+(c.location?' — '+c.location:'');
 const normalizedName=value=>value.trim().replace(/\s+/g,' ').toLowerCase();
 function selectSuggestion(index){
  const c=suggestionRows[index];
  if(!c||!individualVisible()||pendingEnrollment?.submitted)return;
  for(const [key,value] of Object.entries({first:c.first_name,last:c.last_name,email:c.email||'',department:c.department||''}))enrollment.elements[key].value=value;
  autofilled={first:normalizedName(c.first_name),last:normalizedName(c.last_name),email:c.email||'',department:c.department||''};
  clearSuggestions();invalidateEnrollment();enrollment.elements.email.focus();
 }
 function highlightSuggestion(index){
  if(!suggestionField||suggestions.hidden||!suggestionRows.length)return;
  activeSuggestion=index;
  for(const [i,option] of [...suggestions.children].entries())option.setAttribute('aria-selected',String(i===index));
  const option=suggestions.children[index];
  suggestionField.setAttribute('aria-activedescendant',option.id);
  option.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 function findSuggestions(field,delay=250,direction=0){
  clearSuggestions();
  if(!individualVisible()||pendingEnrollment?.submitted||document.activeElement!==field)return;
  const first=enrollment.elements.first.value.trim(),last=enrollment.elements.last.value.trim(),version=suggestionVersion;
  if(!first&&!last)return;
  suggestionField=field;
  suggestionTimer=setTimeout(async()=>{
   try{
    const result=await request('contacts/suggest?'+new URLSearchParams({first,last}));
    if(version!==suggestionVersion||!individualVisible()||document.activeElement!==field)return;
    if(!Array.isArray(result.contacts)||result.contacts.length>12||result.contacts.some(c=>!c||typeof c.first_name!=='string'||typeof c.last_name!=='string'))throw Error('Invalid contact suggestions');
    suggestionRows=result.contacts;
    get('liveSuggestionStatus').textContent=suggestionRows.length?suggestionRows.length+' matching contacts. Use arrow keys and Enter to choose, or Escape to close.':'No matching contacts. You can enter a new employee.';
    suggestions.replaceChildren(...suggestionRows.map((c,i)=>{
     const option=overviewElement('div','',contactLabel(c));option.id='liveSuggestion-'+i;option.setAttribute('role','option');option.setAttribute('aria-selected','false');
     // Keep focus in the controlling input for pointer and touch selection.
     option.addEventListener('pointerdown',event=>event.preventDefault());
     option.onclick=()=>selectSuggestion(i);return option;
    }));
    if(suggestionRows.length){suggestions.hidden=false;field.setAttribute('aria-expanded','true');if(direction)highlightSuggestion(direction>0?0:suggestionRows.length-1);}
   }catch(error){if(version===suggestionVersion&&individualVisible()){clearSuggestions();if(error.status===401)failure(error);else get('liveSuggestionStatus').textContent='Contact suggestions unavailable. You can enter a new employee.';}}
  },delay);
 }
 for(const field of nameFields){
  field.oninput=event=>{
   if(pendingEnrollment?.submitted)return;
   invalidateEnrollment();
   if(autofilled&&(normalizedName(enrollment.elements.first.value)!==autofilled.first||normalizedName(enrollment.elements.last.value)!==autofilled.last)){
    // Do not transfer another employee's saved data to a changed identity.
    // Preserve addresses/departments deliberately typed by the employer.
    for(const key of ['email','department'])if(enrollment.elements[key].value===autofilled[key])enrollment.elements[key].value='';
    autofilled=null;
   }
   if(event.isComposing)clearSuggestions();else findSuggestions(field);
  };
  field.addEventListener('compositionend',()=>findSuggestions(field));
  field.onfocus=()=>findSuggestions(field);
  field.onblur=()=>{if(suggestionField===field)clearSuggestions();};
  field.onkeydown=event=>{
   if(event.isComposing)return;
   if(event.key==='Escape'){if(suggestionField===field){event.preventDefault();clearSuggestions();}return;}
   if(event.key==='ArrowDown'||event.key==='ArrowUp'){
    if(!enrollment.elements.first.value.trim()&&!enrollment.elements.last.value.trim())return;
    event.preventDefault();const direction=event.key==='ArrowDown'?1:-1;
    if(suggestions.hidden||suggestionField!==field){findSuggestions(field,0,direction);return;}
    const next=activeSuggestion<0?(direction>0?0:suggestionRows.length-1):(activeSuggestion+direction+suggestionRows.length)%suggestionRows.length;
    highlightSuggestion(next);return;
   }
   if(event.key==='Enter'&&suggestionField===field&&!suggestions.hidden&&activeSuggestion>=0){event.preventDefault();selectSuggestion(activeSuggestion);}
  };
 }
 for(const key of ['email','department'])enrollment.elements[key].oninput=()=>{if(!pendingEnrollment?.submitted)invalidateEnrollment();};
 enrollment.elements.course.onchange=()=>{if(!pendingEnrollment?.submitted)invalidateEnrollment();};
 resolutionSelect.onchange=()=>{if(!pendingEnrollment?.submitted)confirmEnrollment.disabled=!resolutionSelect.value;};
 closeEnrollment.onclick=()=>{
  if(!pendingEnrollment||closeEnrollment.disabled)return;
  if(pendingEnrollment.submitted){
   if(!confirm('An enrollment request may already exist. Closing this review does not cancel it. Check the training matrix before starting another request. Close this review?'))return;
   clearIndividualDraft();
  }else invalidateEnrollment();
  status('');enrollment.querySelector('button[type=submit]').focus();
 };
 enrollment.onsubmit=e=>{e.preventDefault();if(pendingEnrollment?.submitted||!individualVisible())return;clearSuggestions();
  const data=Object.fromEntries(['first','last','email','department','course'].map(k=>[k,enrollment.elements[k].value.trim()]));
  if(!data.first||!data.last||!data.email){status('Enter a first name, last name and email.');return;}
  if(pendingEnrollment&&JSON.stringify(pendingEnrollment.data)===JSON.stringify(data)){get('liveReviewHeading').focus();return;}
  invalidateEnrollment();const version=enrollmentVersion;
  run(async()=>{
   const result=await request('contacts/enrollment-match',{first:data.first,last:data.last,email:data.email});
   if(version!==enrollmentVersion||!individualVisible())return;
   const {exact,matches}=result;
   pendingEnrollment={data,requestKey:crypto.randomUUID(),matches,exact,resolution:null,submitted:false};
   get('liveEnrollmentSummary').textContent=data.first+' '+data.last+' ('+data.email+')'+(data.department?' — '+data.department:'')+' — '+courseNames[data.course]+'. Payment is required before access.';
   if(exact){
    get('liveEnrollmentMatch').textContent='Matching contact found: '+contactLabel(exact)+'. This contact will be reused without changing its saved details.'+(data.department!==(exact.department||'')?' The entered department will not be saved; edit the employee contact to change it.':'');
    confirmEnrollment.disabled=false;
   }else{
    get('liveEnrollmentMatch').textContent=matches.length?'Contacts with the same name exist, but none has this email address. Choose how to proceed.':'No matching contact exists. Choose whether to save this employee.';
    resolutionSelect.replaceChildren(new Option('Choose an option',''),new Option('Save as new contact','save'),new Option('Continue without saving','skip'),...matches.map((c,i)=>new Option('Update existing: '+contactLabel(c),'update:'+i)));
    get('liveContactResolution').hidden=false;
   }
   status('');review.hidden=false;get('liveReviewHeading').focus();
  });
 };
 confirmEnrollment.onclick=()=>run(async()=>{
  if(!pendingEnrollment||!individualVisible())return;
  const current=pendingEnrollment;
  if(!current.resolution){
   if(current.exact)current.resolution={action:'reuse',id:current.exact.id,version:current.exact.version};
   else if(['save','skip'].includes(resolutionSelect.value))current.resolution={action:resolutionSelect.value};
   else if(resolutionSelect.value.startsWith('update:')){
    const contact=current.matches[Number(resolutionSelect.value.slice(7))];
    if(!contact)return;
    current.resolution={action:'update',id:contact.id,version:contact.version};
   }else return;
  }
  current.submitted=true;clearSuggestions();lockIndividual(true);confirmEnrollment.disabled=true;resolutionSelect.disabled=true;closeEnrollment.disabled=true;get('liveEnrollmentStatus').textContent='Preparing enrollment request…';
  try{
   const result=await request('enrollment',{...current.data,requestKey:current.requestKey,resolution:current.resolution});
   if(result?.paymentRequired!==true||typeof result.id!=='string'||!result.id)throw Error('Unexpected enrollment state');
   if(pendingEnrollment===current){
    clearIndividualDraft();
   }
   status(window.__HAZMAT_PAYMENTS_LIVE__?'Enrollment prepared. Open Purchase history to pay when checkout is available.':'Enrollment request prepared. No payment, course access or invitation has been issued.');
   try{await list();}catch(error){if(error.status===401)failure(error);else status('Enrollment request prepared, but the directory could not be refreshed. Reopen the workspace to refresh it.');}
  }catch(error){
   if(pendingEnrollment===current){
    if(error.status===401){failure(error);return;}
    if(error.status===409||error.status===400){invalidateEnrollment();status(error.code==='ENROLLMENT_CONFLICT'?'An enrollment request already exists for this employee and course. No new request was created.':error.status===409?'The matching contact or request changed. Review the enrollment again before submitting.':'Enrollment details were rejected. Review them before trying again.');if(individualVisible())enrollment.querySelector('button[type=submit]').focus();}
    else {confirmEnrollment.disabled=false;confirmEnrollment.textContent='Retry enrollment request';closeEnrollment.disabled=false;closeEnrollment.textContent='Close unconfirmed review';get('liveEnrollmentStatus').textContent='Preparation not confirmed. Retry the same request or check the training matrix before closing this review.';}
   }else throw error;
  }
 });
 return {open,hide};
})();



