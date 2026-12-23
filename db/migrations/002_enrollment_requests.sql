BEGIN;
CREATE TABLE enrollment_requests (
 employer_id uuid NOT NULL REFERENCES employers(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 request_key uuid NOT NULL,
 learner_first text NOT NULL CHECK (char_length(btrim(learner_first)) BETWEEN 1 AND 80),
 learner_last text NOT NULL CHECK (char_length(btrim(learner_last)) BETWEEN 1 AND 80),
 learner_email text NOT NULL CHECK (char_length(learner_email) BETWEEN 3 AND 254),
 course_key text NOT NULL CHECK (char_length(course_key) BETWEEN 1 AND 100),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (employer_id,id),
 UNIQUE (employer_id,request_key)
);
CREATE UNIQUE INDEX enrollment_request_identity ON enrollment_requests
 (employer_id,lower(learner_first),lower(learner_last),lower(learner_email),course_key);
ALTER TABLE enrollment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE enrollment_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY enrollment_request_tenant ON enrollment_requests
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
-- Requests confer no entitlement. Payment fulfillment must be implemented separately.
COMMIT;
