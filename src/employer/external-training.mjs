import {isCalendarDate,renewalTodaySql} from './renewal-planning.mjs';
const fail=code=>Object.assign(Error(code),{code});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const modes=['ground','air','sea'];
const textFields={title:160,scope:500,provider:160,providerAddress:300,materials:300,evidence:300};
function clean(value,max,optional=false){
 if(value==null&&optional)return null;
 if(typeof value!=='string'||/[\u0000-\u001f\u007f]/.test(value))throw fail('INVALID_EXTERNAL_RECORD');
 const result=value.trim().replace(/\s+/g,' ');
 if([...result].length>max||(!result&&!optional))throw fail('INVALID_EXTERNAL_RECORD');
 return result||null;
}
const monthDate=value=>typeof value==='string'&&/^\d{4}-\d{2}$/.test(value)&&isCalendarDate(value+'-01');
export function externalTrainingInput(input){
 const keys=['id','contactId','contactVersion','course','completedOn','reviewOn','reviewBasis','reviewed',...Object.keys(textFields)];
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!keys.includes(key))||
  !uuid(input.id)||!uuid(input.contactId)||typeof input.contactVersion!=='string'||!/^[1-9][0-9]{0,17}$/.test(input.contactVersion)||
  !modes.includes(input.course)||input.reviewed!==true||!(isCalendarDate(input.completedOn)||(input.course==='air'&&monthDate(input.completedOn))))throw fail('INVALID_EXTERNAL_RECORD');
 const reviewOn=input.reviewOn===''||input.reviewOn==null?null:input.reviewOn;
 const reviewBasis=clean(input.reviewBasis,300,true);
 if(reviewOn!==null&&(!isCalendarDate(reviewOn)||reviewOn<input.completedOn)||Boolean(reviewOn)!==Boolean(reviewBasis))throw fail('INVALID_EXTERNAL_RECORD');
 return {id:input.id.toLowerCase(),contactId:input.contactId.toLowerCase(),contactVersion:input.contactVersion,course:input.course,
  completedOn:input.completedOn,reviewOn,reviewBasis,...Object.fromEntries(Object.entries(textFields).map(([key,max])=>[key,clean(input[key],max)]))};
}
const recordValues=`r.id,r.source_contact_id AS "contactId",r.source_contact_version::text AS "contactVersion",r.course_key AS course,
 CASE WHEN r.completion_precision='month' THEN to_char(r.completed_on,'YYYY-MM') ELSE to_char(r.completed_on,'YYYY-MM-DD') END AS "completedOn" ,to_char(r.review_on,'YYYY-MM-DD') AS "reviewOn",r.review_basis AS "reviewBasis",
 r.course_title AS title,r.scope_description AS scope,r.provider_name AS provider,r.provider_address AS "providerAddress",
 r.materials_reference AS materials,r.evidence_reference AS evidence`;
const stateSql=`CASE WHEN w.record_id IS NOT NULL THEN 'withdrawn' WHEN r.review_on IS NULL THEN 'review'
 WHEN r.review_on<${renewalTodaySql} THEN 'past' WHEN r.review_on=${renewalTodaySql} THEN 'today' ELSE 'future' END`;
const join='LEFT JOIN external_training_withdrawals w ON w.employer_id=r.employer_id AND w.record_id=r.id';
export const externalOverviewSql=`(SELECT jsonb_build_object('total',count(*),
 'past',count(*) FILTER (WHERE r.review_on<${renewalTodaySql}),
 'today',count(*) FILTER (WHERE r.review_on=${renewalTodaySql}),
 'future',count(*) FILTER (WHERE r.review_on>${renewalTodaySql}),
 'review',count(*) FILTER (WHERE r.review_on IS NULL))
 FROM external_training_records r ${join} WHERE r.employer_id=$1 AND w.record_id IS NULL)`;

