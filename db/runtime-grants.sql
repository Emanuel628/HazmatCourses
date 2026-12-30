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
GRANT SELECT,INSERT ON employers,employer_owners TO hazmat_runtime;
GRANT SELECT ON accounts TO hazmat_runtime;
REVOKE INSERT ON accounts FROM hazmat_runtime;
REVOKE INSERT (verified_at) ON accounts FROM hazmat_runtime;
GRANT INSERT (email,password_hash,password_login_enabled) ON accounts TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.register_student_open(text,text,text,text), public.verify_signed_in_email(bytea,bytea,text), public.verify_legacy_student_email_session(bytea,bytea,text) TO hazmat_runtime;
REVOKE UPDATE ON employers FROM hazmat_runtime;
REVOKE UPDATE(name,profile_version) ON employers FROM hazmat_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON employee_contacts TO hazmat_runtime;
GRANT SELECT,DELETE ON sessions TO hazmat_runtime;
REVOKE INSERT,UPDATE ON sessions FROM hazmat_runtime;
GRANT UPDATE(last_seen_at,reauthenticated_at) ON sessions TO hazmat_runtime;
REVOKE ALL ON employee_import_reviews FROM hazmat_runtime;
GRANT SELECT,DELETE ON employee_import_reviews TO hazmat_runtime;
GRANT INSERT (employer_id,review_id,actor_id,payload_digest,snapshot_digest,addition_count,skipped_count,require_same_name,require_new_department,expires_at) ON employee_import_reviews TO hazmat_runtime;
GRANT UPDATE (snapshot_digest,committed_at,expires_at) ON employee_import_reviews TO hazmat_runtime;
REVOKE ALL ON platform_training_records FROM hazmat_runtime;
GRANT SELECT ON platform_training_records TO hazmat_runtime;
REVOKE ALL ON external_training_records,external_training_withdrawals FROM hazmat_runtime;
GRANT SELECT ON external_training_records,external_training_withdrawals TO hazmat_runtime;
GRANT INSERT (employer_id,id,source_contact_id,source_contact_version,learner_first,learner_last,learner_email,course_key,course_title,scope_description,provider_name,provider_address,materials_reference,evidence_reference,completed_on,completion_precision,review_on,review_basis,recorded_by) ON external_training_records TO hazmat_runtime;
GRANT INSERT (employer_id,record_id,withdrawn_by) ON external_training_withdrawals TO hazmat_runtime;
REVOKE ALL ON course_completion_certificates FROM hazmat_runtime;
GRANT SELECT ON course_completion_certificates TO hazmat_runtime;
REVOKE ALL ON training_record_reviews FROM hazmat_runtime;
GRANT SELECT ON training_record_reviews TO hazmat_runtime;
GRANT INSERT (employer_id,id,platform_entitlement_id,external_record_id,evidence_hash,course_key,employee_name,completion_label,source_evidence_reference,reviewer_name,scope_description,provider_name,provider_address,materials_reference,assessment_reference,mode_basis,recorded_by) ON training_record_reviews TO hazmat_runtime;
GRANT UPDATE (withdrawn_by,withdrawn_at,withdrawal_reason) ON training_record_reviews TO hazmat_runtime;
REVOKE ALL ON training_notification_outbox FROM hazmat_runtime;
GRANT SELECT ON training_notification_outbox TO hazmat_runtime;
GRANT INSERT (employer_id,entitlement_id,external_record_id,planning_date,encrypted_payload,recipient_contact_id) ON training_notification_outbox TO hazmat_runtime;
GRANT UPDATE (encrypted_payload,attempts,next_attempt_at,lease_id,lease_until,sent_at,failed_at,stopped_reason,first_attempt_at) ON training_notification_outbox TO hazmat_runtime;
REVOKE ALL ON renewal_notice_preferences FROM hazmat_runtime;
GRANT SELECT ON renewal_notice_preferences TO hazmat_runtime;
GRANT INSERT (employer_id,enabled,include_overdue,enabled_on,changed_by) ON renewal_notice_preferences TO hazmat_runtime;
GRANT UPDATE (enabled,include_overdue,enabled_on,version,changed_by,changed_at,last_leased_at) ON renewal_notice_preferences TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.renewal_owner_verified() TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.update_employer_company_profile(bytea,bigint,text) TO hazmat_runtime;
GRANT SELECT,INSERT ON training_enrollments,enrollment_requests,payment_events TO hazmat_runtime;
GRANT INSERT ON employer_audit_events TO hazmat_runtime;
GRANT SELECT,INSERT,UPDATE ON course_entitlements,course_access_tokens,delivery_outbox,payment_orders TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.issue_account_action(uuid,text,bytea), public.redeem_account_action(bytea,text,text) TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.queue_account_email(uuid,text,bytea,bytea) TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.lease_account_email(),public.finish_account_email(uuid,uuid,boolean) TO hazmat_runtime;
REVOKE ALL ON auth_attempt_windows FROM hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.verify_employer_email_session(bytea,bytea,uuid,text,bytea) TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.claim_auth_attempt(text,bytea),public.purge_auth_attempt_windows(),public.redeem_employer_password_reset(bytea,text),public.issue_auth_session(uuid,text,bytea) TO hazmat_runtime;
REVOKE ALL ON student_accounts,student_sessions FROM hazmat_runtime;
GRANT SELECT (account_id) ON student_accounts TO hazmat_runtime;
REVOKE INSERT,UPDATE ON course_entitlements FROM hazmat_runtime;
GRANT INSERT (employer_id,request_id,payment_reference,revoked_at),UPDATE (revoked_at) ON course_entitlements TO hazmat_runtime;
REVOKE UPDATE ON course_access_tokens FROM hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.register_student(text,text,text,text),public.redeem_role_account_action(bytea,text,text,text),
 public.issue_student_session(uuid,text,bytea),public.revoke_student_session(bytea),
 public.claim_student_entitlement(bytea,bytea),public.student_course_access(bytea,boolean) TO hazmat_runtime;
