-- Standardized renewal notices. One per evidence record; recipient data is
-- encrypted and cleared once delivery reaches a terminal state.
BEGIN;
CREATE TABLE training_notification_outbox (
 employer_id uuid NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 entitlement_id uuid,
 external_record_id uuid,
 planning_date date NOT NULL,
 encrypted_payload bytea NOT NULL,
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 lease_id uuid,
 lease_until timestamptz,
 sent_at timestamptz,
 failed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (employer_id,id),
 UNIQUE (employer_id,entitlement_id),
 UNIQUE (employer_id,external_record_id),
 CHECK ((entitlement_id IS NULL) <> (external_record_id IS NULL)),
 FOREIGN KEY (employer_id,entitlement_id) REFERENCES platform_training_records(employer_id,entitlement_id),
 FOREIGN KEY (employer_id,external_record_id) REFERENCES external_training_records(employer_id,id)
);
ALTER TABLE training_notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_notification_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY training_notification_tenant ON training_notification_outbox
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
REVOKE ALL ON training_notification_outbox FROM PUBLIC;
COMMIT;
