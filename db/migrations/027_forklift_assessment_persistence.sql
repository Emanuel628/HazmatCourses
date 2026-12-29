-- Associate new attempts with the authenticated learner's paid entitlement.
-- Existing attempts are preserved but cannot become authoritative learner evidence.
BEGIN;
ALTER TABLE public.forklift_assessment_attempts
 ADD COLUMN entitlement_id uuid,
 ADD COLUMN request_id uuid,
 ADD CONSTRAINT forklift_attempt_claim FOREIGN KEY(employer_id,entitlement_id,account_id)
  REFERENCES public.course_entitlements(employer_id,id,claimed_account_id),
 ADD CONSTRAINT forklift_attempt_request_pair CHECK((entitlement_id IS NULL)=(request_id IS NULL)),
 ADD CONSTRAINT forklift_attempt_request_unique UNIQUE(employer_id,entitlement_id,request_id);
CREATE FUNCTION public.submit_forklift_assessment(p_session bytea,p_entitlement uuid,p_request uuid,p_version text,p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE a record; prior public.forklift_assessment_attempts%ROWTYPE; answer_key text; critical_positions integer[]; critical_ids text[];
 n integer; correct_count integer; missed text[]; result public.forklift_assessment_attempts%ROWTYPE;
BEGIN
 CASE p_version
 WHEN 'forklift-module-1-v1' THEN answer_key:='BACDABCDAB'; critical_positions:=ARRAY[1]; critical_ids:=ARRAY['SC01'];
 WHEN 'forklift-module-2-v1' THEN answer_key:='BACDABCDAB'; critical_positions:=ARRAY[4]; critical_ids:=ARRAY['SC02'];
 WHEN 'forklift-module-3-v1' THEN answer_key:='BACDABCDAB'; critical_positions:=ARRAY[7]; critical_ids:=ARRAY['SC03'];
 WHEN 'forklift-module-4-v1' THEN answer_key:='BACDABCDAB'; critical_positions:=ARRAY[3,6,9]; critical_ids:=ARRAY['SC04','SC05','SC06'];
 WHEN 'forklift-module-5-v1' THEN answer_key:='BACDABCDAB'; critical_positions:=ARRAY[1,2,3,4,5]; critical_ids:=ARRAY['SC07','SC08','SC09','SC10','SC11'];
 WHEN 'forklift-module-6-v1' THEN answer_key:='BACDABCDAB'; critical_positions:=ARRAY[1,6]; critical_ids:=ARRAY['SC12','SC13'];
 WHEN 'forklift-final-v1' THEN answer_key:='ADCBBADCCBADDCBAADCBBADCCBADDCBAADCBBADC'; critical_positions:=ARRAY[1,6,15,21,22,23,29,30,31,32,33,37,38]; critical_ids:=ARRAY['SC01','SC02','SC03','SC04','SC05','SC06','SC07','SC08','SC09','SC10','SC11','SC12','SC13'];
 ELSE RETURN jsonb_build_object('error','INVALID_ANSWERS');
 END CASE;
 n:=length(answer_key);
 IF p_request IS NULL OR jsonb_typeof(p_answers) IS DISTINCT FROM 'array' THEN RETURN jsonb_build_object('error','INVALID_ANSWERS'); END IF;
 IF jsonb_array_length(p_answers)<>n OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_answers) x(v) WHERE jsonb_typeof(v)<>'string' OR v#>>'{}' !~ '^[A-D]$') THEN
  RETURN jsonb_build_object('error','INVALID_ANSWERS');
 END IF;
 SELECT * INTO a FROM public.student_learning_assignment(p_session,p_entitlement,true,true);
 IF NOT FOUND OR a.course<>'forklift' THEN RETURN jsonb_build_object('error','UNAVAILABLE'); END IF;
 SELECT * INTO prior FROM public.forklift_assessment_attempts WHERE employer_id=a.tenant AND entitlement_id=p_entitlement AND request_id=p_request AND account_id=a.learner;
 IF FOUND THEN
  IF prior.assessment_version<>p_version OR prior.answers IS DISTINCT FROM p_answers THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
  result:=prior;
 ELSE
  SELECT count(*) FILTER (WHERE v=substr(answer_key,i::integer,1))::integer,
   coalesce(array_agg(critical_ids[array_position(critical_positions,i::integer)] ORDER BY i) FILTER (WHERE i::integer=ANY(critical_positions) AND v<>substr(answer_key,i::integer,1)),ARRAY[]::text[])
  INTO correct_count,missed FROM jsonb_array_elements_text(p_answers) WITH ORDINALITY x(v,i);
  INSERT INTO public.forklift_assessment_attempts(employer_id,id,account_id,entitlement_id,request_id,assessment_version,submitted_at,answers,score,total,passed,critical_missed)
  VALUES(a.tenant,gen_random_uuid(),a.learner,p_entitlement,p_request,p_version,now(),p_answers,correct_count,n,correct_count*5>=n*4 AND cardinality(missed)=0,missed)
  RETURNING * INTO result;
 END IF;
 RETURN jsonb_build_object('id',result.id,'assessmentVersion',result.assessment_version,'correct',result.score,'total',result.total,'passed',result.passed,'criticalMissed',result.critical_missed,'submittedAt',result.submitted_at);
END $$;
CREATE FUNCTION public.forklift_assessment_history(p_session bytea,p_entitlement uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE a record; attempts jsonb;
BEGIN
 SELECT * INTO a FROM public.student_learning_assignment(p_session,p_entitlement,false,false);
 IF NOT FOUND OR a.course<>'forklift' THEN RETURN NULL; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'assessmentVersion',assessment_version,'correct',score,'total',total,'passed',passed,'criticalMissed',critical_missed,'submittedAt',submitted_at) ORDER BY submitted_at DESC,id DESC),'[]'::jsonb)
 INTO attempts FROM (SELECT * FROM public.forklift_assessment_attempts WHERE employer_id=a.tenant AND entitlement_id=p_entitlement AND account_id=a.learner ORDER BY submitted_at DESC,id DESC LIMIT 50) recent;
 RETURN jsonb_build_object('active',a.active,'attempts',attempts);
END $$;
REVOKE ALL ON FUNCTION public.submit_forklift_assessment(bytea,uuid,uuid,text,jsonb),public.forklift_assessment_history(bytea,uuid) FROM PUBLIC;
COMMIT;
