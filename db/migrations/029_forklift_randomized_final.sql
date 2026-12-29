-- Replace the 200-question release target with the authored 40-question exam.
-- Preserve prior attempts/releases; only new approved 40-item releases can start this exam.
BEGIN;
ALTER TABLE public.approved_learning_releases DROP CONSTRAINT forklift_release_bank_required;
ALTER TABLE public.approved_learning_releases ADD CONSTRAINT forklift_release_bank_required CHECK(course_key<>'forklift' OR jsonb_array_length(questions)=40) NOT VALID;
ALTER TABLE public.forklift_assessment_attempts ADD COLUMN exam_items jsonb,
 ADD COLUMN curriculum_revision text,
 ADD CONSTRAINT forklift_randomized_attempt_shape CHECK(assessment_version<>'forklift-final-v2' OR (exam_items IS NOT NULL AND jsonb_typeof(exam_items)='array' AND jsonb_array_length(exam_items)=40 AND curriculum_revision IS NOT NULL AND curriculum_revision ~ '^[a-f0-9]{16}$' AND entitlement_id IS NOT NULL AND request_id=id AND total=40));
CREATE UNIQUE INDEX forklift_one_open_final ON public.forklift_assessment_attempts(employer_id,entitlement_id,curriculum_revision) WHERE assessment_version='forklift-final-v2' AND submitted_at IS NULL;
-- The old fixed-key endpoint may still grade module quizzes, never an official final.
CREATE OR REPLACE FUNCTION public.submit_forklift_assessment(p_session bytea,p_entitlement uuid,p_request uuid,p_version text,p_answers jsonb)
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
CREATE OR REPLACE FUNCTION public.forklift_assessment_history(p_session bytea,p_entitlement uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE a record; attempts jsonb;
BEGIN
 SELECT * INTO a FROM public.student_learning_assignment(p_session,p_entitlement,false,false);
 IF NOT FOUND OR a.course<>'forklift' THEN RETURN NULL; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'assessmentVersion',assessment_version,'correct',score,'total',total,'passed',passed,'criticalMissed',critical_missed,'submittedAt',submitted_at) ORDER BY submitted_at DESC,id DESC),'[]'::jsonb)
 INTO attempts FROM (SELECT * FROM public.forklift_assessment_attempts WHERE employer_id=a.tenant AND entitlement_id=p_entitlement AND account_id=a.learner AND submitted_at IS NOT NULL ORDER BY submitted_at DESC,id DESC LIMIT 50) recent;
 RETURN jsonb_build_object('active',a.active,'attempts',attempts);
END $$;

-- Internal result projection; never expose answer keys before submission.
CREATE FUNCTION public.forklift_exam_snapshot(p public.forklift_assessment_attempts)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE items jsonb;
BEGIN
 IF p.submitted_at IS NULL THEN
  SELECT jsonb_agg(jsonb_build_object('id',i-1,'prompt',q->>'prompt','choices',q->'choices') ORDER BY i) INTO items FROM jsonb_array_elements(p.exam_items) WITH ORDINALITY x(q,i);
  RETURN jsonb_build_object('state','ready','examId',p.id,'questions',items);
 END IF;
 SELECT jsonb_agg(jsonb_build_object('id',i-1,'prompt',q->>'prompt','choices',q->'choices','correct',q->'correct','selected',p.answers->((i-1)::integer),'explanation',q->>'explanation') ORDER BY i) INTO items FROM jsonb_array_elements(p.exam_items) WITH ORDINALITY x(q,i);
 RETURN jsonb_build_object('state',CASE WHEN p.passed THEN 'passed' ELSE 'retry' END,'examId',p.id,'correct',p.score,'total',p.total,'criticalMissed',p.critical_missed,'review',items);
