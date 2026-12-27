-- Issued course completion snapshots, separate from employer verification.
-- Runtime read-only; a future trusted learner/assessment issuer needs separate authority.
BEGIN;
CREATE TABLE course_completion_certificates (
 employer_id uuid NOT NULL,
 entitlement_id uuid NOT NULL,
 reference uuid NOT NULL UNIQUE,
 request_id uuid NOT NULL,
 evidence_hash bytea NOT NULL CHECK(octet_length(evidence_hash)=32),
 course_key text NOT NULL CHECK(course_key IN ('ground','air','sea')),
 employee_name text NOT NULL CHECK(char_length(btrim(employee_name)) BETWEEN 1 AND 161),
 course_title text NOT NULL CHECK(char_length(btrim(course_title)) BETWEEN 1 AND 200),
 provider_name text NOT NULL CHECK(char_length(btrim(provider_name)) BETWEEN 1 AND 160),
 provider_address text NOT NULL CHECK(char_length(btrim(provider_address)) BETWEEN 1 AND 300),
 materials_reference text NOT NULL CHECK(char_length(btrim(materials_reference)) BETWEEN 1 AND 300),
 curriculum_revision text NOT NULL CHECK(char_length(btrim(curriculum_revision)) BETWEEN 1 AND 120),
 assessment_revision text NOT NULL CHECK(char_length(btrim(assessment_revision)) BETWEEN 1 AND 120),
 evidence_reference text NOT NULL CHECK(char_length(btrim(evidence_reference)) BETWEEN 1 AND 200),
 completed_at timestamptz NOT NULL,
 assessment_correct integer NOT NULL CHECK(assessment_correct>=0),
 assessment_total integer NOT NULL CHECK(assessment_total BETWEEN 1 AND 10000 AND assessment_correct<=assessment_total AND assessment_correct::bigint*5>=assessment_total::bigint*4),
 issued_at timestamptz NOT NULL DEFAULT statement_timestamp() CHECK(issued_at>=completed_at),
 supersedes uuid,
 correction_reason text CHECK(char_length(btrim(correction_reason)) BETWEEN 1 AND 300),
 withdrawn_at timestamptz,
 withdrawal_reason text CHECK(char_length(btrim(withdrawal_reason)) BETWEEN 1 AND 300),
 PRIMARY KEY(employer_id,reference),
 UNIQUE(employer_id,request_id),
 UNIQUE(employer_id,entitlement_id,reference),
 FOREIGN KEY(employer_id,entitlement_id) REFERENCES platform_training_records(employer_id,entitlement_id),
 FOREIGN KEY(employer_id,entitlement_id,supersedes) REFERENCES course_completion_certificates(employer_id,entitlement_id,reference),
 UNIQUE(supersedes),
 CHECK((supersedes IS NULL)=(correction_reason IS NULL) AND supersedes IS DISTINCT FROM reference),
 CHECK((withdrawn_at IS NULL AND withdrawal_reason IS NULL) OR
 (withdrawn_at IS NOT NULL AND withdrawal_reason IS NOT NULL AND withdrawn_at>=issued_at))
);
CREATE UNIQUE INDEX certificate_active ON course_completion_certificates(employer_id,entitlement_id) WHERE withdrawn_at IS NULL;
CREATE INDEX certificate_history ON course_completion_certificates(employer_id,entitlement_id,issued_at DESC,reference);
ALTER TABLE course_completion_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_completion_certificates FORCE ROW LEVEL SECURITY;
CREATE POLICY certificate_tenant ON course_completion_certificates
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
CREATE FUNCTION public.guard_course_certificate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.withdrawn_at IS NOT NULL OR NOT EXISTS (
   SELECT 1 FROM platform_training_records t JOIN course_entitlements a ON a.employer_id=t.employer_id AND a.id=t.entitlement_id
   JOIN enrollment_requests r ON r.employer_id=a.employer_id AND r.id=a.request_id
   WHERE t.employer_id=NEW.employer_id AND t.entitlement_id=NEW.entitlement_id
    AND t.completed_at=NEW.completed_at AND t.assessment_correct=NEW.assessment_correct AND t.assessment_total=NEW.assessment_total
    AND t.curriculum_revision=NEW.curriculum_revision AND t.evidence_reference=NEW.evidence_reference
    AND r.course_key=NEW.course_key AND r.learner_first||' '||r.learner_last=NEW.employee_name)
   OR (NEW.supersedes IS NOT NULL AND NOT EXISTS(SELECT 1 FROM course_completion_certificates p
    WHERE p.employer_id=NEW.employer_id AND p.entitlement_id=NEW.entitlement_id AND p.reference=NEW.supersedes AND p.withdrawn_at IS NOT NULL))
   OR (NEW.supersedes IS NULL AND EXISTS(SELECT 1 FROM course_completion_certificates p WHERE p.employer_id=NEW.employer_id AND p.entitlement_id=NEW.entitlement_id)) THEN
   RAISE EXCEPTION 'Certificate requires exact verified completion and correction history' USING ERRCODE='23514';
  END IF;
 ELSIF TG_OP='DELETE' THEN
  RAISE EXCEPTION 'Certificate history cannot be deleted' USING ERRCODE='23514';
 ELSIF OLD.withdrawn_at IS NOT NULL OR NEW.withdrawn_at IS NULL OR
 (to_jsonb(NEW)-ARRAY['withdrawn_at','withdrawal_reason']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['withdrawn_at','withdrawal_reason']) THEN
  RAISE EXCEPTION 'Certificate is immutable except for first withdrawal' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER certificate_guard BEFORE INSERT OR UPDATE OR DELETE ON course_completion_certificates FOR EACH ROW EXECUTE FUNCTION public.guard_course_certificate();
REVOKE ALL ON FUNCTION public.guard_course_certificate() FROM PUBLIC;
REVOKE ALL ON course_completion_certificates FROM PUBLIC;
COMMIT;