REVOKE ALL ON approved_learning_releases,student_lesson_visits,student_final_attempts FROM hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.record_student_lesson(bytea,uuid,text,text,boolean),public.student_learning_overview(bytea,text),
 public.student_final_state(bytea,uuid,text),public.submit_student_final(bytea,uuid,text,uuid,jsonb) TO hazmat_runtime;
-- Only the dedicated processor role can write payment/entitlement/delivery evidence.
REVOKE INSERT,UPDATE ON payment_orders,payment_events,course_entitlements,course_access_tokens,delivery_outbox FROM hazmat_runtime;
REVOKE INSERT (employer_id,request_id,payment_reference,revoked_at),UPDATE (revoked_at) ON course_entitlements FROM hazmat_runtime;
REVOKE ALL ON payment_checkout_attempts,course_access_tokens,delivery_outbox FROM hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.purge_expired_operational_data() TO hazmat_runtime;
-- Metadata only; direct SQL migration smoke tests may not have a ledger.
DO $$ BEGIN
 IF to_regclass('public.hazmat_schema_migrations') IS NOT NULL THEN
  GRANT SELECT(name,checksum) ON public.hazmat_schema_migrations TO hazmat_runtime;
 END IF;
END $$;
REVOKE ALL ON public.forklift_assessment_attempts FROM hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.submit_forklift_assessment(bytea,uuid,uuid,text,jsonb), public.forklift_assessment_history(bytea,uuid) TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.forklift_course_access(bytea,uuid,text),public.open_forklift_final(bytea,uuid,text,boolean),public.submit_forklift_final(bytea,uuid,text,uuid,jsonb) TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.forklift_certification_status(bytea,uuid[]),public.forklift_certification_write(bytea,text,uuid,jsonb) TO hazmat_runtime;
-- Immutable forklift ledgers: only authenticated typed functions can write.
GRANT EXECUTE ON FUNCTION public.forklift_practical_candidates(bytea,text,integer),public.forklift_practical_write(bytea,text,uuid,jsonb) TO hazmat_runtime;
REVOKE ALL ON forklift_training_scopes,forklift_training_events FROM hazmat_runtime;
GRANT SELECT ON forklift_training_scopes,forklift_training_events TO hazmat_runtime;
COMMIT;
