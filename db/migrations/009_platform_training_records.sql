-- Authoritative platform-learning evidence only. No migration/backfill from
-- local browser awards, enrollment requests or access grants.
BEGIN;
ALTER TABLE course_entitlements ADD CONSTRAINT entitlement_claim_identity
 UNIQUE (employer_id,id,claimed_account_id);
CREATE TABLE platform_training_records (
 employer_id uuid NOT NULL,
 entitlement_id uuid NOT NULL,
 learner_account_id uuid NOT NULL,
 curriculum_revision text NOT NULL CHECK (char_length(btrim(curriculum_revision)) BETWEEN 1 AND 120),
 evidence_reference text NOT NULL CHECK (char_length(btrim(evidence_reference)) BETWEEN 1 AND 200),
 started_at timestamptz NOT NULL,
 completed_at timestamptz,
 assessment_correct integer,
 assessment_total integer,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (employer_id,entitlement_id),
 FOREIGN KEY (employer_id,entitlement_id,learner_account_id)
  REFERENCES course_entitlements(employer_id,id,claimed_account_id),
 CHECK (started_at <= recorded_at),
 CHECK (
  (completed_at IS NULL AND assessment_correct IS NULL AND assessment_total IS NULL)
  OR (completed_at IS NOT NULL AND completed_at >= started_at AND completed_at <= recorded_at
   AND assessment_total IS NOT NULL AND assessment_total BETWEEN 1 AND 10000
   AND assessment_correct IS NOT NULL AND assessment_correct BETWEEN 0 AND assessment_total
   AND assessment_correct::bigint*5 >= assessment_total::bigint*4)
 )
);
ALTER TABLE platform_training_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_training_records FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_training_records_tenant ON platform_training_records
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
REVOKE ALL ON platform_training_records FROM PUBLIC;
-- A future trusted server-side verifier must have a separate constrained
-- write path. The employer runtime may only read evidence.
COMMIT;
