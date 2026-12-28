-- Bounded expiration of temporary operational credentials and import receipts.
-- Never delete accounts, contacts, enrollments, training, certification or payment history.
BEGIN;
ALTER TABLE public.auth_attempt_windows DROP CONSTRAINT auth_attempt_windows_bucket_check;
ALTER TABLE public.auth_attempt_windows ADD CONSTRAINT auth_attempt_windows_bucket_check
 CHECK(bucket IN ('network','login','email','token','reauth','workspace'));
CREATE OR REPLACE FUNCTION public.claim_auth_attempt(p_bucket text,p_key bytea)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE maximum integer; duration interval; cap integer; current_time_value timestamptz; saved public.auth_attempt_windows%ROWTYPE;
BEGIN
 IF p_key IS NULL OR octet_length(p_key)<>32 OR p_bucket IS NULL THEN RETURN -1; END IF;
 CASE p_bucket
  WHEN 'network' THEN maximum:=120;duration:=interval '5 minutes';cap:=10000;
  WHEN 'login' THEN maximum:=10;duration:=interval '15 minutes';cap:=20000;
  WHEN 'email' THEN maximum:=5;duration:=interval '15 minutes';cap:=20000;
  WHEN 'token' THEN maximum:=5;duration:=interval '15 minutes';cap:=10000;
  WHEN 'reauth' THEN maximum:=10;duration:=interval '15 minutes';cap:=10000;
  WHEN 'workspace' THEN maximum:=120;duration:=interval '1 minute';cap:=20000;
  ELSE RETURN -1;
 END CASE;
 -- Serialize each bounded bucket across replicas; no lock across normal workspace traffic.
 PERFORM pg_advisory_xact_lock(728492,CASE p_bucket WHEN 'network' THEN 1 WHEN 'login' THEN 2 WHEN 'email' THEN 3 WHEN 'token' THEN 4 WHEN 'reauth' THEN 5 ELSE 6 END);
 current_time_value:=clock_timestamp();
 DELETE FROM public.auth_attempt_windows WHERE bucket=p_bucket AND expires_at<=current_time_value;
 SELECT * INTO saved FROM public.auth_attempt_windows WHERE bucket=p_bucket AND key_hash=p_key;
 IF FOUND THEN
  IF saved.attempts>=maximum THEN RETURN greatest(1,ceil(extract(epoch FROM saved.expires_at-current_time_value))::int); END IF;
  UPDATE public.auth_attempt_windows SET attempts=attempts+1 WHERE bucket=p_bucket AND key_hash=p_key;
  RETURN 0;
 END IF;
 IF (SELECT count(*) FROM public.auth_attempt_windows WHERE bucket=p_bucket)>=cap THEN
  RETURN extract(epoch FROM duration)::integer;
 END IF;
 INSERT INTO public.auth_attempt_windows(bucket,key_hash,expires_at,attempts) VALUES(p_bucket,p_key,current_time_value+duration,1);
 RETURN 0;
END $$;