// All calls run inside contactService's authenticated, tenant-scoped transaction.
// The employer must attest source review; the app never independently validates
// the provider, awards a certificate, or writes verified platform evidence.
export function externalTrainingService(scoped){
 async function createExternal(token,input){
  const data=externalTrainingInput(input);
  return scoped(token,async(c,e,_audit,_recent,actor)=>{
   const existing=await c.query('SELECT '+recordValues+' FROM external_training_records r WHERE r.employer_id=$1 AND r.id=$2',[e,data.id]);
   if(existing.rowCount){
    if(Object.keys(data).some(key=>existing.rows[0][key]!==data[key]))throw fail('EXTERNAL_RECORD_CONFLICT');
    return {id:data.id};
   }
   const date=(await c.query(`SELECT ${renewalTodaySql}::text AS today`)).rows[0].today;
   if(data.completedOn>date)throw fail('INVALID_EXTERNAL_RECORD');
   const contact=await c.query('SELECT 1 FROM employee_contacts WHERE employer_id=$1 AND id=$2 AND version=$3',[e,data.contactId,data.contactVersion]);
   if(contact.rowCount!==1)throw fail('CONTACT_CONFLICT');
   // The tenant mutation lock serializes this duplicate check and insertion.
   // A new id after an ambiguous response must not create the same active evidence.
   const duplicate=await c.query(`SELECT 1 FROM external_training_records r ${join}
    WHERE r.employer_id=$1 AND r.source_contact_id=$2 AND r.course_key=$3
     AND lower(r.course_title)=lower($4) AND lower(r.provider_name)=lower($5)
     AND r.completed_on=$6 AND r.completion_precision=$7 AND lower(r.evidence_reference)=lower($8)
     AND w.record_id IS NULL LIMIT 1`,[e,data.contactId,data.course,data.title,data.provider,
     data.completedOn.length===7?data.completedOn+'-01':data.completedOn,data.completedOn.length===7?'month':'day',data.evidence]);
   if(duplicate.rowCount)throw fail('EXTERNAL_RECORD_CONFLICT');
   const result=await c.query(`INSERT INTO external_training_records
    (employer_id,id,source_contact_id,source_contact_version,learner_first,learner_last,learner_email,course_key,
    course_title,scope_description,provider_name,provider_address,materials_reference,evidence_reference,completed_on,completion_precision,review_on,review_basis,recorded_by)
    SELECT employer_id,$2,id,version,first_name,last_name,email,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16
    FROM employee_contacts WHERE employer_id=$1 AND id=$3 AND version=$4 RETURNING id`,
    [e,data.id,data.contactId,data.contactVersion,data.course,data.title,data.scope,data.provider,data.providerAddress,data.materials,data.evidence,data.completedOn.length===7?data.completedOn+'-01':data.completedOn,data.completedOn.length===7?'month':'day',data.reviewOn,data.reviewBasis,actor]);
   if(result.rowCount!==1)throw fail('CONTACT_CONFLICT');
   return {id:result.rows[0].id};
  });
 }
 async function withdrawExternal(token,input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['id','confirm'].includes(k))||!uuid(input.id)||input.confirm!==true)throw fail('INVALID_EXTERNAL_RECORD');
  return scoped(token,async(c,e,_audit,_recent,actor)=>{
   const result=await c.query(`INSERT INTO external_training_withdrawals(employer_id,record_id,withdrawn_by)
    SELECT employer_id,id,$3 FROM external_training_records WHERE employer_id=$1 AND id=$2
    ON CONFLICT DO NOTHING RETURNING record_id`,[e,input.id,actor]);
   if(!result.rowCount){
    const prior=await c.query('SELECT 1 FROM external_training_withdrawals WHERE employer_id=$1 AND record_id=$2',[e,input.id]);
    if(!prior.rowCount)throw fail('EXTERNAL_RECORD_CONFLICT');
   }
   return {id:input.id.toLowerCase(),withdrawn:true};
  });
 }
 async function listExternal(token,{search='',contact='',course='',state='',through='',limit=25,offset=0}={}){
  if(!['',...modes].includes(course)||!['','past','today','future','review','withdrawn'].includes(state)||
   (contact!==''&&!uuid(contact))||(through!==''&&!isCalendarDate(through))||!Number.isSafeInteger(limit)||limit<1||limit>50||
   !Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  const q=clean(search,160,true)||'';
  return scoped(token,async(c,e)=>{
   const result=await c.query(`WITH filtered AS (
    SELECT ${recordValues},r.learner_first AS first,r.learner_last AS last,r.learner_email AS email,
     r.recorded_at AS "recordedAt",w.withdrawn_at AS "withdrawnAt",
     EXISTS(SELECT 1 FROM employee_contacts c WHERE c.employer_id=r.employer_id AND c.id=r.source_contact_id) AS "inDirectory",
     ${stateSql} AS state,${renewalTodaySql}::text AS "asOf",r.review_on AS sort_review
    FROM external_training_records r ${join}
    WHERE r.employer_id=$1 AND ($2='' OR strpos(lower(r.learner_first||' '||r.learner_last||' '||coalesce(r.learner_email,'')||' '||r.course_title),lower($2))>0)
     AND ($3::uuid IS NULL OR r.source_contact_id=$3) AND ($4='' OR r.course_key=$4)
     AND (($5='' AND w.record_id IS NULL) OR ($5<>'' AND ${stateSql}=$5))
     AND ($6::date IS NULL OR (w.record_id IS NULL AND r.review_on<=$6))
   ), page AS (
    SELECT * FROM filtered ORDER BY sort_review NULLS LAST,"completedOn" DESC,id LIMIT $7 OFFSET $8
   )
   SELECT (SELECT count(*) FROM filtered) AS total,
    coalesce((SELECT jsonb_agg(to_jsonb(p)-'sort_review' ORDER BY sort_review NULLS LAST,"completedOn" DESC,id) FROM page p),'[]'::jsonb) AS records`,
    [e,q,contact||null,course,state,through||null,limit,offset]);
   const total=Number(result.rows[0].total),records=result.rows[0].records;
   if(!Number.isSafeInteger(total)||total<0||!Array.isArray(records)||records.length>limit)throw Error('Invalid external records');
   return {total,records};
  },false);
 }
 return {createExternal,withdrawExternal,listExternal};
}
