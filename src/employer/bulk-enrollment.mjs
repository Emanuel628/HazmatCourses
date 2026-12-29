// Prepare selected employee enrollment requests atomically. No payment,
// entitlement, invitation, training completion, or browser storage.
const fail=code=>Object.assign(Error(code),{code});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const only=(v,keys)=>object(v)&&Object.keys(v).every(k=>keys.includes(k));
export const maxBulkEnrollment=50;

export function bulkEnrollmentInput(input,contactInput){
 if(!only(input,['course','targets'])||!['ground','forklift'].includes(input.course)||!Array.isArray(input.targets)||!input.targets.length||input.targets.length>maxBulkEnrollment)throw fail('INVALID_BULK_ENROLLMENT');
 const targets=input.targets.map(target=>{
  if(!only(target,['id','version','requestKey','first','last','email','saveEmail'])||!uuid(target.id)||!uuid(target.requestKey)||
   typeof target.version!=='string'||!/^[1-9][0-9]{0,17}$/.test(target.version)||typeof target.saveEmail!=='boolean')throw fail('INVALID_BULK_ENROLLMENT');
  const [first,last,email]=contactInput({first:target.first,last:target.last,email:target.email});
  if(!email)throw fail('INVALID_BULK_ENROLLMENT');
  return {id:target.id.toLowerCase(),version:target.version,requestKey:target.requestKey.toLowerCase(),first,last,email,saveEmail:target.saveEmail};
 });
 for(const keys of [targets.map(t=>t.id),targets.map(t=>t.requestKey),targets.map(t=>JSON.stringify([t.first.toLowerCase(),t.last.toLowerCase(),t.email]))]){
  if(new Set(keys).size!==targets.length)throw fail('INVALID_BULK_ENROLLMENT');
 }
 return {course:input.course,targets};
}

export function bulkEnrollmentService(scoped,contactInput){
 async function requestBulkEnrollment(token,input){
  const {course,targets}=bulkEnrollmentInput(input,contactInput);
  const keys=targets.map(t=>t.requestKey);
  return scoped(token,async(c,e,audit)=>{
   // Replay only an entirely committed batch with exactly the same request
   // snapshots. An incomplete/mixed replay is never allowed to mutate data.
   const previous=await c.query('SELECT id,request_key,learner_first,learner_last,learner_email,course_key FROM enrollment_requests WHERE employer_id=$1 AND request_key=ANY($2::uuid[])',[e,keys]);
   const receipt=rows=>{
    const byKey=new Map(rows.map(row=>[row.request_key,row.id]));
    return {paymentRequired:true,requests:targets.map(t=>({requestKey:t.requestKey,id:byKey.get(t.requestKey)}))};
   };
   if(previous.rowCount){
    const byKey=new Map(previous.rows.map(row=>[row.request_key,row]));
    if(previous.rowCount!==targets.length||targets.some(t=>{
     const row=byKey.get(t.requestKey);
     return !row||row.learner_first!==t.first||row.learner_last!==t.last||row.learner_email!==t.email||row.course_key!==course;
    }))throw fail('REQUEST_CONFLICT');
    return receipt(previous.rows);
   }
   const current=await c.query('SELECT id,version,first_name,last_name,email FROM employee_contacts WHERE employer_id=$1 AND id=ANY($2::uuid[])',[e,targets.map(t=>t.id)]);
   const byId=new Map(current.rows.map(row=>[row.id,row]));
   if(current.rowCount!==targets.length||targets.some(t=>{
    const row=byId.get(t.id);
    return !row||String(row.version)!==t.version||row.first_name!==t.first||row.last_name!==t.last||
      (row.email!==null&&(row.email.toLowerCase()!==t.email||t.saveEmail));
   }))throw fail('CONTACT_CONFLICT');
   // A missing-email contact must never be associated with a different
   // saved same-name/email identity. Resolve such ambiguity individually.
   const collision=await c.query(`SELECT 1 FROM employee_contacts c
    JOIN unnest($2::uuid[],$3::text[],$4::text[],$5::text[]) AS t(id,first_name,last_name,email)
      ON c.id<>t.id AND lower(c.first_name)=lower(t.first_name) AND lower(c.last_name)=lower(t.last_name) AND lower(c.email)=lower(t.email)
    WHERE c.employer_id=$1 LIMIT 1`,[e,targets.map(t=>t.id),targets.map(t=>t.first),targets.map(t=>t.last),targets.map(t=>t.email)]);
   if(collision.rowCount)throw fail('CONTACT_CONFLICT');
   // The uniqueness constraint is the final concurrent duplicate safeguard.
   // Any conflicting row rolls back all requests and optional contact updates.
   const inserted=await c.query(`INSERT INTO enrollment_requests(employer_id,request_key,learner_first,learner_last,learner_email,course_key)
    SELECT $1,t.request_key,t.first_name,t.last_name,t.email,$6
    FROM unnest($2::uuid[],$3::text[],$4::text[],$5::text[]) AS t(request_key,first_name,last_name,email)
    ON CONFLICT DO NOTHING RETURNING id,request_key`,[e,keys,targets.map(t=>t.first),targets.map(t=>t.last),targets.map(t=>t.email),course]);
   if(inserted.rowCount!==targets.length)throw fail('ENROLLMENT_CONFLICT');
   const save=targets.filter(t=>t.saveEmail);
   if(save.length){
    const updated=await c.query(`UPDATE employee_contacts c SET email=t.email,version=c.version+1
     FROM unnest($2::uuid[],$3::bigint[],$4::text[]) AS t(id,version,email)
     WHERE c.employer_id=$1 AND c.id=t.id AND c.version=t.version AND c.email IS NULL`,[e,save.map(t=>t.id),save.map(t=>t.version),save.map(t=>t.email)]);
    if(updated.rowCount!==save.length)throw fail('CONTACT_CONFLICT');
    await audit('contacts.updated',updated.rowCount);
   }
   return receipt(inserted.rows);
  });
 }
 return {requestBulkEnrollment};
}
