-- Student identities are explicit, never inferred from employer ownership or local practice.
BEGIN;
CREATE TABLE public.student_accounts (
 account_id uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
 first_name text NOT NULL CHECK(char_length(btrim(first_name)) BETWEEN 1 AND 80),
 last_name text NOT NULL CHECK(char_length(btrim(last_name)) BETWEEN 1 AND 80)
);
CREATE TABLE public.student_sessions (
 token_hash bytea PRIMARY KEY CHECK(octet_length(token_hash)=32),
 account_id uuid NOT NULL REFERENCES public.student_accounts(account_id) ON DELETE CASCADE,
 last_seen_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL
);
CREATE INDEX student_sessions_account ON public.student_sessions(account_id);
CREATE INDEX student_sessions_expiry ON public.student_sessions(expires_at);
CREATE INDEX student_entitlement_account ON public.course_entitlements(claimed_account_id) WHERE revoked_at IS NULL;
REVOKE ALL ON public.student_accounts,public.student_sessions FROM PUBLIC;

CREATE FUNCTION public.register_student(p_email text,p_hash text,p_first text,p_last text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
BEGIN
 IF p_email IS NULL OR p_email<>lower(btrim(p_email)) OR char_length(p_email) NOT BETWEEN 3 AND 254
 OR p_hash IS NULL OR p_hash !~ '^scrypt-v1[$][a-f0-9]{32}[$][a-f0-9]{64}$'
 OR p_first IS NULL OR char_length(btrim(p_first)) NOT BETWEEN 1 AND 80
 OR p_last IS NULL OR char_length(btrim(p_last)) NOT BETWEEN 1 AND 80 THEN RETURN false; END IF;
 INSERT INTO public.accounts(email,password_hash) VALUES(p_email,p_hash) ON CONFLICT DO NOTHING RETURNING id INTO target;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.student_accounts(account_id,first_name,last_name) VALUES(target,btrim(p_first),btrim(p_last));
 RETURN true;
END $$;

-- Require the email holder to choose the activation password for students as
-- for employers; pre-registration must never confer access to the mailbox owner.
CREATE OR REPLACE FUNCTION public.redeem_account_action(p_hash bytea,p_purpose text,p_password_hash text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid; verified timestamptz; employer_account boolean;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 OR p_purpose IS NULL OR p_purpose NOT IN ('verify_email','reset_password') THEN RETURN false; END IF;
 SELECT account_id INTO target FROM public.account_action_tokens WHERE token_hash=p_hash AND purpose=p_purpose;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT verified_at INTO verified FROM public.accounts WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT (EXISTS(SELECT 1 FROM public.employer_owners WHERE account_id=target) OR EXISTS(SELECT 1 FROM public.student_accounts WHERE account_id=target)) INTO employer_account;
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
 DELETE FROM public.student_sessions WHERE account_id=target;
 UPDATE public.account_action_tokens SET consumed_at=now() WHERE account_id=target AND consumed_at IS NULL;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.redeem_account_action(bytea,text,text) FROM PUBLIC;

CREATE FUNCTION public.redeem_role_account_action(p_hash bytea,p_purpose text,p_password_hash text,p_role text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_role IS NULL OR p_role NOT IN ('student','employer') THEN RETURN false; END IF;
 PERFORM a.id FROM public.accounts a JOIN public.account_action_tokens t ON t.account_id=a.id
 WHERE t.token_hash=p_hash AND t.purpose=p_purpose
 AND ((p_role='student' AND EXISTS(SELECT 1 FROM public.student_accounts s WHERE s.account_id=a.id))
 OR (p_role='employer' AND EXISTS(SELECT 1 FROM public.employer_owners o WHERE o.account_id=a.id)))
 FOR UPDATE OF a;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN public.redeem_account_action(p_hash,p_purpose,p_password_hash);
END $$;

CREATE FUNCTION public.issue_student_session(p_account uuid,p_password_hash text,p_token_hash bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_token_hash IS NULL OR octet_length(p_token_hash)<>32 THEN RETURN false; END IF;
 PERFORM a.id FROM public.accounts a JOIN public.student_accounts s ON s.account_id=a.id
 WHERE a.id=p_account AND a.verified_at IS NOT NULL AND a.password_hash=p_password_hash FOR UPDATE OF a;
 IF NOT FOUND THEN RETURN false; END IF;
 DELETE FROM public.student_sessions WHERE account_id=p_account AND expires_at<=now();
 INSERT INTO public.student_sessions(token_hash,account_id,expires_at) VALUES(p_token_hash,p_account,now()+interval '12 hours');
 RETURN true;
END $$;

CREATE FUNCTION public.student_session_account(p_hash bytea,p_touch boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
BEGIN
 IF p_hash IS NULL OR octet_length(p_hash)<>32 THEN RETURN NULL; END IF;
 IF p_touch THEN
  UPDATE public.student_sessions s SET last_seen_at=now() FROM public.accounts a
  WHERE s.token_hash=p_hash AND a.id=s.account_id AND a.verified_at IS NOT NULL
  AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes' RETURNING s.account_id INTO target;
 ELSE
  SELECT s.account_id INTO target FROM public.student_sessions s JOIN public.accounts a ON a.id=s.account_id
  WHERE s.token_hash=p_hash AND a.verified_at IS NOT NULL AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes';
 END IF;
 RETURN target;
END $$;
CREATE FUNCTION public.revoke_student_session(p_hash bytea)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 DELETE FROM public.student_sessions WHERE token_hash=p_hash
$$;

-- Only the verified student matching the immutable enrollment email can redeem.
-- The token row and entitlement row are locked; payment must be recorded and
-- neither revocation nor a previous claim can be undone by replay.
CREATE FUNCTION public.claim_student_entitlement(p_session bytea,p_invite bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE learner uuid; own_email text; tenant uuid; entitlement uuid;
BEGIN
 learner:=public.student_session_account(p_session,true);
 IF learner IS NULL OR p_invite IS NULL OR octet_length(p_invite)<>32 THEN RETURN false; END IF;
 SELECT email INTO own_email FROM public.accounts WHERE id=learner AND verified_at IS NOT NULL;
 SELECT t.employer_id,t.entitlement_id INTO tenant,entitlement
 FROM public.course_access_tokens t JOIN public.course_entitlements e ON e.employer_id=t.employer_id AND e.id=t.entitlement_id
 JOIN public.enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
 JOIN public.payment_orders p ON p.employer_id=e.employer_id AND p.request_id=e.request_id
 WHERE t.token_hash=p_invite AND t.consumed_at IS NULL AND t.expires_at>now()
 AND e.claimed_account_id IS NULL AND e.revoked_at IS NULL AND lower(r.learner_email)=lower(own_email)
 AND p.status='paid' AND p.paid_at IS NOT NULL AND p.stripe_payment_intent_id=e.payment_reference
 AND EXISTS(SELECT 1 FROM public.payment_events v WHERE v.employer_id=p.employer_id AND v.order_id=p.id
 AND v.event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded'))
 FOR UPDATE OF t,e,p;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.course_entitlements SET claimed_account_id=learner WHERE employer_id=tenant AND id=entitlement;
 UPDATE public.course_access_tokens SET consumed_at=now() WHERE token_hash=p_invite;
 RETURN true;
END $$;

CREATE FUNCTION public.student_course_access(p_session bytea,p_touch boolean)
RETURNS TABLE(authenticated boolean,course_key text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE learner uuid;
BEGIN
 learner:=public.student_session_account(p_session,p_touch);
 IF learner IS NULL THEN RETURN QUERY SELECT false,NULL::text; RETURN; END IF;
 RETURN QUERY SELECT true,NULL::text;
 RETURN QUERY SELECT DISTINCT true,r.course_key FROM public.course_entitlements e
 JOIN public.enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
 JOIN public.accounts a ON a.id=learner AND a.verified_at IS NOT NULL AND lower(a.email)=lower(r.learner_email)
 JOIN public.payment_orders p ON p.employer_id=e.employer_id AND p.request_id=e.request_id
 WHERE e.claimed_account_id=learner AND e.revoked_at IS NULL
 AND p.status='paid' AND p.paid_at IS NOT NULL AND p.stripe_payment_intent_id=e.payment_reference
 AND EXISTS(SELECT 1 FROM public.payment_events v WHERE v.employer_id=p.employer_id AND v.order_id=p.id
 AND v.event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded'));
END $$;
REVOKE ALL ON FUNCTION public.register_student(text,text,text,text),public.redeem_role_account_action(bytea,text,text,text),
 public.issue_student_session(uuid,text,bytea),public.student_session_account(bytea,boolean),public.revoke_student_session(bytea),
 public.claim_student_entitlement(bytea,bytea),public.student_course_access(bytea,boolean) FROM PUBLIC;
COMMIT;
