-- Employer-authored verification of supporting evidence, not a platform award.
BEGIN;
CREATE TABLE training_record_reviews (
 employer_id uuid NOT NULL REFERENCES employers(id),
 id uuid NOT NULL,
 platform_entitlement_id uuid,
 external_record_id uuid,
 evidence_hash bytea NOT NULL CHECK(octet_length(evidence_hash)=32),
 course_key text NOT NULL CHECK(course_key IN ('ground','air','sea')),
 employee_name text NOT NULL CHECK(char_length(btrim(employee_name)) BETWEEN 1 AND 161),
 completion_label text NOT NULL CHECK(completion_label ~ '^[0-9]{4}-[0-9]{2}(-[0-9]{2})?$'),
 source_evidence_reference text NOT NULL CHECK(char_length(btrim(source_evidence_reference)) BETWEEN 1 AND 300),
 CHECK(length(completion_label)=10 OR course_key='air'),
 reviewer_name text NOT NULL CHECK(char_length(btrim(reviewer_name)) BETWEEN 1 AND 160),
 scope_description text NOT NULL CHECK(char_length(btrim(scope_description)) BETWEEN 1 AND 600),
 provider_name text NOT NULL CHECK(char_length(btrim(provider_name)) BETWEEN 1 AND 160),
 provider_address text NOT NULL CHECK(char_length(btrim(provider_address)) BETWEEN 1 AND 300),
 materials_reference text NOT NULL CHECK(char_length(btrim(materials_reference)) BETWEEN 1 AND 300),
 assessment_reference text NOT NULL CHECK(char_length(btrim(assessment_reference)) BETWEEN 1 AND 400),
 mode_basis text NOT NULL CHECK(char_length(btrim(mode_basis)) BETWEEN 1 AND 600),
 statement_version text NOT NULL DEFAULT 'employer-evidence-review-v1' CHECK(statement_version='employer-evidence-review-v1'),
 recorded_by uuid NOT NULL REFERENCES accounts(id),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 withdrawn_by uuid REFERENCES accounts(id),
 withdrawn_at timestamptz,
 withdrawal_reason text CHECK(char_length(btrim(withdrawal_reason)) BETWEEN 1 AND 300),
 PRIMARY KEY(employer_id,id),
 FOREIGN KEY(employer_id,platform_entitlement_id) REFERENCES platform_training_records(employer_id,entitlement_id),
 FOREIGN KEY(employer_id,external_record_id) REFERENCES external_training_records(employer_id,id),
 CHECK((platform_entitlement_id IS NULL)<>(external_record_id IS NULL)),
 CHECK((withdrawn_at IS NULL AND withdrawn_by IS NULL AND withdrawal_reason IS NULL) OR
  (withdrawn_at IS NOT NULL AND withdrawn_by IS NOT NULL AND withdrawal_reason IS NOT NULL AND withdrawn_at>=recorded_at))
);
CREATE UNIQUE INDEX training_review_platform_active ON training_record_reviews(employer_id,platform_entitlement_id)
 WHERE platform_entitlement_id IS NOT NULL AND withdrawn_at IS NULL;
CREATE UNIQUE INDEX training_review_external_active ON training_record_reviews(employer_id,external_record_id)
 WHERE external_record_id IS NOT NULL AND withdrawn_at IS NULL;
CREATE INDEX training_review_platform_history ON training_record_reviews(employer_id,platform_entitlement_id,recorded_at DESC,id);
CREATE INDEX training_review_external_history ON training_record_reviews(employer_id,external_record_id,recorded_at DESC,id);
ALTER TABLE training_record_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_record_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY training_review_tenant ON training_record_reviews
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
-- The original statement is immutable. A withdrawal is a one-way correction,
-- not an edit, deletion, or permission to change the original completion.
CREATE FUNCTION public.guard_training_review_withdrawal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.withdrawn_at IS NOT NULL OR NEW.withdrawn_at IS NULL OR
   (to_jsonb(NEW)-ARRAY['withdrawn_by','withdrawn_at','withdrawal_reason']) IS DISTINCT FROM
   (to_jsonb(OLD)-ARRAY['withdrawn_by','withdrawn_at','withdrawal_reason']) THEN
  RAISE EXCEPTION 'Training review is immutable except for first withdrawal' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER training_review_withdrawal_guard BEFORE UPDATE ON training_record_reviews
 FOR EACH ROW EXECUTE FUNCTION public.guard_training_review_withdrawal();
REVOKE ALL ON FUNCTION public.guard_training_review_withdrawal() FROM PUBLIC;
REVOKE ALL ON training_record_reviews FROM PUBLIC;
-- Count-only audit events; no statement or personal information in the log.
ALTER TABLE employer_audit_events DROP CONSTRAINT employer_audit_events_event_type_check;
ALTER TABLE employer_audit_events ADD CONSTRAINT employer_audit_events_event_type_check
 CHECK(event_type IN ('contacts.created','contacts.updated','contacts.deleted','contacts.deleted_all','contacts.imported','department.changed','training.review_recorded','training.review_withdrawn'));
COMMIT;
