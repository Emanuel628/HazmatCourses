import {createHash,randomUUID} from 'node:crypto';

const fail=code=>Object.assign(Error(code),{code});
const allowed=['first','last','email','department'];
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const digest=(reviewId,value)=>createHash('sha256').update(JSON.stringify([reviewId,value])).digest();
const addition=row=>row.kind==='new'||row.kind==='same_name';

export function importValues(items,contactInput){
 if(!Array.isArray(items)||!items.length||items.length>1000)throw fail('INVALID_IMPORT');
 return items.map(item=>{
  if(!object(item)||Object.keys(item).some(k=>!allowed.includes(k)))throw fail('INVALID_IMPORT');
  const [first,last,email,department]=contactInput(item);
  return {first,last,email,department};
 });
}
function approvals(options){
 if(!object(options)||Object.keys(options).length!==2||typeof options.allowSameNames!=='boolean'||typeof options.allowNewDepartments!=='boolean'||Object.keys(options).some(k=>!['allowSameNames','allowNewDepartments'].includes(k)))throw fail('INVALID_IMPORT');
 return {same:options.allowSameNames,department:options.allowNewDepartments};
}
const indexed=values=>values.map((value,idx)=>({idx,...value}));
const snapshot=(reviewId,rows)=>digest(reviewId,rows.map(r=>[r.kind,r.newDepartment,r.matchDigest]));

// Compute only classifications and a private fingerprint of the matched contact
// IDs/versions. Group by distinct names so repeated input names don't multiply
// the directory scan or aggregate. No directory records leave the server.
async function classify(c,e,values){
 const result=await c.query(`WITH incoming AS (
  SELECT * FROM jsonb_to_recordset($2::jsonb) AS i(idx int,first text,last text,email text,department text)
 ), incoming_names AS (
  SELECT DISTINCT lower(first) AS first_key,lower(last) AS last_key FROM incoming
 ), name_state AS (
  SELECT n.first_key,n.last_key,
   encode(sha256(convert_to(coalesce(string_agg(x.id::text||':'||x.version::text,',' ORDER BY x.id),''),'UTF8')),'hex') AS match_digest
  FROM incoming_names n LEFT JOIN employee_contacts x ON x.employer_id=$1 AND lower(x.first_name)=n.first_key AND lower(x.last_name)=n.last_key
  GROUP BY n.first_key,n.last_key
 ), classified AS (
  SELECT i.idx,n.match_digest,
   EXISTS(SELECT 1 FROM employee_contacts x WHERE x.employer_id=$1 AND lower(x.first_name)=lower(i.first) AND lower(x.last_name)=lower(i.last) AND lower(coalesce(x.email,''))=lower(coalesce(i.email,''))) AS duplicate,
   EXISTS(SELECT 1 FROM employee_contacts x WHERE x.employer_id=$1 AND lower(x.first_name)=lower(i.first) AND lower(x.last_name)=lower(i.last) AND lower(coalesce(x.email,''))=lower(coalesce(i.email,'')) AND x.department IS DISTINCT FROM i.department) AS possible_update,
   EXISTS(SELECT 1 FROM incoming j WHERE j.idx<i.idx AND lower(j.first)=lower(i.first) AND lower(j.last)=lower(i.last) AND lower(coalesce(j.email,''))=lower(coalesce(i.email,''))) AS batch_duplicate,
   EXISTS(SELECT 1 FROM employee_contacts x WHERE x.employer_id=$1 AND lower(x.first_name)=lower(i.first) AND lower(x.last_name)=lower(i.last)) OR
   EXISTS(SELECT 1 FROM incoming j WHERE j.idx<>i.idx AND lower(j.first)=lower(i.first) AND lower(j.last)=lower(i.last) AND lower(coalesce(j.email,''))<>lower(coalesce(i.email,''))) AS same_name,
   i.department IS NOT NULL AND NOT EXISTS(SELECT 1 FROM employee_contacts x WHERE x.employer_id=$1 AND x.department=i.department) AS new_department
  FROM incoming i JOIN name_state n ON n.first_key=lower(i.first) AND n.last_key=lower(i.last)
 ) SELECT * FROM classified ORDER BY idx`,[e,JSON.stringify(indexed(values))]);
 if(result.rows.length!==values.length||result.rows.some((r,i)=>r.idx!==i||typeof r.match_digest!=='string'))throw fail('IMPORT_REVIEW_CONFLICT');
 return result.rows.map(r=>({kind:r.possible_update?'possible_update':r.duplicate?'duplicate':r.batch_duplicate?'batch_duplicate':r.same_name?'same_name':'new',newDepartment:!r.duplicate&&!r.batch_duplicate&&r.new_department,matchDigest:r.match_digest}));
}

