BEGIN;
-- Central projection: historical records remain intact; never fall back to an
-- older authorization/evaluation after a newer one is withdrawn or superseded.
CREATE FUNCTION public.forklift_latest_valid(p_tenant uuid,p_scope uuid,p_kind text)
RETURNS public.forklift_training_events LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT e.* FROM (SELECT * FROM public.forklift_training_events WHERE employer_id=p_tenant AND scope_id=p_scope
 AND kind=p_kind ORDER BY recorded_at DESC,id DESC LIMIT 1) e
 WHERE NOT EXISTS(SELECT 1 FROM public.forklift_training_events w WHERE w.employer_id=p_tenant AND w.scope_id=p_scope
 AND w.kind='evidence_withdrawn' AND w.related_event_id=e.id)
$$;

CREATE FUNCTION public.forklift_certification_state(p_tenant uuid,p_scope uuid,p_today date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE s public.forklift_training_scopes%ROWTYPE; t public.forklift_training_events%ROWTYPE;
 p public.forklift_training_events%ROWTYPE; e public.forklift_training_events%ROWTYPE;
 c public.forklift_training_events%ROWTYPE; a public.forklift_training_events%ROWTYPE; r public.forklift_training_events%ROWTYPE;
 last_trigger timestamptz; ready boolean; certified boolean; authorized boolean; due date; status text;
BEGIN
 SELECT * INTO s FROM public.forklift_training_scopes WHERE employer_id=p_tenant AND id=p_scope;
 IF NOT FOUND OR s.theory_attempt_id IS NULL THEN RETURN jsonb_build_object('status','legacy_unverified'); END IF;
 t:=public.forklift_latest_valid(p_tenant,p_scope,'theory_verified');
 p:=public.forklift_latest_valid(p_tenant,p_scope,'practical_completed');
 e:=public.forklift_latest_valid(p_tenant,p_scope,'evaluation_recorded');
 c:=public.forklift_latest_valid(p_tenant,p_scope,'certification_recorded');
 a:=public.forklift_latest_valid(p_tenant,p_scope,'authorization_granted');
 SELECT max(recorded_at) INTO last_trigger FROM public.forklift_training_events WHERE employer_id=p_tenant AND scope_id=p_scope AND kind='refresher_opened';
 SELECT * INTO r FROM public.forklift_training_events x WHERE employer_id=p_tenant AND scope_id=p_scope AND kind='refresher_opened'
 AND NOT EXISTS(SELECT 1 FROM public.forklift_training_events y WHERE y.employer_id=x.employer_id AND y.scope_id=x.scope_id AND y.kind='refresher_resolved' AND y.related_event_id=x.id)
 ORDER BY recorded_at DESC,id DESC LIMIT 1;
 IF e.evidence->>'outcome'='competent' AND e.related_event_id=p.id THEN due:=(e.evidence->>'nextEvaluationOn')::date; END IF;
 ready:=coalesce(t.id IS NOT NULL AND t.evidence->>'attemptId'=s.theory_attempt_id::text
  AND p.evidence->>'outcome'='complete' AND p.evidence->'input'->'attested'='true'::jsonb
  AND e.evidence->'input'->'attested'='true'::jsonb AND e.related_event_id=p.id AND e.recorded_at>=p.recorded_at
  AND p.occurred_on>=t.occurred_on AND e.occurred_on>=p.occurred_on AND e.occurred_on<=p_today
  AND due>p_today AND r.id IS NULL AND (last_trigger IS NULL OR p.recorded_at>last_trigger),false);
 certified:=coalesce(ready AND c.related_event_id=e.id AND c.evidence->'record'->>'practicalId'=p.id::text
  AND c.evidence->'record'->>'theoryId'=t.id::text AND c.recorded_at>=e.recorded_at
  AND (last_trigger IS NULL OR c.recorded_at>last_trigger),false);
 authorized:=coalesce(certified AND a.related_event_id=c.id AND a.recorded_at>=c.recorded_at AND NOT EXISTS(
  SELECT 1 FROM public.forklift_training_events z WHERE z.employer_id=p_tenant AND z.scope_id=p_scope
  AND z.kind='authorization_suspended' AND z.related_event_id=a.id),false);
 status:=CASE WHEN r.id IS NOT NULL THEN 'refresher_required' WHEN t.id IS NULL THEN 'theory_unverified'
 WHEN p.id IS NULL THEN 'practical_pending' WHEN due IS NOT NULL AND due<=p_today THEN 'evaluation_due'
 WHEN NOT ready THEN 'evaluation_pending' WHEN NOT certified THEN 'certification_pending'
 WHEN NOT authorized THEN 'authorization_pending' ELSE 'authorized' END;
 RETURN jsonb_build_object('status',status,'asOf',p_today,'canCertify',ready AND NOT certified,'certified',certified,'authorized',authorized,
 'theoryId',t.id,'practicalId',p.id,'evaluationId',e.id,'nextEvaluationOn',due,
 'certificationId',CASE WHEN certified THEN c.id END,'authorizationId',CASE WHEN authorized THEN a.id END,
 'refresherId',r.id,'refresherDate',r.occurred_on,'refresherReason',r.evidence->'input'->>'reason',
 'canResolveRefresher',coalesce(r.id IS NOT NULL AND t.id IS NOT NULL AND p.recorded_at>last_trigger AND p.occurred_on>=r.occurred_on AND e.recorded_at>=p.recorded_at AND e.related_event_id=p.id AND due>p_today,false));
END $$;

CREATE FUNCTION public.forklift_certification_status(p_session bytea,p_scopes uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE own record; result jsonb;
BEGIN
 SELECT * INTO own FROM public.forklift_practical_owner(p_session);
 IF NOT FOUND THEN RETURN jsonb_build_object('error','UNAUTHENTICATED'); END IF;
 IF p_scopes IS NULL OR cardinality(p_scopes)>50 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
 SELECT coalesce(jsonb_object_agg(id,public.forklift_certification_state(own.tenant,id,(now() AT TIME ZONE 'UTC')::date)),'{}'::jsonb)
 INTO result FROM public.forklift_training_scopes WHERE employer_id=own.tenant AND id=ANY(p_scopes);
 RETURN result;
END $$;

CREATE FUNCTION public.forklift_certification_write(p_session bytea,p_action text,p_request uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE own record; s public.forklift_training_scopes%ROWTYPE; existing public.forklift_training_events%ROWTYPE;
 target public.forklift_training_events%ROWTYPE; t public.forklift_training_events%ROWTYPE; p public.forklift_training_events%ROWTYPE; e public.forklift_training_events%ROWTYPE;
 st jsonb; event_kind text; link uuid; details jsonb; provider text; certifier text; today date:=(now() AT TIME ZONE 'UTC')::date;
BEGIN
 SELECT * INTO own FROM public.forklift_practical_owner(p_session);
 IF NOT FOUND THEN RETURN jsonb_build_object('error','UNAUTHENTICATED'); END IF;
 IF p_request IS NULL OR p_action IS NULL OR p_action NOT IN ('certify','authorize','suspend','refresher','resolve','withdraw')
 OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>12000 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(own.tenant::text,0));
 SELECT * INTO s FROM public.forklift_training_scopes WHERE employer_id=own.tenant AND id::text=p_data->>'scopeId' AND theory_attempt_id IS NOT NULL;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','FORKLIFT_SCOPE_NOT_FOUND'); END IF;
 event_kind:=CASE p_action WHEN 'certify' THEN 'certification_recorded' WHEN 'authorize' THEN 'authorization_granted'
 WHEN 'suspend' THEN 'authorization_suspended' WHEN 'refresher' THEN 'refresher_opened' WHEN 'resolve' THEN 'refresher_resolved' ELSE 'evidence_withdrawn' END;
 SELECT * INTO existing FROM public.forklift_training_events WHERE employer_id=own.tenant AND id=p_request;
 IF FOUND THEN
  IF existing.scope_id<>s.id OR existing.kind<>event_kind OR existing.evidence->'input' IS DISTINCT FROM p_data THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
  RETURN jsonb_build_object('eventId',existing.id);
 END IF;
 st:=public.forklift_certification_state(own.tenant,s.id,today);
 details:=jsonb_build_object('input',p_data);
 IF p_action='certify' THEN
  IF (p_data-ARRAY['scopeId','evaluationId','practicalId','person','attested'])<>'{}'::jsonb
  OR p_data->'attested' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_data->'person') IS DISTINCT FROM 'string'
  OR char_length(btrim(p_data->>'person')) NOT BETWEEN 1 AND 161 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
  IF st->'canCertify' IS DISTINCT FROM 'true'::jsonb OR st->>'evaluationId' IS DISTINCT FROM p_data->>'evaluationId'
  OR st->>'practicalId' IS DISTINCT FROM p_data->>'practicalId' THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
  t:=public.forklift_latest_valid(own.tenant,s.id,'theory_verified');
  p:=public.forklift_latest_valid(own.tenant,s.id,'practical_completed');
  e:=public.forklift_latest_valid(own.tenant,s.id,'evaluation_recorded');
  SELECT l.provider_name INTO provider FROM public.approved_learning_releases l WHERE l.course_key='forklift' AND l.curriculum_revision=t.evidence->>'revision';
  IF NOT FOUND THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
  SELECT name INTO certifier FROM public.employers WHERE id=own.tenant;
  link:=e.id;
  details:=details||jsonb_build_object('record',jsonb_build_object('operatorName',s.operator_name,'employerName',certifier,
  'equipmentScope',s.equipment_scope,'workplaceScope',s.workplace_scope,'theoryDate',t.occurred_on,'theoryProvider',provider,
  'theoryId',t.id,'practicalId',p.id,'evaluationId',e.id,'trainingDate',p.occurred_on,'trainerName',p.evidence->'input'->>'person',
  'evaluationDate',e.occurred_on,'evaluatorName',e.evidence->'input'->>'person','nextEvaluationOn',st->>'nextEvaluationOn',
  'certifiedBy',btrim(p_data->>'person'),'certifiedOn',today));
 ELSIF p_action='authorize' THEN
  IF (p_data-ARRAY['scopeId','certificationId','attested'])<>'{}'::jsonb OR p_data->'attested' IS DISTINCT FROM 'true'::jsonb THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
  IF st->'certified' IS DISTINCT FROM 'true'::jsonb OR st->'authorized'='true'::jsonb OR st->>'certificationId' IS DISTINCT FROM p_data->>'certificationId' THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
  link:=(st->>'certificationId')::uuid;
 ELSE
  IF jsonb_typeof(p_data->'reason') IS DISTINCT FROM 'string' OR char_length(btrim(p_data->>'reason')) NOT BETWEEN 1 AND 2000 THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
  IF p_action='refresher' THEN
   IF (p_data-ARRAY['scopeId','reason','trigger'])<>'{}'::jsonb OR coalesce(p_data->>'trigger','') NOT IN ('unsafe_operation','accident_near_miss','unsafe_evaluation','different_truck','workplace_change','other') THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
  ELSE
   IF (p_data-ARRAY['scopeId','reason','targetId'])<>'{}'::jsonb THEN RETURN jsonb_build_object('error','INVALID_REQUEST'); END IF;
   SELECT * INTO target FROM public.forklift_training_events WHERE employer_id=own.tenant AND scope_id=s.id AND id::text=p_data->>'targetId';
   IF NOT FOUND THEN RETURN jsonb_build_object('error','FORKLIFT_SCOPE_NOT_FOUND'); END IF;
   link:=target.id;
   IF p_action='resolve' THEN
    IF st->'canResolveRefresher' IS DISTINCT FROM 'true'::jsonb OR st->>'refresherId' IS DISTINCT FROM link::text THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
    details:=details||jsonb_build_object('practicalId',st->>'practicalId','evaluationId',st->>'evaluationId');
   ELSIF p_action='suspend' THEN
    IF st->>'authorizationId' IS DISTINCT FROM link::text THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
   ELSE
    IF target.kind NOT IN ('practical_completed','evaluation_recorded','certification_recorded','authorization_granted') OR NOT (target.evidence ? 'input')
    OR EXISTS(SELECT 1 FROM public.forklift_training_events w WHERE employer_id=own.tenant AND scope_id=s.id AND kind='evidence_withdrawn' AND related_event_id=link)
    THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT'); END IF;
    -- Withdrawals invalidate current permission even if an older record is
    -- corrected; a new review must be recorded, not silently resurrected.
   END IF;
  END IF;
 END IF;
 INSERT INTO public.forklift_training_events(employer_id,id,scope_id,kind,occurred_on,evidence,related_event_id,recorded_by,recorded_at)
 VALUES(own.tenant,p_request,s.id,event_kind,today,details,link,own.actor,clock_timestamp());
 -- A withdrawal of older evidence conservatively blocks authorization and
 -- requires corrective review, without deleting the original record.
 IF p_action='withdraw' THEN
  INSERT INTO public.forklift_training_events(employer_id,id,scope_id,kind,occurred_on,evidence,recorded_by,recorded_at)
  VALUES(own.tenant,gen_random_uuid(),s.id,'refresher_opened',today,jsonb_build_object('input',jsonb_build_object('trigger','other','reason','Evidence withdrawn: '||btrim(p_data->>'reason'))),own.actor,clock_timestamp());
 END IF;
 RETURN jsonb_build_object('eventId',p_request);
END $$;
REVOKE ALL ON FUNCTION public.forklift_latest_valid(uuid,uuid,text),public.forklift_certification_state(uuid,uuid,date),public.forklift_certification_status(bytea,uuid[]),public.forklift_certification_write(bytea,text,uuid,jsonb) FROM PUBLIC;
COMMIT;
