-- Separate forklift evidence ledger; no changes to hazmat course constraints.
BEGIN;
CREATE TABLE forklift_training_scopes (
 employer_id uuid NOT NULL REFERENCES employers(id),
 id uuid NOT NULL,
 operator_id uuid NOT NULL,
 operator_name text NOT NULL CHECK(char_length(btrim(operator_name)) BETWEEN 1 AND 161),
 equipment_scope text NOT NULL CHECK(char_length(btrim(equipment_scope)) BETWEEN 1 AND 600),
 workplace_scope text NOT NULL CHECK(char_length(btrim(workplace_scope)) BETWEEN 1 AND 600),
 recorded_by uuid NOT NULL REFERENCES accounts(id),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(employer_id,id)
);
-- Immutable events. Typed payloads are validated by the future trusted service;
-- this ledger is not itself proof of competence or authorization.
CREATE TABLE forklift_training_events (
 employer_id uuid NOT NULL,
 id uuid NOT NULL,
 scope_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('theory_verified','practical_completed','evaluation_recorded','certification_recorded','authorization_granted','authorization_suspended','refresher_opened','refresher_resolved','evidence_withdrawn')),
 occurred_on date NOT NULL,
 evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='object' AND octet_length(evidence::text)<=32768),
 related_event_id uuid,
 recorded_by uuid NOT NULL REFERENCES accounts(id),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(employer_id,id),
 UNIQUE(employer_id,scope_id,id),
 FOREIGN KEY(employer_id,scope_id) REFERENCES forklift_training_scopes(employer_id,id),
 FOREIGN KEY(employer_id,scope_id,related_event_id) REFERENCES forklift_training_events(employer_id,scope_id,id),
 CHECK(related_event_id IS NULL OR related_event_id<>id),
 CHECK(kind NOT IN ('evidence_withdrawn','refresher_resolved','authorization_suspended') OR related_event_id IS NOT NULL)
);
CREATE INDEX forklift_scope_operator ON forklift_training_scopes(employer_id,operator_id);
CREATE INDEX forklift_event_history ON forklift_training_events(employer_id,scope_id,recorded_at,id);
ALTER TABLE forklift_training_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE forklift_training_scopes FORCE ROW LEVEL SECURITY;
ALTER TABLE forklift_training_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE forklift_training_events FORCE ROW LEVEL SECURITY;
CREATE POLICY forklift_scope_tenant ON forklift_training_scopes USING(employer_id=nullif(current_setting('app.employer_id',true),'')::uuid) WITH CHECK(employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
CREATE POLICY forklift_event_tenant ON forklift_training_events USING(employer_id=nullif(current_setting('app.employer_id',true),'')::uuid) WITH CHECK(employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
REVOKE ALL ON forklift_training_scopes,forklift_training_events FROM PUBLIC;
COMMIT;
