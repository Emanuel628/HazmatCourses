BEGIN;
CREATE TABLE payment_orders (
 employer_id uuid NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL,
 amount_minor integer NOT NULL CHECK(amount_minor>0),
 currency text NOT NULL CHECK(currency='usd'),
 stripe_session_id text UNIQUE,
 stripe_payment_intent_id text UNIQUE,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','refunded','review')),
 created_at timestamptz NOT NULL DEFAULT now(),
 paid_at timestamptz,
 PRIMARY KEY(employer_id,id),
 UNIQUE(employer_id,request_id),
 FOREIGN KEY(employer_id,request_id) REFERENCES enrollment_requests(employer_id,id)
);
CREATE TABLE payment_events (
 employer_id uuid NOT NULL,
 event_id text PRIMARY KEY,
 order_id uuid NOT NULL,
 event_type text NOT NULL,
 processed_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(employer_id,order_id) REFERENCES payment_orders(employer_id,id)
);
ALTER TABLE payment_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_orders FORCE ROW LEVEL SECURITY;
ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON payment_orders USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid) WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
CREATE POLICY tenant_scope ON payment_events USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid) WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
COMMIT;
