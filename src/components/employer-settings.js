// Authenticated, memory-only settings and explicitly confirmed data management.
const employerAccountSettings=({get,request,visible,unauthorized,onCompany,onDirectoryChanged,sessionEpoch})=>{
 const profile=get('liveCompanyProfile'),profileStatus=get('liveCompanyProfileStatus'),email=get('liveCompanyEmail'),
  refresh=get('liveCompanyRefresh'),save=get('liveCompanySave'),companyField=profile.elements.company,profilePassword=profile.elements.password;
 const data=get('liveDataManagement'),deleteForm=get('liveEmployerDeleteAll'),deleteStatus=get('liveDeleteStatus'),countLine=get('liveDeleteCount'),
  countButton=get('liveDeleteRefresh'),deleteButton=get('liveDeleteConfirm'),confirmation=deleteForm.elements.confirmation,deletePassword=deleteForm.elements.password;
 const version=v=>typeof v==='string'&&/^[1-9][0-9]{0,17}$/.test(v);
 const str=(v,n)=>typeof v==='string'&&v.trim().length>0&&[...v].length<=n&&!/[\u0000-\u001f\u007f]/.test(v);
 const normalized=()=>companyField.value.trim().replace(/\s+/gu,' ');
 let profileEpoch=0,original=null,profileBusy=false,deleteEpoch=0,expectedCount=null,deleteBusy=false,deleteInFlight=false;
 function syncProfile(){
  const editable=!!original&&!profileBusy;
  companyField.disabled=!editable;profilePassword.disabled=!editable;refresh.disabled=profileBusy;
  save.disabled=!editable||!str(normalized(),120)||normalized()===original.company||!profilePassword.value;
 }
 function clearProfile(){
  profileEpoch++;original=null;profileBusy=false;profile.reset();profile.hidden=true;email.textContent='';profileStatus.textContent='';syncProfile();
 }
 function applyProfile(value){
  original={company:value.company,version:value.version,email:value.email};companyField.value=value.company;profilePassword.value='';email.textContent=value.email;
  profile.hidden=false;onCompany(value.company);syncProfile();
 }
 async function loadProfile(message=''){
  if(!visible())return;clearProfile();const current=profileEpoch;
  profileBusy=true;syncProfile();profileStatus.textContent='Loading company profile…';
  try{
   const value=await request('profile');if(!visible()||current!==profileEpoch)return;
   if(!value||!str(value.company,120)||!str(value.email,254)||!version(value.version))throw Error('Invalid profile');
   applyProfile(value);profileStatus.textContent=message;
  }catch(error){
   if(!visible()||current!==profileEpoch)return;
   if(error.status===401){unauthorized(error);return;}
   profileStatus.textContent='Company profile unavailable. Refresh to try again.';
  }finally{if(current===profileEpoch){profileBusy=false;syncProfile();}}
 }
 profile.addEventListener('input',syncProfile);
 refresh.onclick=()=>loadProfile();
 profile.onsubmit=async event=>{
  event.preventDefault();
  if(!visible()||save.disabled||!original)return;
  const current=profileEpoch,value=normalized(),prior={...original},password=profilePassword.value;
  profilePassword.value='';profileBusy=true;syncProfile();profileStatus.textContent='Verifying password…';
  const live=()=>visible()&&current===profileEpoch;let submitted=false;
  try{
   const auth=await request('reauthenticate',{password});if(!live())return;
   if(auth?.authenticated!==true){profileStatus.textContent='Password verification failed. Company name was not changed.';return;}
   profileStatus.textContent='Saving company profile…';submitted=true;
   const receipt=await request('profile',{company:value,version:prior.version});
   if(!receipt||receipt.company!==value||!version(receipt.version)||BigInt(receipt.version)!==BigInt(prior.version)+1n)throw Error('Invalid save response');
   if(!live()){onCompany(receipt.company);return;}
   applyProfile({...receipt,email:prior.email});profileStatus.textContent='Company profile saved.';
  }catch(error){
   if(!live())return;
   if(error.status===401){unauthorized(error);return;}
   if(!submitted){profileStatus.textContent='Password verification was not confirmed. No profile change was requested.';return;}
   await loadProfile(error.status===409?'Company profile changed. Review the current values before saving again.':'Save result was not confirmed. Review the current profile before retrying.');
  }finally{if(current===profileEpoch){profileBusy=false;syncProfile();}}
 };
 function syncDeletion(){
  const ready=Number.isSafeInteger(expectedCount)&&expectedCount>0&&!deleteBusy&&!deleteInFlight;
  deleteForm.hidden=!(Number.isSafeInteger(expectedCount)&&expectedCount>0);countButton.disabled=deleteBusy||deleteInFlight;
  confirmation.disabled=!ready;deletePassword.disabled=!ready;deleteButton.disabled=!ready||confirmation.value!=='DELETE'||!deletePassword.value;
 }
 function clearDeletion(){
  deleteEpoch++;expectedCount=null;deleteBusy=false;deleteForm.reset();deleteForm.hidden=true;deleteStatus.textContent='';countLine.textContent='';syncDeletion();
 }
 async function loadDeletionPreview(message=''){
  if(!visible()||!data.open||deleteInFlight)return;
  clearDeletion();const current=deleteEpoch;
  deleteBusy=true;syncDeletion();deleteStatus.textContent='Counting employee directory entries…';
  try{
   const result=await request('contact-deletion-preview');if(!visible()||!data.open||current!==deleteEpoch)return;
   if(!result||!Number.isSafeInteger(result.count)||result.count<0)throw Error('Invalid contact count');
   expectedCount=result.count;
   const countText=result.count===0?'No employees to remove from the directory.':new Intl.NumberFormat().format(result.count)+' '+(result.count===1?'employee entry':'employee entries')+' will be removed from the directory.';
   countLine.textContent=countText;deleteStatus.textContent=message;
  }catch(error){
   if(!visible()||!data.open||current!==deleteEpoch)return;
   if(error.status===401){unauthorized(error);return;}
   deleteStatus.textContent=(message?message+' ':'')+'Contact count unavailable. No deletion can be requested. Refresh count to try again.';
  }finally{if(current===deleteEpoch){deleteBusy=false;syncDeletion();}}
 }
 data.addEventListener('toggle',()=>{
  if(!data.open){clearDeletion();return;}
  if(visible())loadDeletionPreview();
 });
 countButton.onclick=()=>loadDeletionPreview();
 deleteForm.addEventListener('input',syncDeletion);
 deleteForm.onsubmit=async event=>{
  event.preventDefault();if(!visible()||!data.open||deleteButton.disabled)return;
  const current=deleteEpoch,session=sessionEpoch(),count=expectedCount,password=deletePassword.value;
  deleteForm.reset();
  if(!confirm('Permanently delete all '+count+' employees from the directory? Training and purchase records will remain.')){syncDeletion();return;}
  deleteBusy=true;deleteInFlight=true;syncDeletion();deleteStatus.textContent='Verifying password…';
  const live=()=>visible()&&data.open&&current===deleteEpoch&&session===sessionEpoch();let sent=false,message='';
  try{
   const auth=await request('reauthenticate',{password});if(!live())return;
   if(auth?.authenticated!==true){deleteStatus.textContent='Password verification failed. No deletion was requested.';return;}
   sent=true;deleteStatus.textContent='Removing employees from the directory…';
   const result=await request('contacts/delete-all',{confirmation:'DELETE',expectedCount:count});
   if(!result||result.deleted!==count)throw Error('Invalid deletion receipt');
   message=new Intl.NumberFormat().format(count)+' '+(count===1?'employee entry removed.':'employee entries removed.')+' Training and purchase records were retained.';
  }catch(error){
   if(error.status===401){if(session===sessionEpoch()&&visible())unauthorized(error);return;}
   if(!sent){if(live())deleteStatus.textContent='Password verification not confirmed. No deletion was requested.';return;}
   message=error.status===409?'The contact count changed. This deletion was rolled back; review the new count.':
    'Deletion result was not confirmed. Check the current count and directory before attempting another deletion.';
  }finally{
   if(sent&&session===sessionEpoch()){try{await onDirectoryChanged();}catch{/* A confirmed receipt is separate from a subsequent refresh. */}}
   deleteInFlight=false;
   if(live()){
    deleteBusy=false;
    if(sent)await loadDeletionPreview(message);else syncDeletion();
   }else if(visible()&&data.open)loadDeletionPreview();
  }
 };
 function reset(){clearProfile();clearDeletion();data.open=false;}
 return {load:()=>{clearDeletion();data.open=false;loadProfile();},reset};
};
