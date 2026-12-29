const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const fail=code=>Object.assign(Error(code),{code});
export function forkliftTrainingRecordService(scoped){
 async function forkliftScopes(token,limit=25,offset=0){
  if(!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  return scoped(token,async(c,e)=>{
   const r=await c.query(`SELECT s.id,s.operator_name AS "operatorName",s.equipment_scope AS "equipmentScope",s.workplace_scope AS "workplaceScope",s.theory_attempt_id IS NOT NULL AS "workflowAvailable",
   (SELECT jsonb_build_object('id',e.id,'date',e.occurred_on,'outcome',e.evidence->>'outcome','nextEvaluationOn',e.evidence->>'nextEvaluationOn') FROM forklift_training_events e WHERE e.employer_id=s.employer_id AND e.scope_id=s.id AND e.kind='practical_completed' AND e.id=(SELECT x.id FROM forklift_training_events x WHERE x.employer_id=s.employer_id AND x.scope_id=s.id AND x.kind='practical_completed' ORDER BY x.recorded_at DESC,x.id DESC LIMIT 1) AND NOT EXISTS(SELECT 1 FROM forklift_training_events w WHERE w.employer_id=e.employer_id AND w.scope_id=e.scope_id AND w.related_event_id=e.id AND w.kind='evidence_withdrawn') ORDER BY e.recorded_at DESC,e.id DESC LIMIT 1) AS practical,
   (SELECT jsonb_build_object('id',e.id,'date',e.occurred_on,'outcome',e.evidence->>'outcome','nextEvaluationOn',e.evidence->>'nextEvaluationOn','practicalId',e.related_event_id) FROM forklift_training_events e WHERE e.employer_id=s.employer_id AND e.scope_id=s.id AND e.kind='evaluation_recorded' AND e.id=(SELECT x.id FROM forklift_training_events x WHERE x.employer_id=s.employer_id AND x.scope_id=s.id AND x.kind='evaluation_recorded' ORDER BY x.recorded_at DESC,x.id DESC LIMIT 1) AND NOT EXISTS(SELECT 1 FROM forklift_training_events w WHERE w.employer_id=e.employer_id AND w.scope_id=e.scope_id AND w.related_event_id=e.id AND w.kind='evidence_withdrawn') ORDER BY e.recorded_at DESC,e.id DESC LIMIT 1) AS evaluation
   FROM forklift_training_scopes s WHERE s.employer_id=$1 ORDER BY s.operator_name,s.id LIMIT $2 OFFSET $3`,[e,limit+1,offset]);
   return {records:r.rows.slice(0,limit),hasMore:r.rows.length>limit};
  },false);
 }
 async function forkliftHistory(token,id,limit=25,offset=0){
  if(!uuid(id)||!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  return scoped(token,async(c,e)=>{
   const scope=await c.query('SELECT id FROM forklift_training_scopes WHERE employer_id=$1 AND id=$2',[e,id]);
   if(scope.rowCount!==1)throw fail('FORKLIFT_SCOPE_NOT_FOUND');
   const r=await c.query('SELECT id,kind,occurred_on::text AS "occurredOn",recorded_at AS "recordedAt",related_event_id AS "relatedEventId",EXISTS(SELECT 1 FROM forklift_training_events w WHERE w.employer_id=e.employer_id AND w.scope_id=e.scope_id AND w.kind=\'evidence_withdrawn\' AND w.related_event_id=e.id) AS withdrawn,CASE WHEN kind IN (\'practical_completed\',\'evaluation_recorded\',\'certification_recorded\',\'authorization_granted\',\'authorization_suspended\',\'refresher_opened\',\'refresher_resolved\',\'evidence_withdrawn\') AND evidence ? \'input\' THEN evidence ELSE NULL END AS evidence FROM forklift_training_events e WHERE employer_id=$1 AND scope_id=$2 ORDER BY recorded_at DESC,id LIMIT $3 OFFSET $4',[e,id,limit+1,offset]);
   return {records:r.rows.slice(0,limit),hasMore:r.rows.length>limit};
  },false);
 }
 return {forkliftScopes,forkliftHistory};
}
