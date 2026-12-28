-- Durable checkout attempt identity; no Stripe calls, prices or releases seeded.
BEGIN;
ALTER TABLE public.payment_orders ADD COLUMN checkout_revision text CHECK(checkout_revision ~ '^[a-f0-9]{16}$'),
 ADD COLUMN processor_live boolean,
 ADD COLUMN stripe_charge_id text UNIQUE CHECK(stripe_charge_id IS NULL OR stripe_charge_id ~ '^ch_[A-Za-z0-9_]+$');
CREATE TABLE public.payment_checkout_attempts (
 employer_id uuid NOT NULL,
 order_id uuid NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 session_id text UNIQUE CHECK(session_id IS NULL OR session_id ~ '^cs_(test|live)_[A-Za-z0-9]+$'),
 expired_at timestamptz,
 PRIMARY KEY(employer_id,id),
 FOREIGN KEY(employer_id,order_id) REFERENCES public.payment_orders(employer_id,id),
 CHECK(expired_at IS NULL OR (session_id IS NOT NULL AND expired_at>=created_at))
);
CREATE UNIQUE INDEX payment_one_open_attempt ON public.payment_checkout_attempts(employer_id,order_id) WHERE expired_at IS NULL;
ALTER TABLE public.payment_checkout_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_checkout_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_attempt_tenant ON public.payment_checkout_attempts USING(employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)
 WITH CHECK(employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
REVOKE ALL ON public.payment_checkout_attempts FROM PUBLIC;

-- Cross-tenant lookup is limited to a stored server-created attempt or a
-- verified processor payment intent. Only the dedicated payment worker may call.
CREATE FUNCTION public.lookup_checkout_attempt(p_attempt uuid)
RETURNS TABLE(tenant uuid,order_id uuid) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT employer_id,order_id FROM public.payment_checkout_attempts WHERE id=p_attempt
$$;
CREATE FUNCTION public.lookup_payment_intent(p_intent text)
RETURNS TABLE(tenant uuid,order_id uuid) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT employer_id,id FROM public.payment_orders WHERE stripe_payment_intent_id=p_intent
$$;
-- Clear impossible deliveries without leaking recipients; a still-valid lease
-- may finish, but the claim boundary independently rejects refunds/revocations.
CREATE FUNCTION public.next_invitation_tenant()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE tenant uuid;
BEGIN
 UPDATE public.delivery_outbox d SET failed_at=now(),encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL
 WHERE d.sent_at IS NULL AND d.failed_at IS NULL AND (d.lease_until IS NULL OR d.lease_until<=now())
 AND (d.attempts>=5 OR NOT EXISTS(
  SELECT 1 FROM public.course_entitlements e JOIN public.payment_orders p ON p.employer_id=e.employer_id AND p.request_id=e.request_id
  JOIN public.course_access_tokens t ON t.employer_id=e.employer_id AND t.entitlement_id=e.id
  WHERE e.employer_id=d.employer_id AND e.id=d.entitlement_id AND e.revoked_at IS NULL AND e.claimed_account_id IS NULL
  AND p.status='paid' AND p.stripe_payment_intent_id=e.payment_reference AND t.consumed_at IS NULL AND t.expires_at>now()));
 SELECT d.employer_id INTO tenant FROM public.delivery_outbox d WHERE d.sent_at IS NULL AND d.failed_at IS NULL
 AND d.next_attempt_at<=now() AND d.attempts<5 AND (d.lease_until IS NULL OR d.lease_until<=now())
 ORDER BY d.next_attempt_at,d.id LIMIT 1;
 RETURN tenant;
END $$;
REVOKE ALL ON FUNCTION public.lookup_checkout_attempt(uuid),public.lookup_payment_intent(text),public.next_invitation_tenant() FROM PUBLIC;
COMMIT;
