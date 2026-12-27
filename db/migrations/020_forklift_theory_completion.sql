-- Forklift theory completion records. Distinct from employer operator certification.
-- A theory completion document does not authorize independent operation.
BEGIN;
CREATE TABLE forklift_theory_completions (
  employer_id uuid NOT NULL REFERENCES employers(id),
  id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES accounts(id),
  attempt_id uuid NOT NULL,
  operator_name text NOT NULL CHECK(char_length(btrim(operator_name)) BETWEEN 1 AND 161),
  assessment_version text NOT NULL CHECK(char_length(btrim(assessment_version)) BETWEEN 1 AND 60),
  score integer NOT NULL CHECK(score BETWEEN 32 AND 40),
  total integer NOT NULL CHECK(total = 40),
  completed_at timestamptz NOT NULL DEFAULT now(),
  document_reference uuid NOT NULL UNIQUE,
  PRIMARY KEY(employer_id, id),
  UNIQUE(employer_id, attempt_id),
  FOREIGN KEY(employer_id, attempt_id) REFERENCES forklift_assessment_attempts(employer_id, id)
);
CREATE INDEX forklift_theory_account ON forklift_theory_completions(employer_id, account_id, completed_at DESC);
ALTER TABLE forklift_theory_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE forklift_theory_completions FORCE ROW LEVEL SECURITY;
CREATE POLICY forklift_theory_tenant ON forklift_theory_completions
  USING(employer_id = nullif(current_setting('app.employer_id', true), '')::uuid)
  WITH CHECK(employer_id = nullif(current_setting('app.employer_id', true), '')::uuid);
COMMIT;
