BEGIN;
CREATE TABLE course_entitlements (
 employer_id uuid NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL,
 payment_reference text NOT NULL CHECK (char_length(payment_reference) BETWEEN 1 AND 200),
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 claimed_account_id uuid REFERENCES accounts(id),
 PRIMARY KEY(employer_id,id),
 UNIQUE(employer_id,request_id),
 FOREIGN KEY(employer_id,request_id) REFERENCES enrollment_requests(employer_id,id)
);
CREATE TABLE course_access_tokens (
 employer_id uuid NOT NULL,
 entitlement_id uuid NOT NULL,
 token_hash bytea PRIMARY KEY CHECK(octet_length(token_hash)=32),
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz,
 FOREIGN KEY(employer_id,entitlement_id) REFERENCES course_entitlements(employer_id,id)
);
CREATE TABLE delivery_outbox (
 employer_id uuid NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 entitlement_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind='course_invitation'),
 encrypted_payload bytea NOT NULL,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 lease_until timestamptz,
 lease_id uuid,
 sent_at timestamptz,
 failed_at timestamptz,
 PRIMARY KEY(employer_id,id),
 UNIQUE(employer_id,entitlement_id,kind),
 FOREIGN KEY(employer_id,entitlement_id) REFERENCES course_entitlements(employer_id,id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['course_entitlements','course_access_tokens','delivery_outbox'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY tenant_scope ON %I USING (employer_id=nullif(current_setting(''app.employer_id'',true),'''')::uuid) WITH CHECK (employer_id=nullif(current_setting(''app.employer_id'',true),'''')::uuid)',t);
 END LOOP;
END $$;
COMMIT;
