-- Run only through a controlled migration process using a separate migration role.
BEGIN;
CREATE TABLE employers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
 password_hash text NOT NULL,
 verified_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX accounts_email_unique ON accounts (lower(email));
CREATE TABLE employer_owners (
 employer_id uuid PRIMARY KEY REFERENCES employers(id),
 account_id uuid NOT NULL UNIQUE REFERENCES accounts(id)
);
CREATE TABLE sessions (
 token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash)=32),
 account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_seen_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 reauthenticated_at timestamptz,
 CHECK (expires_at > created_at)
);
CREATE INDEX sessions_account ON sessions(account_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE employee_contacts (
 employer_id uuid NOT NULL REFERENCES employers(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 first_name text NOT NULL CHECK (char_length(btrim(first_name)) BETWEEN 1 AND 80),
 last_name text NOT NULL CHECK (char_length(btrim(last_name)) BETWEEN 1 AND 80),
 email text CHECK (char_length(email) BETWEEN 3 AND 254),
 department text CHECK (char_length(department) BETWEEN 1 AND 80),
 location text CHECK (char_length(location) BETWEEN 1 AND 80),
 version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
 PRIMARY KEY (employer_id,id)
);
CREATE UNIQUE INDEX employee_contacts_identity ON employee_contacts
 (employer_id,lower(first_name),lower(last_name),lower(coalesce(email,'')));
CREATE TABLE training_enrollments (
 employer_id uuid NOT NULL REFERENCES employers(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 learner_name text NOT NULL CHECK (char_length(btrim(learner_name)) BETWEEN 1 AND 161),
 course_key text NOT NULL CHECK (char_length(course_key) BETWEEN 1 AND 100),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (employer_id,id)
);
-- No foreign key to reusable contacts: deleting contacts must not erase training evidence.
CREATE TABLE employer_audit_events (
 employer_id uuid NOT NULL REFERENCES employers(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL REFERENCES accounts(id),
 event_type text NOT NULL CHECK (event_type IN ('contacts.created','contacts.updated','contacts.deleted','contacts.deleted_all','contacts.imported','department.changed')),
 affected_count integer NOT NULL CHECK (affected_count >= 0),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (employer_id,id)
);
ALTER TABLE employee_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_contacts FORCE ROW LEVEL SECURITY;
ALTER TABLE training_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_enrollments FORCE ROW LEVEL SECURITY;
ALTER TABLE employer_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE employer_audit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY contact_tenant ON employee_contacts USING (employer_id = nullif(current_setting('app.employer_id',true),'')::uuid) WITH CHECK (employer_id = nullif(current_setting('app.employer_id',true),'')::uuid);
CREATE POLICY enrollment_tenant ON training_enrollments USING (employer_id = nullif(current_setting('app.employer_id',true),'')::uuid) WITH CHECK (employer_id = nullif(current_setting('app.employer_id',true),'')::uuid);
CREATE POLICY audit_tenant ON employer_audit_events USING (employer_id = nullif(current_setting('app.employer_id',true),'')::uuid) WITH CHECK (employer_id = nullif(current_setting('app.employer_id',true),'')::uuid);
COMMIT;
