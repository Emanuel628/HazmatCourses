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
GRANT SELECT,INSERT ON training_enrollments,enrollment_requests,payment_events TO hazmat_runtime;
GRANT INSERT ON employer_audit_events TO hazmat_runtime;
GRANT SELECT,INSERT,UPDATE ON course_entitlements,course_access_tokens,delivery_outbox,payment_orders TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.issue_account_action(uuid,text,bytea), public.redeem_account_action(bytea,text,text) TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.queue_account_email(uuid,text,bytea,bytea) TO hazmat_runtime;
GRANT EXECUTE ON FUNCTION public.lease_account_email(),public.finish_account_email(uuid,uuid,boolean) TO hazmat_runtime;
-- Read-only until trusted forklift write services and validation are implemented.
REVOKE ALL ON forklift_training_scopes,forklift_training_events FROM hazmat_runtime;
GRANT SELECT ON forklift_training_scopes,forklift_training_events TO hazmat_runtime;
COMMIT;
