-- Shared, short-lived authentication budgets. No raw addresses, account identifiers or tokens.
BEGIN;
CREATE TABLE public.auth_attempt_windows (
 bucket text NOT NULL CHECK(bucket IN ('network','login','email','token','reauth')),
 key_hash bytea NOT NULL CHECK(octet_length(key_hash)=32),
 expires_at timestamptz NOT NULL,
 attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 120),
 PRIMARY KEY(bucket,key_hash)
);
CREATE INDEX auth_attempt_expiry ON public.auth_attempt_windows(bucket,expires_at);
REVOKE ALL ON public.auth_attempt_windows FROM PUBLIC;
CREATE FUNCTION public.claim_auth_attempt(p_bucket text,p_key bytea)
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
  ELSE RETURN -1;
 END CASE;
 -- Serialize each bounded bucket across replicas; no lock across normal workspace traffic.
 PERFORM pg_advisory_xact_lock(728492,CASE p_bucket WHEN 'network' THEN 1 WHEN 'login' THEN 2 WHEN 'email' THEN 3 WHEN 'token' THEN 4 ELSE 5 END);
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
REVOKE ALL ON FUNCTION public.claim_auth_attempt(text,bytea) FROM PUBLIC;
CREATE FUNCTION public.purge_auth_attempt_windows()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 DELETE FROM public.auth_attempt_windows WHERE expires_at<=clock_timestamp()
$$;
REVOKE ALL ON FUNCTION public.purge_auth_attempt_windows() FROM PUBLIC;
-- The employer-specific reset route cannot redeem a non-employer token.
CREATE FUNCTION public.redeem_employer_password_reset(p_hash bytea,p_password_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 THEN RETURN false; END IF;
 PERFORM a.id FROM public.accounts a JOIN public.employer_owners o ON o.account_id=a.id
 JOIN public.account_action_tokens t ON t.account_id=a.id
 WHERE t.token_hash=p_hash AND t.purpose='reset_password' FOR UPDATE OF a;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN public.redeem_account_action(p_hash,'reset_password',p_password_hash);
END $$;
REVOKE ALL ON FUNCTION public.redeem_employer_password_reset(bytea,text) FROM PUBLIC;
-- Bind login to the exact credential that was checked. Hold the account row
-- lock until the session is saved so a concurrent reset cannot resurrect it.
CREATE FUNCTION public.issue_auth_session(p_account uuid,p_password_hash text,p_token_hash bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_account IS NULL OR p_password_hash IS NULL OR p_token_hash IS NULL OR octet_length(p_token_hash)<>32 THEN RETURN false; END IF;
 PERFORM 1 FROM public.accounts WHERE id=p_account AND verified_at IS NOT NULL AND password_hash=p_password_hash FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.sessions(token_hash,account_id,expires_at) VALUES(p_token_hash,p_account,now()+interval '12 hours');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.issue_auth_session(uuid,text,bytea) FROM PUBLIC;
COMMIT;
