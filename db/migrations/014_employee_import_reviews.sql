-- Server-bound import proposals and bounded retry receipts. No workbook,
-- employee names, emails, departments or unrelated source data are stored.
BEGIN;
CREATE TABLE employee_import_reviews (
 employer_id uuid NOT NULL REFERENCES employers(id),
 review_id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES accounts(id),
 payload_digest bytea NOT NULL CHECK (octet_length(payload_digest)=32),
 snapshot_digest bytea CHECK (octet_length(snapshot_digest)=32),
 addition_count integer NOT NULL CHECK (addition_count BETWEEN 1 AND 1000),
 skipped_count integer NOT NULL CHECK (skipped_count>=0 AND addition_count+skipped_count<=1000),
 require_same_name boolean NOT NULL,
 require_new_department boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 committed_at timestamptz,
 PRIMARY KEY (employer_id,review_id),
 CHECK (expires_at>created_at AND (committed_at IS NULL OR (committed_at>=created_at AND expires_at>committed_at))),
 CHECK ((committed_at IS NULL AND snapshot_digest IS NOT NULL) OR (committed_at IS NOT NULL AND snapshot_digest IS NULL))
);
CREATE INDEX employee_import_review_expiry ON employee_import_reviews(employer_id,expires_at);
ALTER TABLE employee_import_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_import_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY import_review_read ON employee_import_reviews FOR SELECT
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
CREATE POLICY import_review_create ON employee_import_reviews FOR INSERT
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid AND committed_at IS NULL);
CREATE POLICY import_review_commit ON employee_import_reviews FOR UPDATE
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid AND committed_at IS NULL)
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid AND committed_at IS NOT NULL AND snapshot_digest IS NULL);
CREATE POLICY import_review_cleanup ON employee_import_reviews FOR DELETE
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid AND (committed_at IS NULL OR expires_at<=clock_timestamp()));
REVOKE ALL ON employee_import_reviews FROM PUBLIC;
COMMIT;
