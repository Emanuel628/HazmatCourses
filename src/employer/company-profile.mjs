import {createHash} from 'node:crypto';
const fail=code=>Object.assign(Error(code),{code});
const version=v=>typeof v==='string'&&/^[1-9][0-9]{0,17}$/.test(v);
export function companyProfileInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||!Object.hasOwn(input,'company')||!Object.hasOwn(input,'version')||
  !version(input.version)||typeof input.company!=='string'||/[\u0000-\u001f\u007f]/.test(input.company))throw fail('INVALID_PROFILE');
 const company=input.company.trim().replace(/\s+/gu,' ');
 if(!company||[...company].length>120)throw fail('INVALID_PROFILE');
 return {company,version:input.version};
}
export function companyProfileService(scoped){
 async function getCompanyProfile(token){
  return scoped(token,async(c,e,_audit,_recent,actor)=>{
   const result=await c.query(`SELECT e.name AS company,e.profile_version::text AS version,a.email
    FROM employers e JOIN employer_owners o ON o.employer_id=e.id JOIN accounts a ON a.id=o.account_id
    WHERE e.id=$1 AND a.id=$2 AND (a.verified_at IS NOT NULL OR a.password_login_enabled)`,[e,actor]);
   if(result.rowCount!==1)throw fail('UNAUTHENTICATED');
   return result.rows[0];
  },false);
 }
 async function updateCompanyProfile(token,input){
  const data=companyProfileInput(input);
  return scoped(token,async(c,_e,_audit,recent)=>{
   if(recent!==true)throw fail('REAUTH_REQUIRED');
   const result=await c.query('SELECT outcome,company,version FROM public.update_employer_company_profile($1,$2::bigint,$3)',
    [createHash('sha256').update(token).digest(),data.version,data.company]);
   if(result.rowCount!==1)throw Error('Profile response unavailable');
   const row=result.rows[0];
   if(row.outcome!=='ok'){
    if(['INVALID_PROFILE','UNAUTHENTICATED','REAUTH_REQUIRED','PROFILE_CONFLICT'].includes(row.outcome))throw fail(row.outcome);
    throw Error('Profile response unavailable');
   }
   if(row.company!==data.company||!version(row.version))throw Error('Profile response unavailable');
   return {company:row.company,version:row.version};
  });
 }
 async function contactDeletionPreview(token){
  return scoped(token,async(c,e)=>{
   const {rows:[row]}=await c.query('SELECT count(*) AS count FROM employee_contacts WHERE employer_id=$1',[e]);
   const count=Number(row.count);
   if(!Number.isSafeInteger(count)||count<0)throw Error('Contact count unavailable');
   return {count};
  },false);
 }
 return {getCompanyProfile,updateCompanyProfile,contactDeletionPreview};
}
