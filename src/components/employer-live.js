const liveEmployer=(()=>{
 const get=id=>document.getElementById(id), login=get('liveEmployerLogin'), directory=get('liveEmployerDirectory'), form=get('liveEmployerContact'), search=get('liveEmployerSearch');
 let generation=0,offset=0,editing=null,busy=false;
 const status=message=>get('liveEmployerStatus').textContent=message;
 function clear(){editing=null;form.reset();}
 function hide(){generation++;directory.hidden=true;login.hidden=true;get('liveEmployerRows').replaceChildren();get('liveEmployerCompany').textContent='';get('liveEmployerCount').textContent='';clear();search.reset();login.reset();offset=0;}
 async function request(path,data){
  const response=await fetch('/api/employer/'+path,{credentials:'same-origin',cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
  if(!response.ok)throw Object.assign(Error('Request failed'),{status:response.status});
  return response.json();
 }
 function failure(error){
  if(error.status===401){hide();login.hidden=false;status('Sign in to your employer account.');}
  else if(error.status===409)status('The record changed or already exists. Refresh and try again.');
  else if(error.status===429)status('Too many requests. Try again shortly.');
  else status('Employer service unavailable or request rejected. No success has been confirmed.');
 }
 async function list(){
  const current=++generation;
  const params=new URLSearchParams({search:search.elements.search.value,limit:'50',offset:String(offset)});
  const result=await request('contacts?'+params);
  if(current!==generation||directory.hidden)return;
  const table=document.createElement('table'),head=table.createTHead().insertRow();
  for(const name of ['First name','Last name','Email','Department','Location','Actions']){const th=document.createElement('th');th.scope='col';th.textContent=name;head.append(th);}
  const body=table.createTBody();
  for(const c of result.contacts){
   const row=body.insertRow();
   for(const field of ['first_name','last_name','email','department','location'])row.insertCell().textContent=c[field]||'—';
   const actions=row.insertCell(),edit=document.createElement('button'),remove=document.createElement('button');
   edit.textContent='Edit';remove.textContent='Delete';edit.type=remove.type='button';
   edit.onclick=()=>{editing=c;for(const [key,value] of Object.entries({first:c.first_name,last:c.last_name,email:c.email,department:c.department,location:c.location}))form.elements[key].value=value||'';form.elements.first.focus();};
   remove.onclick=()=>{if(confirm('Delete this reusable contact? Training records remain.'))run(async()=>{await request('contacts/delete',{targets:[{id:c.id,version:c.version}]});clear();offset=0;await list();status('Contact deleted.');});};
   actions.append(edit,remove);
  }
  get('liveEmployerRows').replaceChildren(table);
  get('liveEmployerCount').textContent=result.total+' contacts';
  get('liveEmployerPrevious').disabled=offset===0;get('liveEmployerNext').disabled=offset+50>=result.total;
 }
 async function run(work){if(busy)return;busy=true;try{await work();}catch(error){failure(error);}finally{busy=false;}}
 async function open(){hide();status('Checking employer session…');const current=generation;try{const session=await request('session');if(current!==generation)return;get('liveEmployerCompany').textContent=session.company;directory.hidden=false;await list();status('Signed in.');}catch(error){if(current===generation||!directory.hidden)failure(error);}}
 login.onsubmit=e=>{e.preventDefault();run(async()=>{const data={email:login.elements.email.value,password:login.elements.password.value};login.elements.password.value='';await request('login',data);await open();});};
 form.onsubmit=e=>{e.preventDefault();run(async()=>{const contact=Object.fromEntries(['first','last','email','department','location'].map(k=>[k,form.elements[k].value]));await request(editing?'contacts/update':'contacts',editing?{id:editing.id,version:editing.version,contact}:contact);clear();offset=0;await list();status('Contact saved.');});};
 search.onsubmit=e=>{e.preventDefault();run(async()=>{offset=0;await list();});};
 get('liveEmployerCancel').onclick=clear;
 get('liveEmployerPrevious').onclick=()=>run(async()=>{offset=Math.max(0,offset-50);await list();});
 get('liveEmployerNext').onclick=()=>run(async()=>{offset+=50;await list();});
 get('liveEmployerLogout').onclick=()=>run(async()=>{await request('logout',{});hide();location.hash='home';});
 return {open,hide};
})();
