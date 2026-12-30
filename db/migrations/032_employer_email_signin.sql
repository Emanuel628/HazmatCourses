-- Verify an employer email and issue the verifying browser's session atomically.
BEGIN;
ALTER TABLE public.accounts ADD COLUMN employer_password_setup_required boolean NOT NULL DEFAULT false
 CHECK (NOT employer_password_setup_required OR account_role='employer');

CREATE FUNCTION public.verify_employer_email_session(p_hash bytea,p_session_hash bytea,p_registration_account uuid,p_replacement_hash text,p_previous_session bytea)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid; existing_hash text; verified timestamptz; keep_password boolean; next_hash text;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 OR p_session_hash IS NULL OR octet_length(p_session_hash)<>32
 OR p_replacement_hash IS NULL OR p_replacement_hash !~ '^scrypt-v1[$][a-f0-9]{32}[$][a-f0-9]{64}$'
 OR (p_previous_session IS NOT NULL AND octet_length(p_previous_session)<>32) THEN RETURN NULL; END IF;
 SELECT a.id,a.password_hash,a.verified_at INTO target,existing_hash,verified
 FROM public.accounts a JOIN public.employer_owners o ON o.account_id=a.id
 JOIN public.account_action_tokens t ON t.account_id=a.id
 WHERE a.account_role='employer' AND t.token_hash=p_hash AND t.purpose='verify_email'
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
REVOKE ALL ON FUNCTION public.verify_employer_email_session(bytea,bytea,uuid,text,bytea) FROM PUBLIC;

-- Existing recovery remains the way to establish a future sign-in credential
-- when verification occurred without registration-browser proof.
CREATE OR REPLACE FUNCTION public.redeem_employer_password_reset(p_hash bytea,p_password_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 THEN RETURN false; END IF;
 SELECT a.id INTO target FROM public.accounts a JOIN public.employer_owners o ON o.account_id=a.id
 JOIN public.account_action_tokens t ON t.account_id=a.id
 WHERE a.account_role='employer' AND t.token_hash=p_hash AND t.purpose='reset_password' FOR UPDATE OF a;
 IF NOT FOUND THEN RETURN false; END IF;
 IF NOT public.redeem_account_action(p_hash,'reset_password',p_password_hash) THEN RETURN false; END IF;
 UPDATE public.accounts SET employer_password_setup_required=false WHERE id=target;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.redeem_employer_password_reset(bytea,text) FROM PUBLIC;
COMMIT;
