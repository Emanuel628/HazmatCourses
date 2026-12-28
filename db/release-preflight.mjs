import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const tenantTables=['employee_contacts','enrollment_requests','payment_orders','payment_events','payment_checkout_attempts','course_entitlements','course_access_tokens','delivery_outbox','platform_training_records','external_training_records','course_completion_certificates','employee_import_reviews','training_record_reviews','training_notification_outbox','employer_audit_events'];
const fail=()=>{throw Error('Commercial database preflight failed');};
// Runs with the exact restricted pool, no administrator credentials, row
// content, changes, or logs of connection strings.
export async function verifyReleaseDatabase(pool,role,revision,{requireTls=true}={}){
 if(!['hazmat_runtime','hazmat_payments'].includes(role)||!/^[a-f0-9]{16}$/.test(revision))fail();
 const client=await pool.connect();
 try{
  const {rows:[identity]}=await client.query("SELECT current_user AS role,has_schema_privilege(current_user,'public','CREATE') AS schema_create,(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls,(SELECT version FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls_version");
  if(identity?.role!==role||identity.schema_create!==false||(requireTls&&(identity.tls!==true||!['TLSv1.2','TLSv1.3'].includes(identity.tls_version))))fail();
  const names=(await readdir(new URL('./migrations/',import.meta.url))).filter(n=>/^\d{3}_[a-z_]+\.sql$/.test(n)).sort();
  const expected=await Promise.all(names.map(async name=>({name,checksum:createHash('sha256').update((await readFile(new URL('./migrations/'+name,import.meta.url),'utf8')).replace(/\r\n/g,'\n')).digest('hex')})));
  const {rows:ledger}=await client.query('SELECT name,checksum FROM public.hazmat_schema_migrations ORDER BY name');
  if(ledger.length!==expected.length||ledger.some((m,i)=>m.name!==expected[i].name||m.checksum!==expected[i].checksum))fail();
  const {rows:policies}=await client.query("SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid) AS policy FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1::text[])",[tenantTables]);
  if(policies.length!==tenantTables.length||policies.some(r=>!r.relrowsecurity||!r.relforcerowsecurity||!r.policy))fail();
  const {rows:[grants]}=await client.query("SELECT has_any_column_privilege('public.payment_orders','INSERT') AS order_create,has_any_column_privilege('public.payment_orders','UPDATE') AS order_update,has_any_column_privilege('public.payment_events','INSERT') AS event_create,has_any_column_privilege('public.course_entitlements','INSERT') AS grant_create,has_any_column_privilege('public.delivery_outbox','INSERT') AS invite_create,has_column_privilege('public.approved_learning_releases','questions','SELECT') AS answer_keys,has_any_column_privilege('public.platform_training_records','INSERT') AS progress_write,has_any_column_privilege('public.course_completion_certificates','INSERT') AS certificate_write,has_table_privilege('public.employer_audit_events','DELETE') AS audit_delete,has_function_privilege('public.purge_expired_operational_data()','EXECUTE') AS purge,has_function_privilege('public.lookup_checkout_attempt(uuid)','EXECUTE') AS checkout_lookup");
  const processor=role==='hazmat_payments';
  if(!grants||['order_create','order_update','event_create','grant_create','invite_create','checkout_lookup'].some(k=>grants[k]!==processor)||
   ['answer_keys','progress_write','certificate_write','audit_delete'].some(k=>grants[k]!==false)||grants.purge!==!processor)fail();
  // Narrow privileged functions that traverse forced RLS must have a suitably
  // privileged definer; their grants and negative tests are separate evidence.
  const functions=processor?['lookup_checkout_attempt','lookup_payment_intent','next_invitation_tenant']:['purge_expired_operational_data','claim_student_entitlement','student_course_access','submit_student_final'];
  const {rows:definers}=await client.query("SELECT p.proname,p.prosecdef,r.rolsuper,r.rolbypassrls FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_roles r ON r.oid=p.proowner WHERE n.nspname='public' AND p.proname=ANY($1::text[])",[functions]);
  if(definers.length!==functions.length||definers.some(r=>!r.prosecdef||(!r.rolsuper&&!r.rolbypassrls)))fail();
  if(processor&&(await client.query("SELECT curriculum_revision FROM public.approved_learning_releases WHERE course_key='ground' AND curriculum_revision=$1",[revision])).rowCount!==1)fail();
  return true;
 }finally{client.release();}
}
