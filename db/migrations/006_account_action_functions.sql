BEGIN;
CREATE FUNCTION public.issue_account_action(p_account uuid,p_purpose text,p_hash bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE verified timestamptz;
BEGIN
 IF p_purpose IS NULL OR p_purpose NOT IN ('verify_email','reset_password') OR p_hash IS NULL OR octet_length(p_hash)<>32 THEN RETURN false; END IF;
 SELECT verified_at INTO verified FROM public.accounts WHERE id=p_account FOR UPDATE;
 IF NOT FOUND OR (p_purpose='verify_email' AND verified IS NOT NULL) OR (p_purpose='reset_password' AND verified IS NULL) THEN RETURN false; END IF;
 UPDATE public.account_action_tokens SET consumed_at=now() WHERE account_id=p_account AND purpose=p_purpose AND consumed_at IS NULL;
 INSERT INTO public.account_action_tokens(token_hash,account_id,purpose,expires_at) VALUES(p_hash,p_account,p_purpose,now()+CASE WHEN p_purpose='verify_email' THEN interval '24 hours' ELSE interval '30 minutes' END);
 RETURN true;
END $$;
CREATE FUNCTION public.redeem_account_action(p_hash bytea,p_purpose text,p_password_hash text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 OR p_purpose IS NULL OR p_purpose NOT IN ('verify_email','reset_password') THEN RETURN false; END IF;
 IF p_purpose='reset_password' AND (p_password_hash IS NULL OR p_password_hash !~ '^scrypt-v1[$][a-f0-9]{32}[$][a-f0-9]{64}$') THEN RETURN false; END IF;
 IF p_purpose='verify_email' AND p_password_hash IS NOT NULL THEN RETURN false; END IF;
 SELECT account_id INTO target FROM public.account_action_tokens WHERE token_hash=p_hash AND purpose=p_purpose;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.accounts WHERE id=target FOR UPDATE;
 UPDATE public.account_action_tokens SET consumed_at=now() WHERE token_hash=p_hash AND account_id=target AND purpose=p_purpose AND consumed_at IS NULL AND expires_at>now();
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_purpose='verify_email' THEN
  UPDATE public.accounts SET verified_at=now() WHERE id=target AND verified_at IS NULL;
 ELSE
  UPDATE public.accounts SET password_hash=p_password_hash WHERE id=target AND verified_at IS NOT NULL;
  DELETE FROM public.sessions WHERE account_id=target;
 END IF;
 UPDATE public.account_action_tokens SET consumed_at=now() WHERE account_id=target AND purpose=p_purpose AND consumed_at IS NULL;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.issue_account_action(uuid,text,bytea) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.redeem_account_action(bytea,text,text) FROM PUBLIC;
COMMIT;
