BEGIN;
CREATE TABLE public.account_email_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 token_hash bytea NOT NULL UNIQUE REFERENCES public.account_action_tokens(token_hash) ON DELETE CASCADE,
 encrypted_payload bytea NOT NULL CHECK(octet_length(encrypted_payload) BETWEEN 30 AND 16384),
 created_at timestamptz NOT NULL DEFAULT now(),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 lease_id uuid,
 lease_until timestamptz,
 sent_at timestamptz,
 failed_at timestamptz,
 CHECK((lease_id IS NULL)=(lease_until IS NULL)),
 CHECK(sent_at IS NULL OR failed_at IS NULL)
);
CREATE INDEX account_email_pending_idx ON public.account_email_outbox(next_attempt_at) WHERE sent_at IS NULL AND failed_at IS NULL;
REVOKE ALL ON public.account_email_outbox FROM PUBLIC;
CREATE FUNCTION public.queue_account_email(p_account uuid,p_purpose text,p_hash bytea,p_payload bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_payload IS NULL OR octet_length(p_payload) NOT BETWEEN 30 AND 16384 THEN RETURN false; END IF;
 IF NOT public.issue_account_action(p_account,p_purpose,p_hash) THEN RETURN false; END IF;
 INSERT INTO public.account_email_outbox(token_hash,encrypted_payload) VALUES(p_hash,p_payload);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.queue_account_email(uuid,text,bytea,bytea) FROM PUBLIC;
COMMIT;
