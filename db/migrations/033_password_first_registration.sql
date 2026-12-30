-- Allow new password-created portal accounts to use their own dashboard before email confirmation.
-- Do not reactivate pre-existing unverified identities or change existing credential hashes.
BEGIN;
ALTER TABLE public.accounts ADD COLUMN password_login_enabled boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.issue_auth_session(p_account uuid,p_password_hash text,p_token_hash bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_account IS NULL OR p_password_hash IS NULL OR p_token_hash IS NULL OR octet_length(p_token_hash)<>32 THEN RETURN false; END IF;
 PERFORM a.id FROM public.accounts a JOIN public.employer_owners o ON o.account_id=a.id
 WHERE a.id=p_account AND a.account_role='employer' AND (a.verified_at IS NOT NULL OR a.password_login_enabled) AND a.password_hash=p_password_hash FOR UPDATE OF a;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.sessions(token_hash,account_id,expires_at) VALUES(p_token_hash,p_account,now()+interval '12 hours');
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.issue_student_session(p_account uuid,p_password_hash text,p_token_hash bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_token_hash IS NULL OR octet_length(p_token_hash)<>32 THEN RETURN false; END IF;
 PERFORM a.id FROM public.accounts a JOIN public.student_accounts s ON s.account_id=a.id
 WHERE a.id=p_account AND (a.verified_at IS NOT NULL OR a.password_login_enabled) AND a.account_role='student' AND a.password_hash=p_password_hash FOR UPDATE OF a;
 IF NOT FOUND THEN RETURN false; END IF;
 DELETE FROM public.student_sessions WHERE account_id=p_account AND expires_at<=now();
 INSERT INTO public.student_sessions(token_hash,account_id,expires_at) VALUES(p_token_hash,p_account,now()+interval '12 hours');
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.student_session_account(p_hash bytea,p_touch boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 THEN RETURN NULL; END IF;
 IF p_touch THEN
  UPDATE public.student_sessions s SET last_seen_at=now() FROM public.accounts a
  WHERE s.token_hash=p_hash AND a.id=s.account_id AND (a.verified_at IS NOT NULL OR a.password_login_enabled) AND a.account_role='student'
  AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes' RETURNING s.account_id INTO target;
 ELSE
  SELECT s.account_id INTO target FROM public.student_sessions s JOIN public.accounts a ON a.id=s.account_id
  WHERE s.token_hash=p_hash AND (a.verified_at IS NOT NULL OR a.password_login_enabled) AND a.account_role='student' AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes';
 END IF;
 RETURN target;
END $$;
CREATE OR REPLACE FUNCTION public.update_employer_company_profile(p_token_hash bytea,p_expected_version bigint,p_company text)
RETURNS TABLE(outcome text,company text,version text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE
 target_employer uuid;
 actor uuid;
 recent boolean;
 old_name text;
 old_version bigint;
BEGIN
 IF p_token_hash IS NULL OR octet_length(p_token_hash)<>32 OR p_expected_version IS NULL OR p_expected_version<1
  OR p_company IS NULL OR char_length(p_company) NOT BETWEEN 1 AND 120 OR p_company<>btrim(p_company)
  OR p_company ~ '[[:cntrl:]]' THEN
  RETURN QUERY SELECT 'INVALID_PROFILE'::text,NULL::text,NULL::text; RETURN;
 END IF;
 SELECT o.employer_id,s.account_id,coalesce(s.reauthenticated_at>clock_timestamp()-interval '5 minutes',false)
 INTO target_employer,actor,recent
 FROM public.sessions s JOIN public.accounts a ON a.id=s.account_id JOIN public.employer_owners o ON o.account_id=a.id
 WHERE s.token_hash=p_token_hash AND s.expires_at>clock_timestamp() AND s.last_seen_at>clock_timestamp()-interval '15 minutes'
  AND (a.verified_at IS NOT NULL OR a.password_login_enabled) FOR SHARE OF s;
 IF NOT FOUND THEN RETURN QUERY SELECT 'UNAUTHENTICATED'::text,NULL::text,NULL::text; RETURN; END IF;
 IF NOT recent THEN RETURN QUERY SELECT 'REAUTH_REQUIRED'::text,NULL::text,NULL::text; RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target_employer::text,0));
 SELECT e.name,e.profile_version INTO old_name,old_version FROM public.employers e WHERE e.id=target_employer FOR UPDATE;
 IF NOT FOUND THEN RETURN QUERY SELECT 'UNAUTHENTICATED'::text,NULL::text,NULL::text; RETURN; END IF;
 IF old_version<>p_expected_version THEN RETURN QUERY SELECT 'PROFILE_CONFLICT'::text,NULL::text,NULL::text; RETURN; END IF;
 IF old_name=p_company THEN RETURN QUERY SELECT 'ok'::text,old_name,old_version::text; RETURN; END IF;
 UPDATE public.employers e SET name=p_company,profile_version=e.profile_version+1 WHERE e.id=target_employer
  RETURNING e.name,e.profile_version INTO old_name,old_version;
 PERFORM set_config('app.employer_id',target_employer::text,true);
 INSERT INTO public.employer_audit_events(employer_id,actor_id,event_type,affected_count)
 VALUES(target_employer,actor,'company.profile_changed',1);
 RETURN QUERY SELECT 'ok'::text,old_name,old_version::text;
END;
$$;
CREATE OR REPLACE FUNCTION public.forklift_practical_owner(p_session bytea)
RETURNS TABLE(tenant uuid,actor uuid) LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT o.employer_id,a.id FROM public.sessions s JOIN public.accounts a ON a.id=s.account_id
 JOIN public.employer_owners o ON o.account_id=a.id
 WHERE s.token_hash=p_session AND octet_length(p_session)=32 AND s.expires_at>now()
 AND s.last_seen_at>now()-interval '15 minutes' AND (a.verified_at IS NOT NULL OR a.password_login_enabled) AND a.account_role='employer'
$$;
CREATE FUNCTION public.register_student_open(p_email text,p_hash text,p_first text,p_last text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
BEGIN
 IF p_email IS NULL OR p_email<>lower(btrim(p_email)) OR char_length(p_email) NOT BETWEEN 3 AND 254
 OR p_hash IS NULL OR p_hash !~ '^scrypt-v1[$][a-f0-9]{32}[$][a-f0-9]{64}$'
 OR p_first IS NULL OR char_length(btrim(p_first)) NOT BETWEEN 1 AND 80
 OR p_last IS NULL OR char_length(btrim(p_last)) NOT BETWEEN 1 AND 80 THEN RETURN NULL; END IF;
 INSERT INTO public.accounts(email,password_hash,account_role,password_login_enabled) VALUES(p_email,p_hash,'student',true) ON CONFLICT DO NOTHING RETURNING id INTO target;
 IF NOT FOUND THEN RETURN NULL; END IF;
 INSERT INTO public.student_accounts(account_id,first_name,last_name) VALUES(target,btrim(p_first),btrim(p_last));
 RETURN target;
END $$;

-- Confirm mailbox ownership only when the current portal session matches the token.
-- Neither a link alone nor an existing session alone can verify a new account.
CREATE FUNCTION public.verify_signed_in_email(p_hash bytea,p_session bytea,p_role text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid; who uuid;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 OR p_session IS NULL OR octet_length(p_session)<>32 OR p_role NOT IN ('student','employer') THEN RETURN false; END IF;
 IF p_role='student' THEN
  who:=public.student_session_account(p_session,false);
 ELSE
  SELECT s.account_id INTO who FROM public.sessions s JOIN public.accounts a ON a.id=s.account_id JOIN public.employer_owners o ON o.account_id=a.id
  WHERE s.token_hash=p_session AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes' AND a.account_role='employer'
  AND (a.verified_at IS NOT NULL OR a.password_login_enabled);
 END IF;
 IF who IS NULL THEN RETURN false; END IF;
 SELECT a.id INTO target FROM public.accounts a JOIN public.account_action_tokens t ON t.account_id=a.id
 WHERE a.id=who AND a.account_role=p_role AND a.verified_at IS NULL AND t.token_hash=p_hash AND t.purpose='verify_email'
 AND t.consumed_at IS NULL AND t.expires_at>now() FOR UPDATE OF a;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.account_action_tokens SET consumed_at=now() WHERE token_hash=p_hash AND consumed_at IS NULL AND expires_at>now();
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.accounts SET verified_at=now() WHERE id=target;
 UPDATE public.account_action_tokens SET consumed_at=now() WHERE account_id=target AND purpose='verify_email' AND consumed_at IS NULL;
 RETURN true;
END $$;

-- Old pending student identities had no sign-in session. Their original link
-- can activate them, but must never preserve an untrusted pre-registration password.
CREATE FUNCTION public.verify_legacy_student_email_session(p_hash bytea,p_session bytea,p_replacement_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 OR p_session IS NULL OR octet_length(p_session)<>32 OR p_replacement_hash IS NULL THEN RETURN false; END IF;
 SELECT a.id INTO target FROM public.accounts a JOIN public.student_accounts s ON s.account_id=a.id
 JOIN public.account_action_tokens t ON t.account_id=a.id WHERE a.account_role='student' AND NOT a.password_login_enabled
 AND a.verified_at IS NULL AND t.token_hash=p_hash AND t.purpose='verify_email' AND t.consumed_at IS NULL AND t.expires_at>now() FOR UPDATE OF a;
 IF NOT FOUND THEN RETURN false; END IF;
 IF NOT public.redeem_role_account_action(p_hash,'verify_email',p_replacement_hash,'student') THEN RETURN false; END IF;
 IF NOT public.issue_student_session(target,p_replacement_hash,p_session) THEN RAISE EXCEPTION 'Student verification session unavailable'; END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.register_student_open(text,text,text,text),public.verify_signed_in_email(bytea,bytea,text),public.verify_legacy_student_email_session(bytea,bytea,text) FROM PUBLIC;
CREATE OR REPLACE FUNCTION public.verify_employer_email_session(p_hash bytea,p_session_hash bytea,p_registration_account uuid,p_replacement_hash text,p_previous_session bytea)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid; existing_hash text; verified timestamptz; keep_password boolean; next_hash text;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 OR p_session_hash IS NULL OR octet_length(p_session_hash)<>32
 OR p_replacement_hash IS NULL OR p_replacement_hash !~ '^scrypt-v1[$][a-f0-9]{32}[$][a-f0-9]{64}$'
 OR (p_previous_session IS NOT NULL AND octet_length(p_previous_session)<>32) THEN RETURN NULL; END IF;
 SELECT a.id,a.password_hash,a.verified_at INTO target,existing_hash,verified
 FROM public.accounts a JOIN public.employer_owners o ON o.account_id=a.id
 JOIN public.account_action_tokens t ON t.account_id=a.id
 WHERE a.account_role='employer' AND NOT a.password_login_enabled AND t.token_hash=p_hash AND t.purpose='verify_email'
 AND t.consumed_at IS NULL AND t.expires_at>now() FOR UPDATE OF a;
 IF NOT FOUND OR verified IS NOT NULL THEN RETURN NULL; END IF;
 -- Only the server-validated, signed registration-browser cookie can authorize
 -- retaining the pre-verification password. A link alone grants a session,
 -- never converts another person's pre-registration credential into a login.
 keep_password:=coalesce(p_registration_account=target,false)
  AND existing_hash ~ '^scrypt-v1[$][a-f0-9]{32}[$][a-f0-9]{64}$';
 next_hash:=CASE WHEN keep_password THEN existing_hash ELSE p_replacement_hash END;
 IF NOT public.redeem_role_account_action(p_hash,'verify_email',next_hash,'employer') THEN RETURN NULL; END IF;
 UPDATE public.accounts SET employer_password_setup_required=NOT keep_password WHERE id=target;
 IF NOT public.issue_auth_session(target,next_hash,p_session_hash) THEN RAISE EXCEPTION 'Employer verification session unavailable'; END IF;
 IF p_previous_session IS NOT NULL AND p_previous_session<>p_session_hash THEN
  DELETE FROM public.sessions WHERE token_hash=p_previous_session;
 END IF;
 RETURN CASE WHEN keep_password THEN 'verified' ELSE 'password_setup_required' END;
END $$;
CREATE OR REPLACE FUNCTION public.redeem_account_action(p_hash bytea,p_purpose text,p_password_hash text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid; verified timestamptz; employer_account boolean; open_login boolean;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 OR p_purpose IS NULL OR p_purpose NOT IN ('verify_email','reset_password') THEN RETURN false; END IF;
 SELECT account_id INTO target FROM public.account_action_tokens WHERE token_hash=p_hash AND purpose=p_purpose;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT verified_at,password_login_enabled INTO verified,open_login FROM public.accounts WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT (EXISTS(SELECT 1 FROM public.employer_owners WHERE account_id=target) OR EXISTS(SELECT 1 FROM public.student_accounts WHERE account_id=target)) INTO employer_account;
 IF p_purpose='verify_email' THEN
  IF verified IS NOT NULL OR open_login THEN RETURN false; END IF;
  IF employer_account THEN
   IF p_password_hash IS NULL OR p_password_hash !~ '^scrypt-v1[$][a-f0-9]{32}[$][a-f0-9]{64}$' THEN RETURN false; END IF;
  ELSIF p_password_hash IS NOT NULL THEN RETURN false;
  END IF;
 ELSE
  IF verified IS NULL OR p_password_hash IS NULL OR p_password_hash !~ '^scrypt-v1[$][a-f0-9]{32}[$][a-f0-9]{64}$' THEN RETURN false; END IF;
 END IF;
 UPDATE public.account_action_tokens SET consumed_at=now() WHERE token_hash=p_hash AND account_id=target AND purpose=p_purpose AND consumed_at IS NULL AND expires_at>now();
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_purpose='verify_email' THEN
  UPDATE public.accounts SET verified_at=now(),password_hash=coalesce(p_password_hash,password_hash) WHERE id=target;
 ELSE
  UPDATE public.accounts SET password_hash=p_password_hash WHERE id=target;
 END IF;
 -- Revoke existing sessions and invalidate both action purposes after a credential change.
 DELETE FROM public.sessions WHERE account_id=target;
 DELETE FROM public.student_sessions WHERE account_id=target;
 UPDATE public.account_action_tokens SET consumed_at=now() WHERE account_id=target AND consumed_at IS NULL;
 RETURN true;
END $$;
COMMIT;
