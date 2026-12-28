-- Existing employer verification timestamps cannot distinguish the temporary bypass.
-- Activate in a maintenance window after configuring delivery; no mixed-version writers.
BEGIN;
UPDATE public.account_action_tokens t SET consumed_at=now()
 WHERE consumed_at IS NULL AND EXISTS(SELECT 1 FROM public.employer_owners o WHERE o.account_id=t.account_id);
DELETE FROM public.sessions s WHERE EXISTS(SELECT 1 FROM public.employer_owners o WHERE o.account_id=s.account_id);
UPDATE public.accounts a SET verified_at=NULL
 WHERE EXISTS(SELECT 1 FROM public.employer_owners o WHERE o.account_id=a.id);
-- Employer activation requires a new password chosen by the link holder. A
-- pre-registered account must not retain a password known to a different person.
CREATE OR REPLACE FUNCTION public.redeem_account_action(p_hash bytea,p_purpose text,p_password_hash text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid; verified timestamptz; employer_account boolean;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 OR p_purpose IS NULL OR p_purpose NOT IN ('verify_email','reset_password') THEN RETURN false; END IF;
 SELECT account_id INTO target FROM public.account_action_tokens WHERE token_hash=p_hash AND purpose=p_purpose;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT verified_at INTO verified FROM public.accounts WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT EXISTS(SELECT 1 FROM public.employer_owners WHERE account_id=target) INTO employer_account;
 IF p_purpose='verify_email' THEN
  IF verified IS NOT NULL THEN RETURN false; END IF;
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
 UPDATE public.account_action_tokens SET consumed_at=now() WHERE account_id=target AND consumed_at IS NULL;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.redeem_account_action(bytea,text,text) FROM PUBLIC;
COMMIT;