-- Invoke periodically from the runtime. Each call has a fixed server clock,
-- no caller-supplied clock, tenant, retention override, or deletion target.
CREATE FUNCTION public.purge_expired_operational_data()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE cutoff timestamptz:=clock_timestamp(); counts jsonb:='{}'::jsonb; affected integer;
BEGIN
 IF NOT pg_try_advisory_xact_lock(728492,7) THEN RETURN jsonb_build_object('busy',true); END IF;
 WITH expired AS (
  SELECT token_hash FROM public.sessions WHERE expires_at<=cutoff OR last_seen_at<=cutoff-interval '15 minutes'
  ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED
 )
 DELETE FROM public.sessions s USING expired x WHERE s.token_hash=x.token_hash;
 GET DIAGNOSTICS affected=ROW_COUNT; counts:=counts||jsonb_build_object('employerSessions',affected);
 WITH expired AS (
  SELECT token_hash FROM public.student_sessions WHERE expires_at<=cutoff OR last_seen_at<=cutoff-interval '15 minutes'
  ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED
 )
 DELETE FROM public.student_sessions s USING expired x WHERE s.token_hash=x.token_hash;
 GET DIAGNOSTICS affected=ROW_COUNT; counts:=counts||jsonb_build_object('studentSessions',affected);
 -- Expired account actions have no remaining replay authority. Cascading
 -- only their operational email job is intentional; do not touch active leases.
 WITH expired AS (
  SELECT t.token_hash FROM public.account_action_tokens t WHERE t.expires_at<=cutoff
  AND NOT EXISTS(SELECT 1 FROM public.account_email_outbox o WHERE o.token_hash=t.token_hash AND o.lease_until>cutoff)
  ORDER BY t.expires_at LIMIT 500 FOR UPDATE OF t SKIP LOCKED
 )
 DELETE FROM public.account_action_tokens t USING expired x WHERE t.token_hash=x.token_hash;
 GET DIAGNOSTICS affected=ROW_COUNT; counts:=counts||jsonb_build_object('accountActions',affected);
 -- Committed retry receipts survive until their existing explicit expiry.
 WITH expired AS (
  SELECT employer_id,review_id FROM public.employee_import_reviews WHERE expires_at<=cutoff
  ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED
 )
 DELETE FROM public.employee_import_reviews r USING expired x WHERE r.employer_id=x.employer_id AND r.review_id=x.review_id;
 GET DIAGNOSTICS affected=ROW_COUNT; counts:=counts||jsonb_build_object('importReviews',affected);
 -- Preserve invitation delivery metadata; clear secrets even when the email
 -- worker is disabled. Valid and currently leased invitations remain untouched.
 WITH stale AS (
  SELECT d.employer_id,d.id FROM public.delivery_outbox d WHERE d.sent_at IS NULL AND d.failed_at IS NULL
  AND (d.lease_until IS NULL OR d.lease_until<=cutoff)
  AND NOT EXISTS(SELECT 1 FROM public.course_entitlements e
   JOIN public.payment_orders p ON p.employer_id=e.employer_id AND p.request_id=e.request_id
   JOIN public.course_access_tokens t ON t.employer_id=e.employer_id AND t.entitlement_id=e.id
   WHERE e.employer_id=d.employer_id AND e.id=d.entitlement_id AND e.revoked_at IS NULL AND e.claimed_account_id IS NULL
   AND p.status='paid' AND p.stripe_payment_intent_id=e.payment_reference AND t.consumed_at IS NULL AND t.expires_at>cutoff)
  ORDER BY d.next_attempt_at,d.id LIMIT 500 FOR UPDATE OF d SKIP LOCKED
 )
 UPDATE public.delivery_outbox d SET failed_at=cutoff,encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL
 FROM stale x WHERE d.employer_id=x.employer_id AND d.id=x.id;
 GET DIAGNOSTICS affected=ROW_COUNT; counts:=counts||jsonb_build_object('invitationsCleared',affected);
 WITH expired AS (
  SELECT t.token_hash FROM public.course_access_tokens t WHERE t.expires_at<=cutoff
  AND NOT EXISTS(SELECT 1 FROM public.delivery_outbox d WHERE d.employer_id=t.employer_id AND d.entitlement_id=t.entitlement_id AND d.lease_until>cutoff)
  ORDER BY t.expires_at LIMIT 500 FOR UPDATE OF t SKIP LOCKED
 )
 DELETE FROM public.course_access_tokens t USING expired x WHERE t.token_hash=x.token_hash;
 GET DIAGNOSTICS affected=ROW_COUNT; counts:=counts||jsonb_build_object('invitationTokens',affected);
 RETURN counts;
END $$;
REVOKE ALL ON FUNCTION public.purge_expired_operational_data() FROM PUBLIC;
CREATE INDEX IF NOT EXISTS account_action_expiry ON public.account_action_tokens(expires_at);
CREATE INDEX IF NOT EXISTS course_access_token_expiry ON public.course_access_tokens(expires_at);
CREATE INDEX IF NOT EXISTS employee_import_global_expiry ON public.employee_import_reviews(expires_at);
COMMIT;
