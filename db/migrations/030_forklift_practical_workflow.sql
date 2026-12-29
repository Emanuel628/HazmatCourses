BEGIN;
-- Existing evidence remains immutable. New practical scopes bind a verified
-- randomized final attempt to an employer contact; legacy scopes stay read-only.
ALTER TABLE public.forklift_training_scopes ADD COLUMN theory_attempt_id uuid,
 ADD FOREIGN KEY(employer_id,theory_attempt_id) REFERENCES public.forklift_assessment_attempts(employer_id,id);

CREATE FUNCTION public.forklift_practical_owner(p_session bytea)
RETURNS TABLE(tenant uuid,actor uuid) LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT o.employer_id,a.id FROM public.sessions s JOIN public.accounts a ON a.id=s.account_id
 JOIN public.employer_owners o ON o.account_id=a.id
 WHERE s.token_hash=p_session AND octet_length(p_session)=32 AND s.expires_at>now()
 AND s.last_seen_at>now()-interval '15 minutes' AND a.verified_at IS NOT NULL AND a.account_role='employer'
$$;

-- Private candidate source: exactly matched employee, claimed verified learner,
-- paid approved assignment and a submitted passing server-issued exam.
CREATE FUNCTION public.forklift_practical_candidates_internal(p_tenant uuid)
RETURNS TABLE(contact_id uuid,attempt_id uuid,operator_name text,completed_on date,revision text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT DISTINCT ON (c.id) c.id,f.id,c.first_name||' '||c.last_name,(f.submitted_at AT TIME ZONE 'UTC')::date,f.curriculum_revision
 FROM public.employee_contacts c
 JOIN public.enrollment_requests r ON r.employer_id=c.employer_id AND r.course_key='forklift'
  AND lower(c.first_name)=lower(r.learner_first) AND lower(c.last_name)=lower(r.learner_last) AND lower(c.email)=lower(r.learner_email)
 JOIN public.course_entitlements e ON e.employer_id=r.employer_id AND e.request_id=r.id AND e.revoked_at IS NULL
 JOIN public.accounts a ON a.id=e.claimed_account_id AND a.account_role='student' AND a.verified_at IS NOT NULL AND lower(a.email)=lower(r.learner_email)
 JOIN public.forklift_assessment_attempts f ON f.employer_id=e.employer_id AND f.entitlement_id=e.id AND f.account_id=a.id
 JOIN public.payment_orders p ON p.employer_id=e.employer_id AND p.request_id=r.id AND p.status='paid' AND p.paid_at IS NOT NULL AND p.stripe_payment_intent_id=e.payment_reference AND p.checkout_revision=f.curriculum_revision
 JOIN public.approved_learning_releases l ON l.course_key='forklift' AND l.curriculum_revision=f.curriculum_revision
 WHERE c.employer_id=p_tenant AND f.assessment_version='forklift-final-v2' AND f.submitted_at IS NOT NULL
 AND f.passed IS TRUE AND f.total=40 AND f.score BETWEEN 32 AND 40 AND cardinality(f.critical_missed)=0
 AND EXISTS(SELECT 1 FROM public.payment_events v WHERE v.employer_id=p.employer_id AND v.order_id=p.id
 AND v.event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded'))
 ORDER BY c.id,f.submitted_at DESC,f.id
$$;
CREATE FUNCTION public.forklift_practical_candidates(p_session bytea,p_search text,p_offset integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE authenticated_owner record; items jsonb; n integer;
BEGIN
 SELECT * INTO authenticated_owner FROM public.forklift_practical_owner(p_session);
 IF NOT FOUND THEN RETURN jsonb_build_object('error','UNAUTHENTICATED'); END IF;
 IF p_search IS NULL OR char_length(p_search)>160 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('contactId',contact_id,'attemptId',attempt_id,'operatorName',operator_name,'completedOn',completed_on,'revision',revision) ORDER BY operator_name,contact_id),'[]'::jsonb),count(*)
 INTO items,n FROM (SELECT * FROM public.forklift_practical_candidates_internal(authenticated_owner.tenant) WHERE strpos(lower(operator_name),lower(p_search))>0 OR p_search='' ORDER BY operator_name,contact_id LIMIT 26 OFFSET p_offset) x;
 RETURN jsonb_build_object('records',CASE WHEN n>25 THEN items-25 ELSE items END,'hasMore',n>25);
END $$;

CREATE FUNCTION public.forklift_practical_write(p_session bytea,p_action text,p_request uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE authenticated_owner record; candidate record; scope public.forklift_training_scopes%ROWTYPE;
 prior public.forklift_training_events%ROWTYPE; practical public.forklift_training_events%ROWTYPE;
 target_scope uuid; on_date date; event_kind text; outcome text; evidence jsonb; due date; item jsonb; task text;
 tasks text[]:=ARRAY['inspection','controls','travel','loadHandling','pedestrians','parking','energy','siteHazards'];
BEGIN
 SELECT * INTO authenticated_owner FROM public.forklift_practical_owner(p_session);
 IF NOT FOUND THEN RETURN jsonb_build_object('error','UNAUTHENTICATED'); END IF;
 IF p_request IS NULL OR p_action IS NULL OR p_action NOT IN ('scope','practical','evaluation') OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>24000 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(authenticated_owner.tenant::text,0));
 IF p_action='scope' THEN
  IF NOT (p_data ?& ARRAY['contactId','attemptId','equipmentScope','workplaceScope']) OR (p_data-ARRAY['contactId','attemptId','equipmentScope','workplaceScope'])<>'{}'::jsonb
   OR jsonb_typeof(p_data->'equipmentScope') IS DISTINCT FROM 'string' OR jsonb_typeof(p_data->'workplaceScope') IS DISTINCT FROM 'string'
   OR char_length(btrim(p_data->>'equipmentScope')) NOT BETWEEN 1 AND 600 OR char_length(btrim(p_data->>'workplaceScope')) NOT BETWEEN 1 AND 600 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
  SELECT * INTO scope FROM public.forklift_training_scopes WHERE employer_id=authenticated_owner.tenant AND id=p_request;
  IF FOUND THEN
   IF scope.operator_id::text<>p_data->>'contactId' OR scope.theory_attempt_id::text IS DISTINCT FROM p_data->>'attemptId' OR scope.equipment_scope<>btrim(p_data->>'equipmentScope') OR scope.workplace_scope<>btrim(p_data->>'workplaceScope') THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
   RETURN jsonb_build_object('scopeId',scope.id);
  END IF;
  SELECT * INTO candidate FROM public.forklift_practical_candidates_internal(authenticated_owner.tenant) WHERE contact_id::text=p_data->>'contactId' AND attempt_id::text=p_data->>'attemptId';
  IF NOT FOUND THEN RETURN jsonb_build_object('error','FORKLIFT_SCOPE_NOT_FOUND'); END IF;
  SELECT * INTO scope FROM public.forklift_training_scopes WHERE employer_id=authenticated_owner.tenant
   AND operator_id=candidate.contact_id AND theory_attempt_id=candidate.attempt_id
   AND equipment_scope=btrim(p_data->>'equipmentScope') AND workplace_scope=btrim(p_data->>'workplaceScope')
   ORDER BY recorded_at,id LIMIT 1;
  IF FOUND THEN RETURN jsonb_build_object('scopeId',scope.id); END IF;
  INSERT INTO public.forklift_training_scopes(employer_id,id,operator_id,operator_name,equipment_scope,workplace_scope,recorded_by,theory_attempt_id)
  VALUES(authenticated_owner.tenant,p_request,candidate.contact_id,candidate.operator_name,btrim(p_data->>'equipmentScope'),btrim(p_data->>'workplaceScope'),authenticated_owner.actor,candidate.attempt_id);
  INSERT INTO public.forklift_training_events(employer_id,id,scope_id,kind,occurred_on,evidence,recorded_by)
  VALUES(authenticated_owner.tenant,gen_random_uuid(),p_request,'theory_verified',candidate.completed_on,jsonb_build_object('attemptId',candidate.attempt_id,'revision',candidate.revision),authenticated_owner.actor);
  RETURN jsonb_build_object('scopeId',p_request);
 END IF;
 SELECT * INTO scope FROM public.forklift_training_scopes WHERE employer_id=authenticated_owner.tenant AND id::text=p_data->>'scopeId' AND theory_attempt_id IS NOT NULL;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','FORKLIFT_SCOPE_NOT_FOUND'); END IF;
 target_scope:=scope.id;
 event_kind:=CASE WHEN p_action='practical' THEN 'practical_completed' ELSE 'evaluation_recorded' END;
 SELECT * INTO prior FROM public.forklift_training_events WHERE employer_id=authenticated_owner.tenant AND id=p_request;
 IF FOUND THEN
  IF prior.scope_id<>target_scope OR prior.kind<>event_kind OR prior.evidence->'input' IS DISTINCT FROM p_data THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
  RETURN jsonb_build_object('eventId',prior.id,'outcome',prior.evidence->>'outcome','nextEvaluationOn',prior.evidence->>'nextEvaluationOn');
 END IF;
 IF NOT (p_data ?& ARRAY['scopeId','date','person','qualifications','attested','notes'])
  OR jsonb_typeof(p_data->'date') IS DISTINCT FROM 'string' OR p_data->>'date' !~ '^\d{4}-\d{2}-\d{2}$'
  OR jsonb_typeof(p_data->'person') IS DISTINCT FROM 'string' OR char_length(btrim(p_data->>'person')) NOT BETWEEN 1 AND 161
  OR jsonb_typeof(p_data->'qualifications') IS DISTINCT FROM 'string' OR char_length(btrim(p_data->>'qualifications')) NOT BETWEEN 1 AND 2000
  OR p_data->'attested' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_data->'notes') IS DISTINCT FROM 'string' OR char_length(p_data->>'notes')>2000 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
 BEGIN on_date:=(p_data->>'date')::date; EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END;
 IF to_char(on_date,'YYYY-MM-DD')<>p_data->>'date' OR on_date>(now() AT TIME ZONE 'UTC')::date
 OR on_date<(SELECT occurred_on FROM public.forklift_training_events WHERE employer_id=authenticated_owner.tenant AND scope_id=scope.id AND kind='theory_verified' ORDER BY recorded_at LIMIT 1)
 OR EXISTS(SELECT 1 FROM public.forklift_training_events WHERE employer_id=authenticated_owner.tenant AND scope_id=scope.id AND kind IN ('practical_completed','evaluation_recorded') AND occurred_on>on_date)
 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
 IF p_action='practical' THEN
  IF (p_data-ARRAY['scopeId','date','person','qualifications','attested','notes','demonstrations','exercises'])<>'{}'::jsonb
   OR jsonb_typeof(p_data->'demonstrations') IS DISTINCT FROM 'string' OR char_length(btrim(p_data->>'demonstrations')) NOT BETWEEN 1 AND 2000
   OR jsonb_typeof(p_data->'exercises') IS DISTINCT FROM 'string' OR char_length(btrim(p_data->>'exercises')) NOT BETWEEN 1 AND 2000 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
  outcome:='complete';
 ELSE
  IF (p_data-ARRAY['scopeId','date','person','qualifications','attested','notes','practicalId','tasks'])<>'{}'::jsonb OR jsonb_typeof(p_data->'tasks') IS DISTINCT FROM 'object' THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
  SELECT * INTO practical FROM public.forklift_training_events e WHERE employer_id=authenticated_owner.tenant AND e.scope_id=scope.id AND e.kind='practical_completed' AND e.evidence->>'outcome'='complete' AND NOT EXISTS(SELECT 1 FROM public.forklift_training_events w WHERE w.employer_id=e.employer_id AND w.scope_id=e.scope_id AND w.kind='evidence_withdrawn' AND w.related_event_id=e.id) ORDER BY e.recorded_at DESC,e.id DESC LIMIT 1;
  IF NOT FOUND OR practical.id::text IS DISTINCT FROM p_data->>'practicalId' OR on_date<practical.occurred_on THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
  IF NOT ((p_data->'tasks') ?& tasks) OR ((p_data->'tasks')-tasks)<>'{}'::jsonb THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
  outcome:='competent';
  FOREACH task IN ARRAY tasks LOOP
   item:=p_data->'tasks'->task;
   IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR NOT (item ?& ARRAY['status','reason']) OR (item-ARRAY['status','reason'])<>'{}'::jsonb OR jsonb_typeof(item->'status') IS DISTINCT FROM 'string'
    OR item->>'status' NOT IN ('competent','needs_improvement','not_observed','not_applicable') OR jsonb_typeof(item->'reason') IS DISTINCT FROM 'string' OR char_length(item->>'reason')>1000
    OR (item->>'status'<>'competent' AND char_length(btrim(item->>'reason'))=0) OR (item->>'status'='not_applicable' AND task IN ('inspection','controls','travel','parking','siteHazards'))
    THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
   IF item->>'status' IN ('needs_improvement','not_observed') THEN outcome:='needs_reassessment'; END IF;
  END LOOP;
  IF outcome='competent' THEN
   IF EXISTS(SELECT 1 FROM public.forklift_training_events prev
    CROSS JOIN LATERAL jsonb_each(prev.evidence->'input'->'tasks') t
    WHERE prev.employer_id=authenticated_owner.tenant AND prev.scope_id=scope.id AND prev.kind='evaluation_recorded'
    AND prev.related_event_id=practical.id AND t.value->>'status'='needs_improvement'
    AND NOT EXISTS(SELECT 1 FROM public.forklift_training_events w WHERE w.employer_id=prev.employer_id AND w.scope_id=prev.scope_id AND w.related_event_id=prev.id AND w.kind='evidence_withdrawn'))
   THEN RETURN jsonb_build_object('error','FORKLIFT_RETRAINING_REQUIRED'); END IF;
   due:=(on_date+interval '3 years')::date;
  END IF;
 END IF;
 evidence:=jsonb_build_object('input',p_data,'outcome',outcome,'nextEvaluationOn',due);
 INSERT INTO public.forklift_training_events(employer_id,id,scope_id,kind,occurred_on,evidence,related_event_id,recorded_by)
 VALUES(authenticated_owner.tenant,p_request,scope.id,event_kind,on_date,evidence,practical.id,authenticated_owner.actor);
 RETURN jsonb_build_object('eventId',p_request,'outcome',outcome,'nextEvaluationOn',due);
END $$;
REVOKE ALL ON FUNCTION public.forklift_practical_owner(bytea),public.forklift_practical_candidates_internal(uuid),public.forklift_practical_candidates(bytea,text,integer),public.forklift_practical_write(bytea,text,uuid,jsonb) FROM PUBLIC;
COMMIT;
