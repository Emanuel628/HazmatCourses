// Server-only configuration. A deployment flag is not tenant consent.
export function renewalDeliveryConfigured(env=process.env){
 return env.EMPLOYER_BACKEND_ENABLED==='true'&&env.RENEWAL_NOTICES_ENABLED==='true'&&
  env.EMPLOYER_EMAIL_VERIFICATION_REQUIRED!=='false'&&/^[a-f0-9]{64}$/i.test(env.ACCOUNT_EMAIL_KEY||'')&&
  Boolean(env.RESEND_API_KEY&&env.ACCOUNT_EMAIL_FROM);
}
const fail=code=>Object.assign(Error(code),{code});
export function noticePreferenceInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['enabled','includeOverdue','version'].includes(k))||
  typeof input.enabled!=='boolean'||typeof input.includeOverdue!=='boolean'||(!input.enabled&&input.includeOverdue)||
  typeof input.version!=='string'||!/^(0|[1-9][0-9]{0,17})$/.test(input.version))throw fail('INVALID_NOTICE_PREFERENCE');
 return input;
}
export async function readNoticePreferences(c,e){
 const {rows:[row]}=await c.query(`SELECT coalesce(p.enabled,false) AS enabled,coalesce(p.include_overdue,false) AS "includeOverdue",
  coalesce(p.version,0)::text AS version,public.renewal_owner_verified() AS verified
  FROM (SELECT $1::uuid AS employer_id) target LEFT JOIN renewal_notice_preferences p ON p.employer_id=target.employer_id`,[e]);
 return row;
}
export function noticePreferenceService(scoped){
 async function noticePreferences(token){return scoped(token,(c,e)=>readNoticePreferences(c,e),false);}
 async function saveNoticePreferences(token,input,configured){
  const data=noticePreferenceInput(input);
  return scoped(token,async(c,e,_audit,_recent,actor)=>{
   const current=await readNoticePreferences(c,e);
   if(data.enabled&&(!configured||!current.verified))throw fail('NOTICE_NOT_AUTHORIZED');
   if(current.enabled===data.enabled&&current.includeOverdue===data.includeOverdue)return current;
   if(current.version!==data.version)throw fail('NOTICE_PREFERENCE_CONFLICT');
   await c.query(`INSERT INTO renewal_notice_preferences(employer_id,enabled,include_overdue,enabled_on,changed_by)
    VALUES($1,$2,$3,CASE WHEN $2 THEN (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date END,$4)
    ON CONFLICT(employer_id) DO UPDATE SET enabled=excluded.enabled,include_overdue=excluded.include_overdue,
    enabled_on=CASE WHEN NOT excluded.enabled THEN NULL WHEN renewal_notice_preferences.enabled THEN renewal_notice_preferences.enabled_on ELSE excluded.enabled_on END,
    version=renewal_notice_preferences.version+1,changed_by=excluded.changed_by,changed_at=now()`,[e,data.enabled,data.includeOverdue,actor]);
   // Tenant consent was withdrawn. This runs under the same tenant lock as the
   // dispatch preflight, so a provider call already started finishes first.
   if(!data.enabled)await c.query(`UPDATE training_notification_outbox SET failed_at=now(),stopped_reason='not_authorized',encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL
    WHERE employer_id=$1 AND sent_at IS NULL AND failed_at IS NULL`,[e]);
   return readNoticePreferences(c,e);
  });
 }
 return {noticePreferences,saveNoticePreferences};
}
