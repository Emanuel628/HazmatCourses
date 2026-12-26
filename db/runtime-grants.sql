-- Run as migration administrator after creating dedicated hazmat_runtime role.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='hazmat_runtime' AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication) THEN
  RAISE EXCEPTION 'Unsafe or missing runtime role';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname='hazmat_runtime')) THEN RAISE EXCEPTION 'Runtime role must not inherit other roles'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class WHERE relowner=(SELECT oid FROM pg_roles WHERE rolname='hazmat_runtime')) THEN RAISE EXCEPTION 'Runtime must not own relations'; END IF;
END $$;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO hazmat_runtime;
GRANT SELECT,INSERT ON employers,accounts,employer_owners TO hazmat_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON sessions,employee_contacts TO hazmat_runtime;
REVOKE ALL ON platform_training_records FROM hazmat_runtime;
GRANT SELECT ON platform_training_records TO hazmat_runtime;
GRANT SELECT,INSERT ON training_enrollments,enrollment_requests,payment_events TO hazmat_runtime;
GRANT INSERT ON employer_audit_events TO hazmat_runtime;
GRANT SELECT,INSERT,UPDATE ON course_entitlements,course_access_tokens,delivery_outbox,payment_orders TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.issue_account_action(uuid,text,bytea), public.redeem_account_action(bytea,text,text) TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.queue_account_email(uuid,text,bytea,bytea) TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.lease_account_email(),public.finish_account_email(uuid,uuid,boolean) TO hazmat_runtime;
COMMIT;
