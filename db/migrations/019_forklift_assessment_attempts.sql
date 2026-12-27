-- Forklift assessment attempts: server-side scoring and durable records.
-- Separate from hazmat course_completion_certificates (which currently supports ground/air/sea).
BEGIN;
CREATE TABLE forklift_assessment_attempts (
  employer_id uuid NOT NULL REFERENCES employers(id),
  id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES accounts(id),
  assessment_version text NOT NULL CHECK(char_length(btrim(assessment_version)) BETWEEN 1 AND 60),
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  answers jsonb NOT NULL CHECK(jsonb_typeof(answers)='array'),
  score integer CHECK(score IS NULL OR (score >= 0 AND score <= 100)),
  total integer NOT NULL CHECK(total BETWEEN 1 AND 100),
  passed boolean,
  critical_missed text[] NOT NULL DEFAULT '{}',
  PRIMARY KEY(employer_id, id),
  UNIQUE(employer_id, account_id, id)
);
CREATE INDEX forklift_attempts_account ON forklift_assessment_attempts(employer_id, account_id, started_at DESC);
ALTER TABLE forklift_assessment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE forklift_assessment_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY forklift_attempts_tenant ON forklift_assessment_attempts
  USING(employer_id = nullif(current_setting('app.employer_id', true), '')::uuid)
  WITH CHECK(employer_id = nullif(current_setting('app.employer_id', true), '')::uuid);
COMMIT;
