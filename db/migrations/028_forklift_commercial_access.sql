-- Allow an administrator-approved forklift learning release, but never seed one.
BEGIN;
ALTER TABLE public.approved_learning_releases DROP CONSTRAINT approved_learning_releases_course_key_check;
ALTER TABLE public.approved_learning_releases ADD CONSTRAINT approved_learning_releases_course_key_check CHECK(course_key IN ('ground','air','sea','forklift'));
ALTER TABLE public.approved_learning_releases ADD CONSTRAINT forklift_release_bank_required CHECK(course_key<>'forklift' OR jsonb_array_length(questions)=200);
-- The learner's exact entitlement, active verified payment, and approved
-- purchased revision must match the delivered course. No direct evidence grants.
CREATE FUNCTION public.forklift_course_access(p_session bytea,p_entitlement uuid,p_revision text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE a record;
BEGIN
 IF p_revision IS NULL OR p_revision !~ '^[a-f0-9]{16}$' THEN RETURN false; END IF;
 SELECT * INTO a FROM public.student_learning_assignment(p_session,p_entitlement,true,false);
 IF NOT FOUND OR a.course<>'forklift' THEN RETURN false; END IF;
 RETURN EXISTS(
 SELECT 1 FROM public.payment_orders p
 JOIN public.approved_learning_releases l ON l.course_key='forklift' AND l.curriculum_revision=p.checkout_revision
 WHERE p.employer_id=a.tenant AND p.request_id=a.request_id AND p.checkout_revision=p_revision
 );
END $$;
REVOKE ALL ON FUNCTION public.forklift_course_access(bytea,uuid,text) FROM PUBLIC;
COMMIT;
