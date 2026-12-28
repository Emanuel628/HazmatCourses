INSERT INTO employers(id,name) VALUES ('00000000-0000-4000-8000-000000000011','Runtime fixture A'),('00000000-0000-4000-8000-000000000012','Runtime fixture B');
INSERT INTO accounts(id,email,password_hash) VALUES ('00000000-0000-4000-8000-000000000013','fixture@example.invalid','fixture');
SET ROLE hazmat_runtime;
BEGIN;
SELECT set_config('app.employer_id','00000000-0000-4000-8000-000000000011',true);
INSERT INTO enrollment_requests(employer_id,id,request_key,learner_first,learner_last,learner_email,course_key) VALUES ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000015','Fixture','A','learner@example.invalid','ground');
COMMIT;
RESET ROLE;
INSERT INTO payment_orders(employer_id,request_id,amount_minor,currency) VALUES ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000014',100,'usd');
SET ROLE hazmat_runtime;
BEGIN;
SELECT set_config('app.employer_id','00000000-0000-4000-8000-000000000011',true);
INSERT INTO employer_audit_events(employer_id,actor_id,event_type,affected_count) VALUES ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000013','contacts.created',1);
DO $$ BEGIN
 IF (SELECT count(*) FROM payment_orders)<>1 THEN RAISE EXCEPTION 'Own order unavailable'; END IF;
 BEGIN
 UPDATE payment_orders SET status='paid';
 RAISE EXCEPTION 'Own payment update allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 INSERT INTO payment_events(employer_id,event_id,order_id,event_type) SELECT employer_id,'evt_runtime',id,'checkout.session.completed' FROM payment_orders;
 RAISE EXCEPTION 'Runtime payment event allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 DELETE FROM employer_audit_events;
 RAISE EXCEPTION 'Audit deletion allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 CREATE TABLE public.forbidden_runtime_table(id int);
 RAISE EXCEPTION 'Runtime DDL allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
COMMIT;
BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM payment_orders) OR EXISTS(SELECT 1 FROM enrollment_requests) THEN RAISE EXCEPTION 'Tenant scope survived commit'; END IF;
END $$;
SELECT set_config('app.employer_id','00000000-0000-4000-8000-000000000012',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM payment_orders) OR EXISTS(SELECT 1 FROM enrollment_requests) THEN RAISE EXCEPTION 'Cross tenant payment leak'; END IF;
 BEGIN
 UPDATE payment_orders SET status='paid';
 RAISE EXCEPTION 'Runtime payment update permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
RESET ROLE;
SET ROLE hazmat_payments;
BEGIN;
SELECT set_config('app.employer_id','00000000-0000-4000-8000-000000000011',true);
DO $$ BEGIN
 IF (SELECT count(*) FROM payment_orders)<>1 THEN RAISE EXCEPTION 'Payment role cannot read own order'; END IF;
 BEGIN
 PERFORM questions FROM approved_learning_releases;
 RAISE EXCEPTION 'Payment role can read assessor answers';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('app.employer_id','00000000-0000-4000-8000-000000000012',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM payment_orders) THEN RAISE EXCEPTION 'Payment role cross tenant leak'; END IF;
END $$;
ROLLBACK;
RESET ROLE;
