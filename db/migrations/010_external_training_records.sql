-- Independently retained employer-reviewed external evidence, not a platform
-- award, legal certification, or a reusable employee contact.
BEGIN;
CREATE TABLE external_training_records (
 employer_id uuid NOT NULL REFERENCES employers(id),
 id uuid NOT NULL,
 source_contact_id uuid NOT NULL,
 source_contact_version bigint NOT NULL CHECK (source_contact_version > 0),
 learner_first text NOT NULL CHECK (char_length(btrim(learner_first)) BETWEEN 1 AND 80),
 learner_last text NOT NULL CHECK (char_length(btrim(learner_last)) BETWEEN 1 AND 80),
 learner_email text CHECK (char_length(learner_email) BETWEEN 3 AND 254),
 course_key text NOT NULL CHECK (course_key IN ('ground','air','sea')),
 course_title text NOT NULL CHECK (char_length(btrim(course_title)) BETWEEN 1 AND 160),
 scope_description text NOT NULL CHECK (char_length(btrim(scope_description)) BETWEEN 1 AND 500),
 provider_name text NOT NULL CHECK (char_length(btrim(provider_name)) BETWEEN 1 AND 160),
 provider_address text NOT NULL CHECK (char_length(btrim(provider_address)) BETWEEN 1 AND 300),
 materials_reference text NOT NULL CHECK (char_length(btrim(materials_reference)) BETWEEN 1 AND 300),
 evidence_reference text NOT NULL CHECK (char_length(btrim(evidence_reference)) BETWEEN 1 AND 300),
 completed_on date NOT NULL,
 completion_precision text NOT NULL CHECK (completion_precision IN ('day','month')),
 review_on date,
 review_basis text CHECK (char_length(btrim(review_basis)) BETWEEN 1 AND 300),
 recorded_by uuid NOT NULL REFERENCES accounts(id),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (employer_id,id),
 CHECK (completion_precision='day' OR (course_key='air' AND extract(day FROM completed_on)=1)),
 CHECK (completed_on BETWEEN DATE '0001-01-01' AND (recorded_at AT TIME ZONE 'UTC')::date),
 CHECK ((review_on IS NULL AND review_basis IS NULL) OR
   (review_on IS NOT NULL AND review_basis IS NOT NULL AND review_on BETWEEN completed_on AND DATE '9999-12-31'))
);
CREATE INDEX external_training_contact ON external_training_records(employer_id,source_contact_id,completed_on DESC,id);
CREATE INDEX external_training_review ON external_training_records(employer_id,review_on,id);
-- Append-only correction. The original evidence and who withdrew it remain
-- available for review. Exclude withdrawn records from active planning counts.
CREATE TABLE external_training_withdrawals (
 employer_id uuid NOT NULL,
 record_id uuid NOT NULL,
 withdrawn_by uuid NOT NULL REFERENCES accounts(id),
 withdrawn_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (employer_id,record_id),
 FOREIGN KEY (employer_id,record_id) REFERENCES external_training_records(employer_id,id)
);
ALTER TABLE external_training_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_training_records FORCE ROW LEVEL SECURITY;
ALTER TABLE external_training_withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_training_withdrawals FORCE ROW LEVEL SECURITY;
CREATE POLICY external_training_tenant ON external_training_records
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
CREATE POLICY external_withdrawals_tenant ON external_training_withdrawals
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
REVOKE ALL ON external_training_records,external_training_withdrawals FROM PUBLIC;
COMMIT;
