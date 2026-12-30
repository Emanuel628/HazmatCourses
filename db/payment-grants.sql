-- Run as the migration administrator after creating a dedicated hazmat_payments
-- LOGIN role with its own secret. Never give the employer runtime membership.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='hazmat_payments' AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication) THEN RAISE EXCEPTION 'Missing or unsafe payment role'; END IF;
 IF EXISTS(SELECT 1 FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname='hazmat_payments')) THEN RAISE EXCEPTION 'Payment role must not inherit roles'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class WHERE relowner=(SELECT oid FROM pg_roles WHERE rolname='hazmat_payments')) THEN RAISE EXCEPTION 'Payment role must not own relations'; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO hazmat_payments;
GRANT SELECT(account_id,employer_id) ON employer_owners TO hazmat_payments;
-- Checkout authorization accepts password-first employer sessions from migration 033.
-- No other account data or account mutation privileges are needed by this role.
GRANT SELECT(id,verified_at,password_login_enabled) ON accounts TO hazmat_payments;
GRANT SELECT(token_hash,account_id,expires_at,last_seen_at) ON sessions TO hazmat_payments;
GRANT SELECT(course_key,curriculum_revision) ON approved_learning_releases TO hazmat_payments;
GRANT SELECT ON enrollment_requests,payment_orders,payment_events,payment_checkout_attempts,course_entitlements,course_access_tokens,delivery_outbox TO hazmat_payments;
GRANT INSERT(employer_id,request_id,amount_minor,currency,checkout_revision,processor_live) ON payment_orders TO hazmat_payments;
GRANT UPDATE(stripe_session_id,stripe_payment_intent_id,stripe_charge_id,status,paid_at) ON payment_orders TO hazmat_payments;
GRANT INSERT ON payment_events TO hazmat_payments;
GRANT INSERT(employer_id,order_id) ON payment_checkout_attempts TO hazmat_payments;
GRANT UPDATE(session_id,expired_at) ON payment_checkout_attempts TO hazmat_payments;
GRANT INSERT(employer_id,request_id,payment_reference),UPDATE(revoked_at) ON course_entitlements TO hazmat_payments;
GRANT INSERT(employer_id,entitlement_id,token_hash,expires_at),UPDATE(consumed_at) ON course_access_tokens TO hazmat_payments;
GRANT INSERT(employer_id,entitlement_id,kind,encrypted_payload),UPDATE(encrypted_payload,attempts,next_attempt_at,lease_id,lease_until,sent_at,failed_at) ON delivery_outbox TO hazmat_payments;
GRANT EXECUTE ON FUNCTION public.lookup_checkout_attempt(uuid),public.lookup_payment_intent(text),public.next_invitation_tenant() TO hazmat_payments;
DO $$ BEGIN
 IF to_regclass('public.hazmat_schema_migrations') IS NOT NULL THEN
  GRANT SELECT(name,checksum) ON public.hazmat_schema_migrations TO hazmat_payments;
 END IF;
END $$;
COMMIT;
