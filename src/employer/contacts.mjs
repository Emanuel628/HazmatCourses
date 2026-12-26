import {createHash} from 'node:crypto';
import {normalizeEmail} from '../auth/accounts.mjs';
import {isCalendarDate,renewalPlanningJoin,renewalTodaySql} from './renewal-planning.mjs';
import {externalTrainingService,externalOverviewSql} from './external-training.mjs';
import {noticeStatusService} from './notice-status.mjs';
import {noticePreferenceService} from './notice-preferences.mjs';
import {bulkEnrollmentService} from './bulk-enrollment.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const fail=(code)=>Object.assign(new Error(code),{code});
const fields=['first','last','email','department','location'];
function clean(value,max,required=false){
 if(value==null&&!required)return null;
 if(typeof value!=='string'||/[\u0000-\u001f\u007f]/.test(value))throw fail('INVALID_CONTACT');
 const s=value.trim().replace(/\s+/g,' ');
 if([...s].length>max||(!s&&required))throw fail('INVALID_CONTACT');
 return s||null;
}
export function contactInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!fields.includes(k)))throw fail('INVALID_CONTACT');
 const email=clean(input.email,254);
 if(email&&!normalizeEmail(email))throw fail('INVALID_CONTACT');
 return [clean(input.first,80,true),clean(input.last,80,true),email?normalizeEmail(email):null,clean(input.department,80),clean(input.location,80)];
}
const columns='id,first_name,last_name,email,department,location,version';
export function contactService(pool){
 async function scoped(token,work,mutation=true){
  if(typeof token!=='string'||token.length!==64||!/^[a-f0-9]+$/.test(token))throw fail('UNAUTHENTICATED');
  const client=await pool.connect();let broken=false;
  try{
   await client.query('BEGIN');
   const auth=await client.query(`SELECT o.employer_id,s.account_id,(s.reauthenticated_at>now()-interval '5 minutes') AS recent_auth FROM sessions s JOIN accounts a ON a.id=s.account_id JOIN employer_owners o ON o.account_id=a.id WHERE s.token_hash=$1 AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes' AND a.verified_at IS NOT NULL FOR SHARE OF s`,[createHash('sha256').update(token).digest()]);
   if(auth.rowCount!==1)throw fail('UNAUTHENTICATED');
   const {employer_id,account_id}=auth.rows[0];
   await client.query("SELECT set_config('app.employer_id',$1,true)",[employer_id]);
   const audit=(event,count)=>client.query('INSERT INTO employer_audit_events(employer_id,actor_id,event_type,affected_count) VALUES ($1,$2,$3,$4)',[employer_id,account_id,event,count]);
   if(mutation)await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1::text,0))',[employer_id]);
   const result=await work(client,employer_id,audit,auth.rows[0].recent_auth,account_id);
   await client.query('COMMIT');return result;
  }catch(error){try{await client.query('ROLLBACK')}catch{broken=true}throw error;}
  finally{client.release(broken);}
 }
 async function list(token,{search='',department='',location='',limit=50,offset=0}={}){
  if(!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  const q=clean(search,160)||'',d=clean(department,80),l=clean(location,80);
  return scoped(token,async(c,e)=>{
   const where="employer_id=$1 AND ($2='' OR strpos(lower(first_name||' '||last_name||' '||coalesce(email,'')),lower($2))>0) AND ($3::text IS NULL OR department=$3) AND ($4::text IS NULL OR location=$4)";
   const params=[e,q,d,l];
   const result=await c.query('SELECT '+columns+',count(*) OVER() AS total FROM employee_contacts WHERE '+where+' ORDER BY lower(last_name),lower(first_name),id LIMIT $5 OFFSET $6',[...params,limit,offset]);
   const total=result.rows.length?Number(result.rows[0].total):Number((await c.query('SELECT count(*) AS total FROM employee_contacts WHERE '+where,params)).rows[0].total);
   return {total,contacts:result.rows.map(({total,...row})=>row)};
  },false);
 }
 async function departments(token){return scoped(token,async(c,e)=>{const result=await c.query('SELECT DISTINCT department FROM employee_contacts WHERE employer_id=$1 AND department IS NOT NULL ORDER BY department',[e]);const locations=await c.query('SELECT DISTINCT location FROM employee_contacts WHERE employer_id=$1 AND location IS NOT NULL ORDER BY location',[e]);return {departments:result.rows.map(row=>row.department),locations:locations.rows.map(row=>row.location)};},false);}
 // Overview reports access and independent verified platform evidence.
 // One statement gives a consistent, bounded snapshot without exposing email or payment data.
 async function overview(token){
  return scoped(token,async(c,e)=>{
   const result=await c.query(`WITH request_access AS (
    SELECT r.id,r.learner_first,r.learner_last,r.created_at,
     CASE WHEN r.course_key IN ('ground','air','sea') THEN r.course_key ELSE 'other' END AS course,
     CASE WHEN a.id IS NULL THEN 'unissued' WHEN a.revoked_at IS NOT NULL THEN 'revoked' ELSE 'granted' END AS access,
     CASE WHEN t.completed_at IS NOT NULL THEN 'completed' WHEN t.started_at IS NOT NULL THEN 'started' ELSE 'unknown' END AS learning,
     plan.due_on,renewal.state AS renewal_state,renewal.days_remaining
    FROM enrollment_requests r LEFT JOIN course_entitlements a
     ON a.employer_id=r.employer_id AND a.request_id=r.id
    LEFT JOIN platform_training_records t ON t.employer_id=a.employer_id AND t.entitlement_id=a.id
    ${renewalPlanningJoin}
    WHERE r.employer_id=$1
   ), course_counts AS (
    SELECT course,count(*) AS requests,count(*) FILTER (WHERE access='granted') AS granted,
     count(*) FILTER (WHERE access='unissued') AS unissued,count(*) FILTER (WHERE access='revoked') AS revoked
    FROM request_access GROUP BY course
   ), recent AS (
    SELECT * FROM request_access ORDER BY created_at DESC,id DESC LIMIT 5
   ), next_renewals AS (
    SELECT * FROM request_access WHERE due_on IS NOT NULL ORDER BY due_on,id LIMIT 5
   )
   SELECT (SELECT count(*) FROM employee_contacts WHERE employer_id=$1) AS contacts,
    coalesce((SELECT jsonb_agg(to_jsonb(course_counts) ORDER BY course) FROM course_counts),'[]'::jsonb) AS courses,
    (SELECT jsonb_build_object('started',count(*) FILTER (WHERE learning='started'),
     'completed',count(*) FILTER (WHERE learning='completed'),'unknown',count(*) FILTER (WHERE learning='unknown'))
     FROM request_access WHERE course IN ('ground','air','sea')) AS training,
    (SELECT jsonb_build_object('asOf',${renewalTodaySql},
     'past',count(*) FILTER (WHERE renewal_state='past'),'today',count(*) FILTER (WHERE renewal_state='today'),
     'future',count(*) FILTER (WHERE renewal_state='future'),'review',count(*) FILTER (WHERE renewal_state='review'),
     'next',coalesce((SELECT jsonb_agg(jsonb_build_object('employee',learner_first||' '||learner_last,
      'course',course,'dueOn',due_on,'state',renewal_state,'daysRemaining',days_remaining)
      ORDER BY due_on,id) FROM next_renewals),'[]'::jsonb))
     FROM request_access) AS renewals,
    ${externalOverviewSql} AS external,
    coalesce((SELECT jsonb_agg(jsonb_build_object('employee',learner_first||' '||learner_last,
      'course',course,'requestedAt',created_at,'access',access) ORDER BY created_at DESC,id DESC) FROM recent),'[]'::jsonb) AS recent`,[e]);
   const row=result.rows[0],metrics=['requests','granted','unissued','revoked'];
   const contacts=Number(row.contacts),totals={requests:0,granted:0,unissued:0,revoked:0};
   const counts=new Map(row.courses.map(item=>[item.course,item]));
   const courses=['ground','air','sea',...(counts.has('other')?['other']:[])].map(course=>{
    const item=counts.get(course)||{course,requests:0,granted:0,unissued:0,revoked:0};
    for(const key of metrics)totals[key]+=item[key];
    return item;
   });
   if(![contacts,...Object.values(totals)].every(n=>Number.isSafeInteger(n)&&n>=0)||totals.requests!==totals.granted+totals.unissued+totals.revoked)throw Error('Invalid overview counts');
   const training=row.training;
   if(!training||!['started','completed','unknown'].every(key=>Number.isSafeInteger(training[key])&&training[key]>=0)||
    training.started+training.completed+training.unknown!==courses.filter(c=>c.course!=='other').reduce((sum,c)=>sum+c.requests,0))throw Error('Invalid training counts');
   const renewals=row.renewals,states=['past','today','future','review'];
   if(!renewals||!isCalendarDate(renewals.asOf)||!states.every(state=>Number.isSafeInteger(renewals[state])&&renewals[state]>=0)||
    states.reduce((sum,state)=>sum+renewals[state],0)!==training.completed||!Array.isArray(renewals.next)||
    renewals.next.length!==Math.min(5,renewals.past+renewals.today+renewals.future))throw Error('Invalid renewal counts');
   const external=row.external;
   if(!external||!['total',...states].every(key=>Number.isSafeInteger(external[key])&&external[key]>=0)||
    states.reduce((sum,key)=>sum+external[key],0)!==external.total)throw Error('Invalid external counts');
   return {contacts,totals,courses,training,renewals,external,recent:row.recent};
  },false);
 }
 // Only exact normalized name + email connects a request snapshot to a current
 // reusable contact. Never infer history from a name or an absent email.
 async function trainingMatrix(token,{search='',department='',location='',course='',access='',learning='',renewal='',through='',limit=25,offset=0}={}){
  if(!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000||
   !['','ground','air','sea'].includes(course)||!['','granted','unissued','revoked','no_request'].includes(access)||!['','started','completed','unknown'].includes(learning)||!['','past','today','future','review'].includes(renewal)||
   (through!==''&&!isCalendarDate(through)))throw fail('INVALID_FILTER');
  const q=clean(search,160)||'',d=clean(department,80),l=clean(location,80);
  return scoped(token,async(c,e)=>{
   const result=await c.query(`WITH request_rows AS (
    SELECT r.id,r.learner_first,r.learner_last,r.learner_email,r.course_key AS course,r.created_at,
     lower(r.learner_first) AS first_key,lower(r.learner_last) AS last_key,lower(r.learner_email) AS email_key,
     CASE WHEN a.id IS NULL THEN 'unissued' WHEN a.revoked_at IS NOT NULL THEN 'revoked' ELSE 'granted' END AS access_state,
     CASE WHEN t.completed_at IS NOT NULL THEN 'completed' WHEN t.started_at IS NOT NULL THEN 'started' ELSE 'unknown' END AS learning_state,
     CASE WHEN t.started_at IS NOT NULL THEN jsonb_build_object('startedAt',t.started_at,'completedAt',t.completed_at,
      'revision',t.curriculum_revision,'correct',t.assessment_correct,'total',t.assessment_total) ELSE NULL END AS progress,
     plan.due_on,renewal.state AS renewal_state,
     CASE WHEN renewal.state IS NOT NULL THEN jsonb_build_object('asOf',plan.as_of,'dueOn',plan.due_on,
      'state',renewal.state,'daysRemaining',renewal.days_remaining) ELSE NULL END AS renewal
    FROM enrollment_requests r LEFT JOIN course_entitlements a ON a.employer_id=r.employer_id AND a.request_id=r.id
    LEFT JOIN platform_training_records t ON t.employer_id=a.employer_id AND t.entitlement_id=a.id
    ${renewalPlanningJoin}
    WHERE r.employer_id=$1
   ), current_contacts AS (
    SELECT id AS contact_id,first_name,last_name,email,department,location,
     lower(first_name) AS first_key,lower(last_name) AS last_key,lower(email) AS email_key
    FROM employee_contacts WHERE employer_id=$1
   ), snapshots AS (
    SELECT DISTINCT ON (first_key,last_key,email_key) first_key,last_key,email_key,learner_first,learner_last,learner_email
    FROM request_rows ORDER BY first_key,last_key,email_key,created_at DESC,id DESC
   ), people AS (
    SELECT contact_id,first_name,last_name,email,department,location,first_key,last_key,email_key,true AS in_directory
    FROM current_contacts
    UNION ALL
    SELECT NULL::uuid,s.learner_first,s.learner_last,s.learner_email,NULL::text,NULL::text,s.first_key,s.last_key,s.email_key,false
    FROM snapshots s WHERE NOT EXISTS (
     SELECT 1 FROM current_contacts c WHERE c.first_key=s.first_key AND c.last_key=s.last_key AND c.email_key=s.email_key
    )
   ), filtered AS (
    SELECT p.* FROM people p
    WHERE ($2='' OR strpos(lower(p.first_name||' '||p.last_name||' '||coalesce(p.email,'')),lower($2))>0)
     AND ($3::text IS NULL OR p.department=$3) AND ($4::text IS NULL OR p.location=$4)
     AND (($5='' AND $6='' AND $9='' AND $10='' AND $11='') OR ($6='no_request' AND $9='' AND $10='' AND $11='' AND NOT EXISTS (
      SELECT 1 FROM request_rows r WHERE r.first_key=p.first_key AND r.last_key=p.last_key AND r.email_key=p.email_key AND ($5='' OR r.course=$5)
     )) OR ($6<>'no_request' AND EXISTS (
      SELECT 1 FROM request_rows r WHERE r.first_key=p.first_key AND r.last_key=p.last_key AND r.email_key=p.email_key
       AND ($5='' OR r.course=$5) AND ($6='' OR r.access_state=$6)
       AND ($9='' OR (r.course IN ('ground','air','sea') AND r.learning_state=$9))
       AND ($10='' OR r.renewal_state=$10) AND ($11='' OR r.due_on<=nullif($11,'')::date)
     )))
   ), page AS (
    SELECT * FROM filtered ORDER BY last_key,first_key,email_key NULLS LAST,contact_id NULLS LAST LIMIT $7 OFFSET $8
   )
   SELECT (SELECT count(*) FROM filtered) AS total,
    coalesce((SELECT jsonb_agg(jsonb_build_object(
     'first',p.first_name,'last',p.last_name,'email',p.email,'department',p.department,'location',p.location,
     'inDirectory',p.in_directory,'contactId',p.contact_id,'courses',coalesce(a.courses,'{}'::jsonb),'otherRequests',a.other_requests
    ) ORDER BY p.last_key,p.first_key,p.email_key NULLS LAST,p.contact_id NULLS LAST)
    FROM page p CROSS JOIN LATERAL (
     SELECT jsonb_object_agg(r.course,jsonb_build_object('access',r.access_state,'requestedAt',r.created_at,'progress',r.progress,'renewal',r.renewal))
      FILTER (WHERE r.course IN ('ground','air','sea')) AS courses,
      count(*) FILTER (WHERE r.course NOT IN ('ground','air','sea')) AS other_requests
     FROM request_rows r WHERE r.first_key=p.first_key AND r.last_key=p.last_key AND r.email_key=p.email_key
    ) a),'[]'::jsonb) AS employees`,[e,q,d,l,course,access,limit,offset,learning,renewal,through]);
   const total=Number(result.rows[0].total),employees=result.rows[0].employees;
   if(!Number.isSafeInteger(total)||total<0||!Array.isArray(employees)||employees.length>limit)throw Error('Invalid matrix results');
   return {total,employees};
  },false);
 }
 async function suggest(token,first='',last=''){
  const f=clean(first,80)||'',l=clean(last,80)||'';
  return scoped(token,async(c,e)=>{
   if(!f&&!l)return {contacts:[]};
   const result=await c.query('SELECT '+columns+" FROM employee_contacts WHERE employer_id=$1 AND strpos(lower(first_name),lower($2))=1 AND strpos(lower(last_name),lower($3))=1 ORDER BY lower(last_name),lower(first_name),id LIMIT 12",[e,f,l]);
   return {contacts:result.rows};
  },false);
 }
 async function enrollmentMatch(token,input){
  if(!input||Object.keys(input).some(k=>!['first','last','email'].includes(k)))throw fail('INVALID_ENROLLMENT');
  const [first,last,email]=contactInput(input);
  if(!email)throw fail('INVALID_ENROLLMENT');
  return scoped(token,async(c,e)=>{
   const result=await c.query('SELECT '+columns+' FROM employee_contacts WHERE employer_id=$1 AND lower(first_name)=lower($2) AND lower(last_name)=lower($3) ORDER BY (lower(email)=lower($4)) DESC NULLS LAST,id LIMIT 50',[e,first,last,email]);
   const exact=result.rows.find(row=>row.email?.toLowerCase()===email)||null;
   return {exact,matches:exact?[]:result.rows};
  },false);
 }
 async function rejectDuplicate(c,e,values,exclude=null){
  const [first,last,email]=values;
  // Without an email, identical names may represent different people.
  if(!email)return;
  const result=await c.query('SELECT 1 FROM employee_contacts WHERE employer_id=$1 AND lower(first_name)=lower($2) AND lower(last_name)=lower($3) AND lower(email)=lower($4) AND ($5::uuid IS NULL OR id<>$5) LIMIT 1',[e,first,last,email,exclude]);
  if(result.rowCount)throw fail('CONTACT_CONFLICT');
 }
 async function create(token,input){
  const values=contactInput(input);
  return scoped(token,async(c,e,audit)=>{
   await rejectDuplicate(c,e,values);
   const r=await c.query('INSERT INTO employee_contacts(employer_id,first_name,last_name,email,department,location) VALUES ($1,$2,$3,$4,$5,$6) RETURNING '+columns,[e,...values]);
   await audit('contacts.created',1);return r.rows[0];
  });
 }
 async function update(token,id,version,input){
  if(!uuid(id)||typeof version!=='string'||!/^([1-9][0-9]{0,17})$/.test(version))throw fail('INVALID_CONTACT');
  const values=contactInput(input);
  return scoped(token,async(c,e,audit)=>{
   await rejectDuplicate(c,e,values,id);
   const r=await c.query('UPDATE employee_contacts SET first_name=$4,last_name=$5,email=$6,department=$7,location=$8,version=version+1 WHERE employer_id=$1 AND id=$2 AND version=$3 RETURNING '+columns,[e,id,version,...values]);
   if(r.rowCount!==1)throw fail('CONTACT_CONFLICT');
   await audit('contacts.updated',1);return r.rows[0];
  });
 }
 async function deleteSelected(token,targets){
  if(!Array.isArray(targets)||!targets.length||targets.length>1000||targets.some(t=>!t||Object.keys(t).some(k=>!['id','version'].includes(k))||!uuid(t.id)||typeof t.version!=='string'||!/^[1-9][0-9]{0,17}$/.test(t.version))||new Set(targets.map(t=>t.id.toLowerCase())).size!==targets.length)throw fail('INVALID_CONTACT');
  return scoped(token,async(c,e,audit)=>{
   const result=await c.query('DELETE FROM employee_contacts c USING unnest($2::uuid[],$3::bigint[]) AS t(id,version) WHERE c.employer_id=$1 AND c.id=t.id AND c.version=t.version',[e,targets.map(t=>t.id),targets.map(t=>t.version)]);
   if(result.rowCount!==targets.length)throw fail('CONTACT_CONFLICT');
   await audit('contacts.deleted',result.rowCount);return {deleted:result.rowCount};
  });
 }
 async function deleteAll(token,confirmation,expectedCount){
  if(confirmation!=='DELETE'||!Number.isSafeInteger(expectedCount)||expectedCount<1)throw fail('INVALID_CONFIRMATION');
  return scoped(token,async(c,e,audit,recent)=>{
   if(recent!==true)throw fail('REAUTH_REQUIRED');
   const result=await c.query('DELETE FROM employee_contacts WHERE employer_id=$1',[e]);
   if(result.rowCount!==expectedCount)throw fail('CONTACT_CONFLICT');
   await audit('contacts.deleted_all',result.rowCount);return {deleted:result.rowCount};
  });
 }
 async function changeDepartment(token,previous,next){
  const old=clean(previous,80,true),replacement=clean(next,80);
  if(old===replacement)throw fail('INVALID_CONTACT');
  return scoped(token,async(c,e,audit)=>{
   if(replacement){
    const conflict=await c.query('SELECT 1 FROM employee_contacts WHERE employer_id=$1 AND lower(department)=lower($2) AND department<>$3 LIMIT 1',[e,replacement,old]);
    if(conflict.rowCount)throw fail('DEPARTMENT_CONFLICT');
   }
   const result=await c.query('UPDATE employee_contacts SET department=$3,version=version+1 WHERE employer_id=$1 AND department=$2',[e,old,replacement]);
   await audit('department.changed',result.rowCount);return {updated:result.rowCount};
  });
 }
 // Read-only, tenant-scoped snapshot of the explicitly selected four-field rows.
 async function previewImport(token,items){
  if(!Array.isArray(items)||!items.length||items.length>1000)throw fail('INVALID_IMPORT');
  const values=items.map((item,idx)=>{
   if(!item||Object.keys(item).some(k=>!['first','last','email','department'].includes(k)))throw fail('INVALID_IMPORT');
   const [first,last,email,department]=contactInput(item);
   return {idx,first,last,email,department};
  });
  return scoped(token,async(c,e)=>{
   const result=await c.query(`WITH incoming AS (
    SELECT * FROM jsonb_to_recordset($2::jsonb) AS i(idx int,first text,last text,email text,department text)
   ), classified AS (
    SELECT i.idx,
     EXISTS(SELECT 1 FROM employee_contacts x WHERE x.employer_id=$1 AND lower(x.first_name)=lower(i.first) AND lower(x.last_name)=lower(i.last) AND coalesce(lower(x.email),'')=coalesce(lower(i.email),'')) AS duplicate,
     EXISTS(SELECT 1 FROM employee_contacts x WHERE x.employer_id=$1 AND lower(x.first_name)=lower(i.first) AND lower(x.last_name)=lower(i.last) AND coalesce(lower(x.email),'')=coalesce(lower(i.email),'') AND x.department IS DISTINCT FROM i.department) AS possible_update,
     EXISTS(SELECT 1 FROM incoming j WHERE j.idx<i.idx AND lower(j.first)=lower(i.first) AND lower(j.last)=lower(i.last) AND coalesce(lower(j.email),'')=coalesce(lower(i.email),'')) AS batch_duplicate,
     EXISTS(SELECT 1 FROM employee_contacts x WHERE x.employer_id=$1 AND lower(x.first_name)=lower(i.first) AND lower(x.last_name)=lower(i.last)) OR
     EXISTS(SELECT 1 FROM incoming j WHERE j.idx<>i.idx AND lower(j.first)=lower(i.first) AND lower(j.last)=lower(i.last) AND coalesce(lower(j.email),'')<>coalesce(lower(i.email),'')) AS same_name,
     i.department IS NOT NULL AND NOT EXISTS(SELECT 1 FROM employee_contacts x WHERE x.employer_id=$1 AND x.department=i.department) AS new_department
    FROM incoming i
   ) SELECT * FROM classified ORDER BY idx`,[e,JSON.stringify(values)]);
   return {rows:result.rows.map(r=>({kind:r.possible_update?'possible_update':r.duplicate?'duplicate':r.batch_duplicate?'batch_duplicate':r.same_name?'same_name':'new',newDepartment:!r.duplicate&&!r.batch_duplicate&&r.new_department}))};
  },false);
 }
 async function importContacts(token,items,{allowNewDepartments=false,allowSameNames=false}={}){
  if(!Array.isArray(items)||!items.length||items.length>1000||typeof allowNewDepartments!=='boolean'||typeof allowSameNames!=='boolean')throw fail('INVALID_IMPORT');
  const values=items.map(item=>{
   if(!item||Object.keys(item).some(k=>!['first','last','email','department'].includes(k)))throw fail('INVALID_IMPORT');
   return contactInput(item);
  });
  return scoped(token,async(c,e,audit)=>{
   let added=0,duplicates=0;
   for(const [first,last,email,department] of values){
    const matches=await c.query("SELECT email FROM employee_contacts WHERE employer_id=$1 AND lower(first_name)=lower($2) AND lower(last_name)=lower($3)",[e,first,last]);
    if(matches.rows.some(row=>(row.email||'').toLowerCase()===(email||'').toLowerCase())){duplicates++;continue;}
    if(matches.rowCount&&!allowSameNames)throw fail('SAME_NAME_CONFIRMATION_REQUIRED');
    if(department&&!allowNewDepartments){
     const known=await c.query('SELECT 1 FROM employee_contacts WHERE employer_id=$1 AND department=$2 LIMIT 1',[e,department]);
     if(!known.rowCount)throw fail('DEPARTMENT_CONFIRMATION_REQUIRED');
    }
    await c.query('INSERT INTO employee_contacts(employer_id,first_name,last_name,email,department) VALUES ($1,$2,$3,$4,$5)',[e,first,last,email,department]);added++;
   }
   await audit('contacts.imported',added);return {added,duplicates};
  });
 }
 async function requestEnrollment(token,input){
  if(!input||Object.keys(input).some(k=>!['first','last','email','department','course','requestKey','resolution'].includes(k))||!uuid(input.requestKey)||input.course!=='ground')throw fail('INVALID_ENROLLMENT');
  const [first,last,email,department]=contactInput({first:input.first,last:input.last,email:input.email,department:input.department});
  if(!email)throw fail('INVALID_ENROLLMENT');
  const resolution=input.resolution;
  if(!resolution||typeof resolution!=='object'||Array.isArray(resolution)||!['reuse','save','skip','update'].includes(resolution.action))throw fail('INVALID_ENROLLMENT');
  const targeted=['reuse','update'].includes(resolution.action);
  if(Object.keys(resolution).some(k=>!(targeted?['action','id','version']:['action']).includes(k))||
   (targeted&&(!uuid(resolution.id)||typeof resolution.version!=='string'||!/^[1-9][0-9]{0,17}$/.test(resolution.version))))throw fail('INVALID_ENROLLMENT');
  return scoped(token,async(c,e,audit)=>{
   const params=[e,input.requestKey,first,last,email,input.course];
   const existing=await c.query('SELECT id,learner_first,learner_last,learner_email,course_key FROM enrollment_requests WHERE employer_id=$1 AND request_key=$2',params.slice(0,2));
   if(existing.rowCount){
    const row=existing.rows[0];
    if(row.learner_first!==first||row.learner_last!==last||row.learner_email!==email||row.course_key!==input.course)throw fail('REQUEST_CONFLICT');
    return {id:row.id,paymentRequired:true};
   }
   // Resolve reusable contacts under the same tenant lock as the new request.
   // Replays return above, so a lost response cannot repeat a contact mutation.
   if(resolution.action==='reuse'){
    const match=await c.query('SELECT 1 FROM employee_contacts WHERE employer_id=$1 AND id=$2 AND version=$3 AND lower(first_name)=lower($4) AND lower(last_name)=lower($5) AND lower(email)=lower($6)',[e,resolution.id,resolution.version,first,last,email]);
    if(match.rowCount!==1)throw fail('CONTACT_CONFLICT');
   }else if(resolution.action==='save'){
    await rejectDuplicate(c,e,[first,last,email]);
    await c.query('INSERT INTO employee_contacts(employer_id,first_name,last_name,email,department) VALUES ($1,$2,$3,$4,$5)',[e,first,last,email,department]);
    await audit('contacts.created',1);
   }else if(resolution.action==='update'){
    await rejectDuplicate(c,e,[first,last,email],resolution.id);
    // Same-name, explicitly selected version only; keep existing name and location.
    const changed=await c.query('UPDATE employee_contacts SET email=$6,department=$7,version=version+1 WHERE employer_id=$1 AND id=$2 AND version=$3 AND lower(first_name)=lower($4) AND lower(last_name)=lower($5)',[e,resolution.id,resolution.version,first,last,email,department]);
    if(changed.rowCount!==1)throw fail('CONTACT_CONFLICT');
    await audit('contacts.updated',1);
   }
   const result=await c.query('INSERT INTO enrollment_requests(employer_id,request_key,learner_first,learner_last,learner_email,course_key) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id',params);
   if(result.rowCount!==1)throw fail('ENROLLMENT_CONFLICT');
   return {id:result.rows[0].id,paymentRequired:true};
  });
 }
 return Object.freeze({list,departments,overview,trainingMatrix,suggest,enrollmentMatch,create,update,deleteSelected,deleteAll,changeDepartment,previewImport,importContacts,requestEnrollment,...bulkEnrollmentService(scoped,contactInput),...externalTrainingService(scoped),...noticeStatusService(scoped),...noticePreferenceService(scoped)});
}