export function contactImportService(scoped,contactInput){
 async function previewImport(token,items){
  const values=importValues(items,contactInput);
  return scoped(token,async(c,e,audit,recent,actor)=>{
   const classified=await classify(c,e,values);
   const rows=classified.map(({kind,newDepartment})=>({kind,newDepartment}));
   const selected=values.filter((_,i)=>addition(classified[i]));
   // Duplicate-only preview never creates a commit capability.
   if(!selected.length)return {rows,reviewId:null};
   const reviewId=randomUUID();
   // The proposed insert payload excludes all existing/repeated contacts.
   // Recompute the private snapshot for that exact payload under the tenant lock.
   const proposed=selected.length===values.length?classified:await classify(c,e,selected);
   if(proposed.some(row=>!addition(row)))throw fail('IMPORT_REVIEW_CONFLICT');
   const candidateRows=classified.filter(addition);
   if(proposed.some((r,i)=>r.kind!==candidateRows[i].kind||r.newDepartment!==candidateRows[i].newDepartment))throw fail('IMPORT_REVIEW_CONFLICT');
   await c.query('DELETE FROM employee_import_reviews WHERE employer_id=$1 AND expires_at<=clock_timestamp()',[e]);
   // Keep at most 32 uncommitted proposals and 1,000 total live metadata rows
   // per tenant. Older unused proposals invite a fresh directory check.
   await c.query(`DELETE FROM employee_import_reviews WHERE employer_id=$1 AND committed_at IS NULL AND review_id IN (
    SELECT review_id FROM employee_import_reviews WHERE employer_id=$1 AND committed_at IS NULL ORDER BY created_at DESC,review_id DESC OFFSET 31)`,[e]);
   const count=await c.query('SELECT count(*) AS total FROM employee_import_reviews WHERE employer_id=$1',[e]);
   if(Number(count.rows[0].total)>=1000)throw fail('RATE_LIMIT');
   await c.query(`INSERT INTO employee_import_reviews(employer_id,review_id,actor_id,payload_digest,snapshot_digest,addition_count,skipped_count,require_same_name,require_new_department,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,clock_timestamp()+interval '15 minutes')`,
    [e,reviewId,actor,digest(reviewId,selected),snapshot(reviewId,proposed),selected.length,values.length-selected.length,proposed.some(r=>r.kind==='same_name'),proposed.some(r=>r.newDepartment)]);
   return {rows,reviewId};
  });
 }
 async function importContacts(token,items,options,reviewId){
  const values=importValues(items,contactInput),approval=approvals(options);
  if(!uuid(reviewId))throw fail('INVALID_IMPORT');
  reviewId=reviewId.toLowerCase();
  return scoped(token,async(c,e,audit,recent,actor)=>{
   const result=await c.query(`SELECT payload_digest,snapshot_digest,addition_count,skipped_count,require_same_name,require_new_department,committed_at
    FROM employee_import_reviews WHERE employer_id=$1 AND actor_id=$2 AND review_id=$3 AND expires_at>clock_timestamp()`,[e,actor,reviewId]);
   if(result.rowCount!==1)throw fail('IMPORT_REVIEW_EXPIRED');
   const review=result.rows[0];
   if(!digest(reviewId,values).equals(review.payload_digest)||values.length!==review.addition_count||
    approval.same!==review.require_same_name||approval.department!==review.require_new_department)throw fail('IMPORT_REVIEW_CONFLICT');
   const receipt={reviewId,added:review.addition_count,duplicates:review.skipped_count};
   // Replay a confirmed transaction without any additional contact writes.
   if(review.committed_at)return receipt;
   const current=await classify(c,e,values);
   if(current.some(r=>!addition(r))||!snapshot(reviewId,current).equals(review.snapshot_digest))throw fail('IMPORT_REVIEW_CONFLICT');
   const inserted=await c.query(`INSERT INTO employee_contacts(employer_id,first_name,last_name,email,department)
    SELECT $1,i.first,i.last,i.email,i.department FROM jsonb_to_recordset($2::jsonb) AS i(first text,last text,email text,department text)
    ON CONFLICT DO NOTHING RETURNING id`,[e,JSON.stringify(values)]);
   if(inserted.rowCount!==values.length)throw fail('IMPORT_REVIEW_CONFLICT');
   const finalized=await c.query(`UPDATE employee_import_reviews SET committed_at=clock_timestamp(),snapshot_digest=NULL,expires_at=clock_timestamp()+interval '24 hours'
    WHERE employer_id=$1 AND actor_id=$2 AND review_id=$3 AND committed_at IS NULL AND expires_at>clock_timestamp()`,[e,actor,reviewId]);
   if(finalized.rowCount!==1)throw fail('IMPORT_REVIEW_EXPIRED');
   await audit('contacts.imported',inserted.rowCount);
   return receipt;
  });
 }
 return {previewImport,importContacts};
}
