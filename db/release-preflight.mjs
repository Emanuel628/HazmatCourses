import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
// Catalog expectations from the numbered migrations. Extra permissive
// policies can defeat an otherwise correctly enabled RLS boundary.
const tenantPolicies={
 employee_contacts:'contact_tenant',training_enrollments:'enrollment_tenant',employer_audit_events:'audit_tenant',
 enrollment_requests:'enrollment_request_tenant',payment_orders:'tenant_scope',payment_events:'tenant_scope',
 payment_checkout_attempts:'payment_attempt_tenant',course_entitlements:'tenant_scope',course_access_tokens:'tenant_scope',
 delivery_outbox:'tenant_scope',platform_training_records:'platform_training_records_tenant',
 external_training_records:'external_training_tenant',external_training_withdrawals:'external_withdrawals_tenant',
 training_notification_outbox:'training_notification_tenant',renewal_notice_preferences:'renewal_preferences_tenant',
 training_record_reviews:'training_review_tenant',course_completion_certificates:'certificate_tenant',
 forklift_training_scopes:'forklift_scope_tenant',forklift_training_events:'forklift_event_tenant',forklift_assessment_attempts:'forklift_attempts_tenant',
 employee_import_reviews:['import_review_read','import_review_create','import_review_commit','import_review_cleanup']
};
const importCommands={import_review_read:'r',import_review_create:'a',import_review_commit:'w',import_review_cleanup:'d'};
const normalizeScope=expr=>typeof expr==='string'?expr.toLowerCase().replace(/::text\b/g,'').replace(/[()\s]/g,''):null;
const expectedScope=normalizeScope("employer_id = nullif(current_setting('app.employer_id',true),'')::uuid");
const trustedEvidence=['platform_training_records','course_completion_certificates','forklift_training_scopes','forklift_training_events','forklift_assessment_attempts','approved_learning_releases','student_lesson_visits','student_final_attempts'];
const privateTables=['account_action_tokens','account_email_outbox','auth_attempt_windows','student_sessions','student_lesson_visits','student_final_attempts','forklift_assessment_attempts'];
const payments=['payment_orders','payment_events','payment_checkout_attempts','course_entitlements','course_access_tokens','delivery_outbox'];
const processorOnlyReads=['payment_checkout_attempts','course_access_tokens','delivery_outbox'];
const runtimeFunctions=[
 'issue_account_action(uuid,text,bytea)','redeem_account_action(bytea,text,text)','queue_account_email(uuid,text,bytea,bytea)',
 'lease_account_email()','finish_account_email(uuid,uuid,boolean)','renewal_owner_verified()','update_employer_company_profile(bytea,bigint,text)',
 'verify_employer_email_session(bytea,bytea,uuid,text,bytea)','claim_auth_attempt(text,bytea)','purge_auth_attempt_windows()','redeem_employer_password_reset(bytea,text)','issue_auth_session(uuid,text,bytea)',
 'register_student(text,text,text,text)','register_student_open(text,text,text,text)','verify_signed_in_email(bytea,bytea,text)','verify_legacy_student_email_session(bytea,bytea,text)','redeem_role_account_action(bytea,text,text,text)','issue_student_session(uuid,text,bytea)',
 'revoke_student_session(bytea)','claim_student_entitlement(bytea,bytea)','student_course_access(bytea,boolean)',
 'record_student_lesson(bytea,uuid,text,text,boolean)','student_learning_overview(bytea,text)','student_final_state(bytea,uuid,text)',
 'submit_student_final(bytea,uuid,text,uuid,jsonb)','submit_forklift_assessment(bytea,uuid,uuid,text,jsonb)','forklift_assessment_history(bytea,uuid)','forklift_course_access(bytea,uuid,text)','open_forklift_final(bytea,uuid,text,boolean)','submit_forklift_final(bytea,uuid,text,uuid,jsonb)','purge_expired_operational_data()','forklift_practical_candidates(bytea,text,integer)','forklift_practical_write(bytea,text,uuid,jsonb)','forklift_certification_status(bytea,uuid[])','forklift_certification_write(bytea,text,uuid,jsonb)'
];
const processorFunctions=['lookup_checkout_attempt(uuid)','lookup_payment_intent(text)','next_invitation_tenant()'];
const internalFunctions=['student_session_account(bytea,boolean)','student_learning_assignment(bytea,uuid,boolean,boolean)','student_certificate_snapshot(uuid,uuid)','student_evidence_hash(uuid,uuid)','forklift_practical_owner(bytea)','forklift_practical_candidates_internal(uuid)','forklift_latest_valid(uuid,uuid,text)','forklift_certification_state(uuid,uuid,date)'];
const bypassFunctions=new Set([...processorFunctions,...runtimeFunctions.filter(s=>/^(claim_student_entitlement|student_course_access|record_student_lesson|student_learning_overview|student_final_state|submit_student_final|submit_forklift_assessment|forklift_assessment_history|forklift_course_access|open_forklift_final|submit_forklift_final|purge_expired_operational_data|forklift_practical_candidates|forklift_practical_write|forklift_certification_status|forklift_certification_write)\(/.test(s)),...internalFunctions.filter(s=>!s.startsWith('student_session_account('))]);
const fail=()=>{throw Error('Commercial database preflight failed');};
// Runs with the exact restricted login; no administrator credentials, row
// content, changes, or logs of connection strings.
export async function verifyReleaseDatabase(pool,role,revision,{requireTls=true}={}){
 if(!['hazmat_runtime','hazmat_payments'].includes(role)||!/^[a-f0-9]{16}$/.test(revision))fail();
 const client=await pool.connect();
 try{
  const {rows:[identity]}=await client.query(`SELECT current_user AS role,session_user AS login_role,rolcanlogin,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb,rolreplication,
   EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid) AS inherited,
   EXISTS(SELECT 1 FROM pg_class WHERE relowner=r.oid) AS owns_relations,
   has_schema_privilege(current_user,'public','CREATE') AS schema_create,
   (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls,
   (SELECT version FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls_version
   FROM pg_roles r WHERE rolname=current_user`);
  if(identity?.role!==role||identity.login_role!==role||identity.rolcanlogin!==true||
   ['rolsuper','rolbypassrls','rolcreaterole','rolcreatedb','rolreplication','inherited','owns_relations','schema_create'].some(k=>identity[k]!==false)||
   (requireTls&&(identity.tls!==true||!['TLSv1.2','TLSv1.3'].includes(identity.tls_version))))fail();
  const names=(await readdir(new URL('./migrations/',import.meta.url))).filter(n=>/^\d{3}_[a-z_]+\.sql$/.test(n)).sort();
  const expected=await Promise.all(names.map(async name=>({name,checksum:createHash('sha256').update((await readFile(new URL('./migrations/'+name,import.meta.url),'utf8')).replace(/\r\n/g,'\n')).digest('hex')})));
  const {rows:ledger}=await client.query('SELECT name,checksum FROM public.hazmat_schema_migrations ORDER BY name');
  if(ledger.length!==expected.length||ledger.some((m,i)=>m.name!==expected[i].name||m.checksum!==expected[i].checksum))fail();
  const tenantTables=Object.keys(tenantPolicies);
  const {rows:policies}=await client.query(`SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,p.polname,p.polcmd,p.polpermissive,
   p.polroles=ARRAY[0::oid] AS applies_public,pg_get_expr(p.polqual,p.polrelid) AS using_expr,pg_get_expr(p.polwithcheck,p.polrelid) AS check_expr
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_policy p ON p.polrelid=c.oid
   WHERE n.nspname='public' AND c.relname=ANY($1::text[])`,[tenantTables]);
  if(policies.length!==tenantTables.length+3)fail();
  for(const [table,names] of Object.entries(tenantPolicies)){
   const wanted=Array.isArray(names)?names:[names],actual=policies.filter(p=>p.relname===table);
   if(actual.length!==wanted.length||!wanted.every(name=>actual.some(p=>p.polname===name)))fail();
   for(const p of actual){
    if(!p.relrowsecurity||!p.relforcerowsecurity||p.polpermissive!==true||p.applies_public!==true)fail();
    if(table==='employee_import_reviews'){
     // The import policies have additional lifecycle predicates; actual
     // state transitions and tenant isolation are covered by DB integration.
     const cmd=importCommands[p.polname];
     if(p.polcmd!==cmd||Boolean(p.using_expr)!==(cmd!=='a')||Boolean(p.check_expr)!==(['a','w'].includes(cmd)))fail();
    }else if(p.polcmd!=='*'||normalizeScope(p.using_expr)!==expectedScope||normalizeScope(p.check_expr)!==expectedScope)fail();
   }
  }
  const processor=role==='hazmat_payments';
  const tables=[...new Set([...tenantTables,...trustedEvidence,...privateTables,...payments,'accounts','employers','sessions','student_accounts','hazmat_schema_migrations'])];
  const {rows:permissions}=await client.query(`SELECT t AS name,
   has_any_column_privilege(format('public.%I',t),'SELECT') AS can_read,
   has_any_column_privilege(format('public.%I',t),'INSERT') AS can_insert,
   has_any_column_privilege(format('public.%I',t),'UPDATE') AS can_update,
   has_table_privilege(format('public.%I',t),'DELETE') AS can_delete,
   has_table_privilege(format('public.%I',t),'TRUNCATE') AS can_truncate
   FROM unnest($1::text[]) AS x(t)`,[tables]);
  if(permissions.length!==tables.length)fail();
  for(const p of permissions){
   if(p.can_truncate!==false)fail(); // TRUNCATE is not governed by RLS.
   if((trustedEvidence.includes(p.name)||privateTables.includes(p.name)||p.name==='hazmat_schema_migrations'||p.name==='student_accounts')&&
    (p.can_insert!==false||p.can_update!==false||p.can_delete!==false))fail();
   if((privateTables.includes(p.name)||(!processor&&processorOnlyReads.includes(p.name))||(!processor&&p.name==='approved_learning_releases'))&&p.can_read!==false)fail();
   if(payments.includes(p.name)&&(p.can_delete!==false||(!processor&&(p.can_insert!==false||p.can_update!==false))))fail();
   if(p.name==='payment_events'&&p.can_update!==false)fail();
   if(p.name==='employer_audit_events'&&(p.can_update!==false||p.can_delete!==false))fail();
   if(['accounts','employers'].includes(p.name)&&(p.can_update!==false||p.can_delete!==false))fail();
   if(p.name==='sessions'&&p.can_insert!==false)fail();
  }
  // A valid checkout session may belong to a new, not-yet-email-verified employer.
  // Check the precise account-column access instead of permitting table-wide SELECT.
  if(processor){
   const {rows:[accountGrants]}=await client.query(`SELECT has_column_privilege('public.accounts','id','SELECT') AS id_read,
    has_column_privilege('public.accounts','verified_at','SELECT') AS verified_read,
    has_column_privilege('public.accounts','password_login_enabled','SELECT') AS password_login_read,
    has_any_column_privilege('public.accounts','INSERT') AS account_insert,
    EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid='public.accounts'::regclass AND a.attnum>0 AND NOT a.attisdropped
     AND a.attname NOT IN ('id','verified_at','password_login_enabled')
     AND has_column_privilege('public.accounts',a.attname,'SELECT')) AS extra_account_read`);
   if(!accountGrants||['id_read','verified_read','password_login_read'].some(k=>accountGrants[k]!==true)||
    ['account_insert','extra_account_read'].some(k=>accountGrants[k]!==false))fail();
  }
  const {rows:[grants]}=await client.query("SELECT has_any_column_privilege('public.payment_orders','INSERT') AS order_create,has_any_column_privilege('public.payment_orders','UPDATE') AS order_update,has_any_column_privilege('public.payment_events','INSERT') AS event_create,has_any_column_privilege('public.course_entitlements','INSERT') AS grant_create,has_any_column_privilege('public.delivery_outbox','INSERT') AS invite_create,has_column_privilege('public.approved_learning_releases','questions','SELECT') AS answer_keys,has_column_privilege('public.accounts','verified_at','INSERT') AS direct_verify,has_column_privilege('public.sessions','token_hash','UPDATE') AS session_key_update");
  if(!grants||['order_create','order_update','event_create','grant_create','invite_create'].some(k=>grants[k]!==processor)||
   ['answer_keys','direct_verify','session_key_update'].some(k=>grants[k]!==false))fail();
  const functions=[...runtimeFunctions,...processorFunctions,...internalFunctions],allowed=processor?processorFunctions:runtimeFunctions;
  const {rows:definers}=await client.query(`SELECT s AS signature,p.prosecdef,p.proconfig,r.rolname AS owner,r.rolsuper,r.rolbypassrls,
   has_function_privilege(current_user,p.oid,'EXECUTE') AS callable,
   EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') AS public_execute
   FROM unnest($1::text[]) AS x(s) JOIN pg_proc p ON p.oid=to_regprocedure('public.'||s)
   JOIN pg_roles r ON r.oid=p.proowner`,[functions]);
  if(definers.length!==functions.length||definers.some(r=>!r.prosecdef||['hazmat_runtime','hazmat_payments'].includes(r.owner)||
   r.public_execute!==false||r.callable!==allowed.includes(r.signature)||
   !r.proconfig?.some(v=>/^search_path=pg_catalog,public(?:,pg_temp)?$/.test(v.replace(/\s/g,'')))||
   (bypassFunctions.has(r.signature)&&(!r.rolsuper&&!r.rolbypassrls))))fail();
  if(processor&&(await client.query("SELECT curriculum_revision FROM public.approved_learning_releases WHERE course_key='ground' AND curriculum_revision=$1",[revision])).rowCount!==1)fail();
  return true;
 }finally{client.release();}
}
