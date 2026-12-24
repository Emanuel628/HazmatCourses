BEGIN;
CREATE FUNCTION public.lease_account_email()
RETURNS TABLE(id uuid,token_hash bytea,encrypted_payload bytea,lease_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.account_email_outbox o SET failed_at=now(),lease_id=NULL,lease_until=NULL,encrypted_payload=decode(repeat('00',30),'hex')
 WHERE o.sent_at IS NULL AND o.failed_at IS NULL AND (o.lease_until IS NULL OR o.lease_until<=now())
 AND (o.attempts>=5 OR NOT EXISTS(SELECT 1 FROM public.account_action_tokens t WHERE t.token_hash=o.token_hash AND t.consumed_at IS NULL AND t.expires_at>now()));
 RETURN QUERY
 WITH candidate AS (
 SELECT o.id FROM public.account_email_outbox o JOIN public.account_action_tokens t ON t.token_hash=o.token_hash
 WHERE o.sent_at IS NULL AND o.failed_at IS NULL AND o.attempts<5 AND o.next_attempt_at<=now()
 AND (o.lease_until IS NULL OR o.lease_until<=now()) AND t.consumed_at IS NULL AND t.expires_at>now()
 ORDER BY o.next_attempt_at,o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED
 )
 UPDATE public.account_email_outbox o SET attempts=o.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes'
 FROM candidate c WHERE o.id=c.id RETURNING o.id,o.token_hash,o.encrypted_payload,o.lease_id;
END $$;
CREATE FUNCTION public.finish_account_email(p_id uuid,p_lease uuid,p_sent boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_sent IS NULL THEN RETURN false; END IF;
 UPDATE public.account_email_outbox o SET
 sent_at=CASE WHEN p_sent THEN now() ELSE NULL END,
 failed_at=CASE WHEN NOT p_sent AND o.attempts>=5 THEN now() ELSE NULL END,
 encrypted_payload=CASE WHEN p_sent OR o.attempts>=5 THEN decode(repeat('00',30),'hex') ELSE o.encrypted_payload END,
 next_attempt_at=now()+interval '30 seconds'*power(2,o.attempts-1),
 lease_id=NULL,lease_until=NULL
 WHERE o.id=p_id AND o.lease_id=p_lease AND o.lease_until>now() AND o.sent_at IS NULL AND o.failed_at IS NULL;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.lease_account_email(),public.finish_account_email(uuid,uuid,boolean) FROM PUBLIC;
COMMIT;