END $$;
CREATE FUNCTION public.open_forklift_final(p_session bytea,p_entitlement uuid,p_revision text,p_retry boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE a record; release public.approved_learning_releases%ROWTYPE; prior public.forklift_assessment_attempts%ROWTYPE; shuffled jsonb; exam_id uuid;
BEGIN
 SELECT * INTO a FROM public.student_learning_assignment(p_session,p_entitlement,true,true);
 IF NOT FOUND OR a.course<>'forklift' OR NOT public.forklift_course_access(p_session,p_entitlement,p_revision) THEN RETURN jsonb_build_object('error','UNAVAILABLE'); END IF;
 SELECT * INTO release FROM public.approved_learning_releases WHERE course_key='forklift' AND curriculum_revision=p_revision;
 IF NOT FOUND OR jsonb_array_length(release.questions)<>40 THEN RETURN jsonb_build_object('error','UNAVAILABLE'); END IF;
 -- Validate all mandatory objectives and question metadata before any exam exists.
 IF (SELECT count(DISTINCT q->>'id') FROM jsonb_array_elements(release.questions) x(q))<>40
 OR (SELECT count(*) FROM jsonb_array_elements(release.questions) x(q) WHERE jsonb_typeof(q->'critical')='string')<>13
 OR (SELECT count(DISTINCT q->>'critical') FROM jsonb_array_elements(release.questions) x(q) WHERE q->>'critical' ~ '^SC(0[1-9]|1[0-3])$')<>13
 OR (SELECT count(DISTINCT q->>'module') FROM jsonb_array_elements(release.questions) x(q) WHERE q->>'module' ~ '^[1-6]$')<>6
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(release.questions) x(q) WHERE jsonb_array_length(q->'choices')<>4 OR q->>'id' !~ '^FK-[0-9]{2}$' OR coalesce(q->>'module','') !~ '^[1-6]$' OR NOT (q ? 'critical') OR jsonb_typeof(q->'critical') NOT IN ('null','string'))
 THEN RETURN jsonb_build_object('error','UNAVAILABLE'); END IF;
 SELECT * INTO prior FROM public.forklift_assessment_attempts WHERE employer_id=a.tenant AND entitlement_id=p_entitlement AND assessment_version='forklift-final-v2' AND curriculum_revision=p_revision ORDER BY started_at DESC,id DESC LIMIT 1;
 IF FOUND AND (prior.submitted_at IS NULL OR prior.passed OR p_retry IS DISTINCT FROM true) THEN RETURN public.forklift_exam_snapshot(prior); END IF;
 -- Both question order and each choice order are independently shuffled here.
 SELECT jsonb_agg(jsonb_build_object('prompt',q->>'prompt','choices',s.choices,'correct',s.correct,'critical',q->'critical','explanation',q->>'explanation') ORDER BY random())
 INTO shuffled FROM jsonb_array_elements(release.questions) x(q)
 CROSS JOIN LATERAL (
  SELECT jsonb_agg(v ORDER BY pos) AS choices,max(pos) FILTER(WHERE orig=(q->>'correct')::integer) AS correct
  FROM (SELECT v,i-1 AS orig,row_number() OVER(ORDER BY random())-1 AS pos FROM jsonb_array_elements(q->'choices') WITH ORDINALITY z(v,i)) positions
 ) s;
 exam_id:=gen_random_uuid();
 INSERT INTO public.forklift_assessment_attempts(employer_id,id,account_id,entitlement_id,request_id,assessment_version,curriculum_revision,exam_items,answers,total)
 VALUES(a.tenant,exam_id,a.learner,p_entitlement,exam_id,'forklift-final-v2',p_revision,shuffled,'[]'::jsonb,40) RETURNING * INTO prior;
 RETURN public.forklift_exam_snapshot(prior);
END $$;
CREATE FUNCTION public.submit_forklift_final(p_session bytea,p_entitlement uuid,p_revision text,p_exam uuid,p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE a record; prior public.forklift_assessment_attempts%ROWTYPE; n integer; missed text[];
BEGIN
 IF p_exam IS NULL OR jsonb_typeof(p_answers) IS DISTINCT FROM 'array' THEN RETURN jsonb_build_object('error','INVALID_ANSWERS'); END IF;
 IF jsonb_array_length(p_answers)<>40 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_answers) x(v) WHERE jsonb_typeof(v)<>'number' OR v::text !~ '^[0-3]$') THEN RETURN jsonb_build_object('error','INVALID_ANSWERS'); END IF;
 SELECT * INTO a FROM public.student_learning_assignment(p_session,p_entitlement,true,true);
 IF NOT FOUND OR a.course<>'forklift' OR NOT public.forklift_course_access(p_session,p_entitlement,p_revision) THEN RETURN jsonb_build_object('error','UNAVAILABLE'); END IF;
 SELECT * INTO prior FROM public.forklift_assessment_attempts WHERE employer_id=a.tenant AND entitlement_id=p_entitlement AND account_id=a.learner AND id=p_exam AND assessment_version='forklift-final-v2' AND curriculum_revision=p_revision FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','UNAVAILABLE'); END IF;
 IF prior.submitted_at IS NOT NULL THEN
  IF prior.answers IS DISTINCT FROM p_answers THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
  RETURN public.forklift_exam_snapshot(prior);
 END IF;
 SELECT count(*) FILTER(WHERE q->'correct'=p_answers->((i-1)::integer))::integer,
 coalesce(array_agg(q->>'critical' ORDER BY i) FILTER(WHERE q->>'critical' IS NOT NULL AND q->'correct'<>p_answers->((i-1)::integer)),ARRAY[]::text[])
 INTO n,missed FROM jsonb_array_elements(prior.exam_items) WITH ORDINALITY x(q,i);
 UPDATE public.forklift_assessment_attempts SET submitted_at=now(),answers=p_answers,score=n,passed=n>=32 AND cardinality(missed)=0,critical_missed=missed WHERE employer_id=a.tenant AND id=p_exam RETURNING * INTO prior;
 RETURN public.forklift_exam_snapshot(prior);
END $$;
REVOKE ALL ON FUNCTION public.forklift_exam_snapshot(public.forklift_assessment_attempts),public.open_forklift_final(bytea,uuid,text,boolean),public.submit_forklift_final(bytea,uuid,text,uuid,jsonb) FROM PUBLIC;
COMMIT;
