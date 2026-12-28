-- Trusted learning boundary. No releases, grades or certificates are seeded.
BEGIN;
CREATE TABLE public.approved_learning_releases (
 course_key text NOT NULL CHECK(course_key IN ('ground','air','sea')),
 curriculum_revision text NOT NULL CHECK(curriculum_revision ~ '^[a-f0-9]{16}$'),
 assessment_revision text NOT NULL CHECK(assessment_revision ~ '^[a-f0-9]{64}$'),
 required_routes text[] NOT NULL CHECK(cardinality(required_routes) BETWEEN 1 AND 1000),
 questions jsonb NOT NULL CHECK(jsonb_typeof(questions)='array' AND jsonb_array_length(questions) BETWEEN 1 AND 250),
 course_title text NOT NULL CHECK(char_length(btrim(course_title)) BETWEEN 1 AND 200),
 provider_name text NOT NULL CHECK(char_length(btrim(provider_name)) BETWEEN 1 AND 160),
 provider_address text NOT NULL CHECK(char_length(btrim(provider_address)) BETWEEN 1 AND 300),
 materials_reference text NOT NULL CHECK(char_length(btrim(materials_reference)) BETWEEN 1 AND 300),
 approval_reference text NOT NULL CHECK(char_length(btrim(approval_reference)) BETWEEN 1 AND 300),
 approved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(course_key,curriculum_revision)
);
CREATE TABLE public.student_lesson_visits (
 employer_id uuid NOT NULL,
 entitlement_id uuid NOT NULL,
 learner_account_id uuid NOT NULL,
 curriculum_revision text NOT NULL CHECK(curriculum_revision ~ '^[a-f0-9]{16}$'),
 route text NOT NULL CHECK(route ~ '^[a-z0-9-]{1,100}$'),
 first_seen_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 last_seen_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(employer_id,entitlement_id,curriculum_revision,route),
 FOREIGN KEY(employer_id,entitlement_id,learner_account_id) REFERENCES public.course_entitlements(employer_id,id,claimed_account_id),
 CHECK(first_seen_at<=last_seen_at)
);
CREATE TABLE public.student_final_attempts (
 employer_id uuid NOT NULL,
 entitlement_id uuid NOT NULL,
 learner_account_id uuid NOT NULL,
 course_key text NOT NULL,
 curriculum_revision text NOT NULL,
 attempt_number integer NOT NULL CHECK(attempt_number BETWEEN 1 AND 10000),
 request_id uuid NOT NULL,
 answers jsonb NOT NULL CHECK(jsonb_typeof(answers)='object'),
 cumulative_answers jsonb NOT NULL CHECK(jsonb_typeof(cumulative_answers)='object'),
 correct integer NOT NULL CHECK(correct>=0),
 total integer NOT NULL CHECK(total BETWEEN 1 AND 250 AND correct<=total),
 submitted_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(employer_id,entitlement_id,attempt_number),
 UNIQUE(employer_id,entitlement_id,request_id),
 FOREIGN KEY(employer_id,entitlement_id,learner_account_id) REFERENCES public.course_entitlements(employer_id,id,claimed_account_id),
 FOREIGN KEY(course_key,curriculum_revision) REFERENCES public.approved_learning_releases(course_key,curriculum_revision)
);
REVOKE ALL ON public.approved_learning_releases,public.student_lesson_visits,public.student_final_attempts FROM PUBLIC;
-- Guard approved material and attempt history even against accidental privileged mutation.
CREATE FUNCTION public.guard_learning_release() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE q jsonb; n integer; answer integer;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Approved learning releases and attempts are immutable' USING ERRCODE='23514'; END IF;
 IF TG_TABLE_NAME='student_final_attempts' THEN RETURN NEW; END IF;
 IF NEW.required_routes IS NULL OR cardinality(NEW.required_routes)<>(SELECT count(DISTINCT route) FROM unnest(NEW.required_routes) route)
 OR EXISTS(SELECT 1 FROM unnest(NEW.required_routes) route WHERE route IS NULL OR route !~ '^[a-z0-9-]{1,100}$') THEN
  RAISE EXCEPTION 'Invalid required routes' USING ERRCODE='23514';
 END IF;
 IF jsonb_typeof(NEW.questions) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid questions' USING ERRCODE='23514'; END IF;
 FOR q IN SELECT value FROM jsonb_array_elements(NEW.questions) LOOP
  IF jsonb_typeof(q) IS DISTINCT FROM 'object' OR jsonb_typeof(q->'prompt') IS DISTINCT FROM 'string'
  OR char_length(btrim(q->>'prompt')) NOT BETWEEN 1 AND 3000
  OR jsonb_typeof(q->'explanation') IS DISTINCT FROM 'string' OR char_length(btrim(q->>'explanation')) NOT BETWEEN 1 AND 5000
  OR jsonb_typeof(q->'choices') IS DISTINCT FROM 'array' OR jsonb_typeof(q->'correct') IS DISTINCT FROM 'number'
  OR (q->>'correct') !~ '^[0-9]$' THEN RAISE EXCEPTION 'Invalid release question' USING ERRCODE='23514'; END IF;
  n:=jsonb_array_length(q->'choices'); answer:=(q->>'correct')::integer;
  IF n NOT BETWEEN 2 AND 10 OR answer>=n OR n<>(SELECT count(DISTINCT value) FROM jsonb_array_elements(q->'choices'))
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(q->'choices') x(value) WHERE jsonb_typeof(value)<>'string' OR char_length(btrim(value#>>'{}')) NOT BETWEEN 1 AND 2000) THEN
   RAISE EXCEPTION 'Invalid release choices' USING ERRCODE='23514';
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER approved_release_guard BEFORE INSERT OR UPDATE OR DELETE ON public.approved_learning_releases FOR EACH ROW EXECUTE FUNCTION public.guard_learning_release();
CREATE TRIGGER student_attempt_guard BEFORE UPDATE OR DELETE ON public.student_final_attempts FOR EACH ROW EXECUTE FUNCTION public.guard_learning_release();

-- Internal helper derives tenant and learner solely from the verified session and
-- exact owned entitlement. The caller may choose an opaque assignment ID, not a tenant.
-- Payment and entitlement rows are locked before any progress or grading write.
CREATE FUNCTION public.student_learning_assignment(p_session bytea,p_entitlement uuid,p_require_active boolean,p_lock boolean)
RETURNS TABLE(tenant uuid,learner uuid,request_id uuid,course text,active boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE who uuid; matches integer;
BEGIN
 who:=public.student_session_account(p_session,true);
 IF who IS NULL OR p_entitlement IS NULL THEN RETURN; END IF;
 SELECT count(*) INTO matches FROM public.course_entitlements e WHERE e.id=p_entitlement AND e.claimed_account_id=who;
 IF matches<>1 THEN RETURN; END IF;
 IF p_lock THEN
  PERFORM p.id FROM public.payment_orders p JOIN public.course_entitlements e ON e.employer_id=p.employer_id AND e.request_id=p.request_id
  WHERE e.id=p_entitlement AND e.claimed_account_id=who FOR UPDATE OF p;
  PERFORM e.id FROM public.course_entitlements e WHERE e.id=p_entitlement AND e.claimed_account_id=who FOR UPDATE OF e;
 END IF;
 RETURN QUERY
 SELECT e.employer_id,who,r.id,r.course_key,
   (e.revoked_at IS NULL AND coalesce(p.status='paid' AND p.paid_at IS NOT NULL AND p.stripe_payment_intent_id=e.payment_reference
   AND EXISTS(SELECT 1 FROM public.payment_events v WHERE v.employer_id=p.employer_id AND v.order_id=p.id
    AND v.event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded')),false))
 FROM public.course_entitlements e JOIN public.enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
 JOIN public.accounts a ON a.id=who AND a.verified_at IS NOT NULL AND lower(a.email)=lower(r.learner_email)
 LEFT JOIN public.payment_orders p ON p.employer_id=e.employer_id AND p.request_id=e.request_id
 WHERE e.id=p_entitlement AND e.claimed_account_id=who
 AND (NOT p_require_active OR (e.revoked_at IS NULL AND p.status='paid' AND p.paid_at IS NOT NULL AND p.stripe_payment_intent_id=e.payment_reference
 AND EXISTS(SELECT 1 FROM public.payment_events v WHERE v.employer_id=p.employer_id AND v.order_id=p.id
 AND v.event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded'))));
END $$;
CREATE FUNCTION public.record_student_lesson(p_session bytea,p_entitlement uuid,p_revision text,p_route text,p_record boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE a record;
BEGIN
 IF p_revision IS NULL OR p_revision !~ '^[a-f0-9]{16}$' OR p_route IS NULL OR p_route !~ '^[a-z0-9-]{1,100}$' OR p_record IS NULL THEN RETURN false; END IF;
 SELECT * INTO a FROM public.student_learning_assignment(p_session,p_entitlement,true,p_record);
 IF NOT FOUND OR a.course<>'ground' THEN RETURN false; END IF;
 IF p_record THEN
  INSERT INTO public.student_lesson_visits(employer_id,entitlement_id,learner_account_id,curriculum_revision,route)
   VALUES(a.tenant,p_entitlement,a.learner,p_revision,p_route)
   ON CONFLICT(employer_id,entitlement_id,curriculum_revision,route) DO UPDATE SET last_seen_at=greatest(public.student_lesson_visits.last_seen_at,excluded.last_seen_at);
  -- A delivered page is a start, not proof of comprehension or completion.
  -- Only a release-approved required page establishes authoritative start evidence.
  IF EXISTS(SELECT 1 FROM public.approved_learning_releases l WHERE l.course_key=a.course AND l.curriculum_revision=p_revision AND p_route=ANY(l.required_routes)) THEN
   INSERT INTO public.platform_training_records(employer_id,entitlement_id,learner_account_id,curriculum_revision,evidence_reference,started_at,recorded_at)
   VALUES(a.tenant,p_entitlement,a.learner,p_revision,'learning:'||p_entitlement||':'||p_revision,statement_timestamp(),statement_timestamp())
   ON CONFLICT(employer_id,entitlement_id) DO NOTHING;
  END IF;
 END IF;
 RETURN true;
END $$;

CREATE FUNCTION public.student_certificate_snapshot(p_tenant uuid,p_entitlement uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('reference',reference,'employeeName',employee_name,'title',course_title,
 'provider',provider_name,'providerAddress',provider_address,'materials',materials_reference,'revision',curriculum_revision,
 'assessmentRevision',assessment_revision,'evidence',evidence_reference,'completedAt',completed_at,'correct',assessment_correct,
 'total',assessment_total,'issuedAt',issued_at,'withdrawnAt',withdrawn_at,'withdrawalReason',withdrawal_reason)
 ORDER BY issued_at DESC,reference),'[]'::jsonb)
 FROM public.course_completion_certificates WHERE employer_id=p_tenant AND entitlement_id=p_entitlement
$$;

CREATE FUNCTION public.student_learning_overview(p_session bytea,p_revision text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE who uuid; result jsonb;
BEGIN
 who:=public.student_session_account(p_session,true);
 IF who IS NULL THEN RETURN NULL; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('assignment',e.id,'course',r.course_key,'company',o.name,
   'active',(e.revoked_at IS NULL AND coalesce(p.status='paid' AND p.paid_at IS NOT NULL AND p.stripe_payment_intent_id=e.payment_reference
   AND EXISTS(SELECT 1 FROM public.payment_events v WHERE v.employer_id=p.employer_id AND v.order_id=p.id
   AND v.event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded')),false)),
   'visited',coalesce(visit.n,0),'lastRoute',visit.last_route,'certificates',public.student_certificate_snapshot(e.employer_id,e.id))
   ORDER BY e.created_at DESC,e.id),'[]'::jsonb) INTO result
 FROM public.course_entitlements e JOIN public.enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
 JOIN public.employers o ON o.id=e.employer_id
 JOIN public.accounts a ON a.id=who AND a.verified_at IS NOT NULL AND lower(a.email)=lower(r.learner_email)
 LEFT JOIN public.payment_orders p ON p.employer_id=e.employer_id AND p.request_id=e.request_id
 LEFT JOIN LATERAL (SELECT count(*)::integer AS n,(array_agg(v.route ORDER BY v.last_seen_at DESC,v.route))[1] AS last_route
   FROM public.student_lesson_visits v WHERE v.employer_id=e.employer_id AND v.entitlement_id=e.id AND v.curriculum_revision=p_revision) visit ON true
 WHERE e.claimed_account_id=who;
 RETURN result;
END $$;

CREATE FUNCTION public.student_final_state(p_session bytea,p_entitlement uuid,p_revision text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE a record; release public.approved_learning_releases%ROWTYPE; prior public.student_final_attempts%ROWTYPE;
 training public.platform_training_records%ROWTYPE; visited integer; total integer; answered jsonb; state text; pending jsonb; review jsonb;
BEGIN
 SELECT * INTO a FROM public.student_learning_assignment(p_session,p_entitlement,false,false);
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF NOT a.active THEN RETURN jsonb_build_object('state','inactive','certificates',public.student_certificate_snapshot(a.tenant,p_entitlement)); END IF;
 SELECT * INTO release FROM public.approved_learning_releases WHERE course_key=a.course AND curriculum_revision=p_revision;
 IF NOT FOUND OR a.course<>'ground' THEN RETURN jsonb_build_object('state','unreleased'); END IF;
 total:=jsonb_array_length(release.questions);
 SELECT * INTO training FROM public.platform_training_records WHERE employer_id=a.tenant AND entitlement_id=p_entitlement;
 SELECT * INTO prior FROM public.student_final_attempts WHERE employer_id=a.tenant AND entitlement_id=p_entitlement ORDER BY attempt_number DESC LIMIT 1;
 IF (training.entitlement_id IS NOT NULL AND (training.curriculum_revision<>p_revision OR training.evidence_reference<>'learning:'||p_entitlement||':'||p_revision))
 OR (prior.entitlement_id IS NOT NULL AND prior.curriculum_revision<>p_revision)
 OR (training.completed_at IS NOT NULL AND prior.entitlement_id IS NULL) THEN RETURN jsonb_build_object('state','revision_conflict'); END IF;
 SELECT count(*)::integer INTO visited FROM public.student_lesson_visits WHERE employer_id=a.tenant AND entitlement_id=p_entitlement
 AND curriculum_revision=p_revision AND route=ANY(release.required_routes);
 IF visited<>cardinality(release.required_routes) THEN RETURN jsonb_build_object('state','locked','visited',visited,'required',cardinality(release.required_routes)); END IF;
 answered:=coalesce(prior.cumulative_answers,'{}'::jsonb);
 state:=CASE WHEN prior.attempt_number IS NULL THEN 'ready' WHEN prior.correct*5>=total*4 THEN 'passed' ELSE 'retry' END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i-1,'prompt',q->>'prompt','choices',q->'choices') ORDER BY i),'[]'::jsonb)
 INTO pending FROM jsonb_array_elements(release.questions) WITH ORDINALITY AS x(q,i)
 WHERE state<>'passed' AND (answered->((i-1)::text)) IS DISTINCT FROM q->'correct';
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i-1,'prompt',q->>'prompt','choices',q->'choices',
 'selected',answered->((i-1)::text),'correct',q->'correct','explanation',q->>'explanation') ORDER BY i),'[]'::jsonb)
 INTO review FROM jsonb_array_elements(release.questions) WITH ORDINALITY AS x(q,i) WHERE answered ? ((i-1)::text);
 RETURN jsonb_build_object('state',state,'attempts',coalesce(prior.attempt_number,0),'correct',coalesce(prior.correct,0),'total',total,
 'questions',pending,'review',review,'certificates',public.student_certificate_snapshot(a.tenant,p_entitlement));
END $$;

-- The exact evidence fingerprint matches trainingEvidenceVersion in the
-- employer read service: compact JSON, strings and numbers, UTC microseconds.
CREATE FUNCTION public.student_evidence_hash(p_tenant uuid,p_entitlement uuid)
RETURNS bytea LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT sha256(convert_to('['||concat_ws(',',
 to_json('platform'::text)::text,to_json(r.id::text)::text,to_json(r.learner_first)::text,to_json(r.learner_last)::text,
 to_json(r.learner_email)::text,to_json(r.course_key)::text,to_json(to_char(t.completed_at AT TIME ZONE 'UTC','YYYY-MM-DD'))::text,
 to_json(t.curriculum_revision)::text,to_json(t.evidence_reference)::text,
 to_json(to_char(t.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))::text,
 to_json(to_char(t.completed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))::text,
 to_json(to_char(t.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))::text,
 t.assessment_correct::text,t.assessment_total::text)||']','UTF8'))
 FROM public.platform_training_records t JOIN public.course_entitlements e ON e.employer_id=t.employer_id AND e.id=t.entitlement_id
 JOIN public.enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
 WHERE t.employer_id=p_tenant AND t.entitlement_id=p_entitlement AND t.completed_at IS NOT NULL
$$;

CREATE FUNCTION public.submit_student_final(p_session bytea,p_entitlement uuid,p_revision text,p_request uuid,p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE a record; release public.approved_learning_releases%ROWTYPE; prior public.student_final_attempts%ROWTYPE;
 existing public.student_final_attempts%ROWTYPE; current_state jsonb; expected jsonb; merged jsonb; correct integer; total integer; round integer;
BEGIN
 IF p_request IS NULL OR jsonb_typeof(p_answers) IS DISTINCT FROM 'object' THEN RETURN jsonb_build_object('error','INVALID_ANSWERS'); END IF;
 SELECT * INTO a FROM public.student_learning_assignment(p_session,p_entitlement,true,true);
 IF NOT FOUND THEN RETURN jsonb_build_object('error','UNAVAILABLE'); END IF;
 SELECT * INTO existing FROM public.student_final_attempts WHERE employer_id=a.tenant AND entitlement_id=p_entitlement AND request_id=p_request;
 IF FOUND THEN
  IF existing.curriculum_revision<>p_revision OR existing.answers IS DISTINCT FROM p_answers THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
  RETURN public.student_final_state(p_session,p_entitlement,p_revision);
 END IF;
 current_state:=public.student_final_state(p_session,p_entitlement,p_revision);
 IF current_state->>'state' NOT IN ('ready','retry') OR current_state IS NULL THEN RETURN jsonb_build_object('error','NOT_READY'); END IF;
 SELECT * INTO release FROM public.approved_learning_releases WHERE course_key=a.course AND curriculum_revision=p_revision;
 expected:=current_state->'questions';
 IF (SELECT count(*) FROM jsonb_object_keys(p_answers))<>jsonb_array_length(expected)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(expected) q
   WHERE NOT p_answers ? (q->>'id') OR jsonb_typeof(p_answers->(q->>'id')) IS DISTINCT FROM 'number'
   OR (p_answers->>(q->>'id')) !~ '^[0-9]$'
   OR (p_answers->>(q->>'id'))::integer>=jsonb_array_length(q->'choices'))
 THEN RETURN jsonb_build_object('error','INVALID_ANSWERS'); END IF;
 SELECT * INTO prior FROM public.student_final_attempts WHERE employer_id=a.tenant AND entitlement_id=p_entitlement ORDER BY attempt_number DESC LIMIT 1;
 round:=coalesce(prior.attempt_number,0)+1;
 IF round>10000 THEN RETURN jsonb_build_object('error','NOT_READY'); END IF;
 merged:=coalesce(prior.cumulative_answers,'{}'::jsonb)||p_answers;
 total:=jsonb_array_length(release.questions);
 SELECT count(*)::integer INTO correct FROM jsonb_array_elements(release.questions) WITH ORDINALITY x(q,i) WHERE merged->((i-1)::text)=q->'correct';
 INSERT INTO public.student_final_attempts(employer_id,entitlement_id,learner_account_id,course_key,curriculum_revision,attempt_number,request_id,answers,cumulative_answers,correct,total)
 VALUES(a.tenant,p_entitlement,a.learner,a.course,p_revision,round,p_request,p_answers,merged,correct,total);
 -- Create a start only from the actual retained visits, if the release was approved after visits.
 INSERT INTO public.platform_training_records(employer_id,entitlement_id,learner_account_id,curriculum_revision,evidence_reference,started_at,recorded_at)
 SELECT a.tenant,p_entitlement,a.learner,p_revision,'learning:'||p_entitlement||':'||p_revision,min(first_seen_at),statement_timestamp()
 FROM public.student_lesson_visits WHERE employer_id=a.tenant AND entitlement_id=p_entitlement AND curriculum_revision=p_revision AND route=ANY(release.required_routes)
 ON CONFLICT(employer_id,entitlement_id) DO NOTHING;
 IF correct*5>=total*4 THEN
  UPDATE public.platform_training_records SET completed_at=statement_timestamp(),recorded_at=statement_timestamp(),assessment_correct=correct,assessment_total=total
  WHERE employer_id=a.tenant AND entitlement_id=p_entitlement AND curriculum_revision=p_revision AND completed_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Completion evidence conflict' USING ERRCODE='23514'; END IF;
  INSERT INTO public.course_completion_certificates(employer_id,entitlement_id,reference,request_id,evidence_hash,course_key,employee_name,
   course_title,provider_name,provider_address,materials_reference,curriculum_revision,assessment_revision,evidence_reference,completed_at,assessment_correct,assessment_total)
  SELECT a.tenant,p_entitlement,gen_random_uuid(),gen_random_uuid(),public.student_evidence_hash(a.tenant,p_entitlement),a.course,
   r.learner_first||' '||r.learner_last,release.course_title,release.provider_name,release.provider_address,release.materials_reference,
   p_revision,release.assessment_revision,t.evidence_reference,t.completed_at,t.assessment_correct,t.assessment_total
  FROM public.platform_training_records t JOIN public.enrollment_requests r ON r.employer_id=a.tenant AND r.id=a.request_id
  WHERE t.employer_id=a.tenant AND t.entitlement_id=p_entitlement;
 END IF;
 RETURN public.student_final_state(p_session,p_entitlement,p_revision);
END $$;
REVOKE ALL ON FUNCTION public.guard_learning_release(),public.student_learning_assignment(bytea,uuid,boolean,boolean),
 public.record_student_lesson(bytea,uuid,text,text,boolean),public.student_certificate_snapshot(uuid,uuid),
 public.student_learning_overview(bytea,text),public.student_final_state(bytea,uuid,text),public.student_evidence_hash(uuid,uuid),
 public.submit_student_final(bytea,uuid,text,uuid,jsonb) FROM PUBLIC;
COMMIT;
