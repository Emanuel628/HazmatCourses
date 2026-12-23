BEGIN;
CREATE ROLE hazmat_test_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO hazmat_test_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON employee_contacts TO hazmat_test_runtime;
GRANT SELECT,INSERT ON training_enrollments TO hazmat_test_runtime;
INSERT INTO employers(id,name) VALUES
 ('00000000-0000-4000-8000-000000000001','Fixture A'),
 ('00000000-0000-4000-8000-000000000002','Fixture B');
SET LOCAL ROLE hazmat_test_runtime;
DO $$ BEGIN
 IF (SELECT count(*) FROM employee_contacts)<>0 THEN RAISE EXCEPTION 'Missing scope leaked rows'; END IF;
END $$;
SELECT set_config('app.employer_id','00000000-0000-4000-8000-000000000001',true);
INSERT INTO employee_contacts(employer_id,first_name,last_name) VALUES ('00000000-0000-4000-8000-000000000001','Test','A');
INSERT INTO training_enrollments(employer_id,learner_name,course_key) VALUES ('00000000-0000-4000-8000-000000000001','Test A','ground');
DO $$ BEGIN
 BEGIN
  INSERT INTO employee_contacts(employer_id,first_name,last_name) VALUES ('00000000-0000-4000-8000-000000000002','Forbidden','Write');
  RAISE EXCEPTION 'Cross tenant insert succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  INSERT INTO employee_contacts(employer_id,first_name,last_name) VALUES ('00000000-0000-4000-8000-000000000001','test','a');
  RAISE EXCEPTION 'Duplicate insert succeeded';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
END $$;
SELECT set_config('app.employer_id','00000000-0000-4000-8000-000000000002',true);
INSERT INTO employee_contacts(employer_id,first_name,last_name) VALUES ('00000000-0000-4000-8000-000000000002','Test','B');
DO $$ BEGIN
 IF (SELECT count(*) FROM employee_contacts)<>1 OR EXISTS(SELECT 1 FROM employee_contacts WHERE last_name='A') THEN RAISE EXCEPTION 'Cross tenant read'; END IF;
 IF EXISTS(SELECT 1 FROM training_enrollments) THEN RAISE EXCEPTION 'Cross tenant enrollment read'; END IF;
 DELETE FROM employee_contacts WHERE last_name='A';
 IF FOUND THEN RAISE EXCEPTION 'Cross tenant delete'; END IF;
END $$;
SELECT set_config('app.employer_id','00000000-0000-4000-8000-000000000001',true);
DELETE FROM employee_contacts;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM employee_contacts) OR (SELECT count(*) FROM training_enrollments)<>1 THEN RAISE EXCEPTION 'Deletion retention failed'; END IF;
END $$;
SELECT set_config('app.employer_id','',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM employee_contacts) OR EXISTS(SELECT 1 FROM training_enrollments) THEN RAISE EXCEPTION 'Missing scope leaked data'; END IF;
END $$;
ROLLBACK;
