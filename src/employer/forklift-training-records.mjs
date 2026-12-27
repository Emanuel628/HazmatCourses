const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const fail=code=>Object.assign(Error(code),{code});
export function forkliftTrainingRecordService(scoped){
 async function listForkliftScopes(token,{limit=25,offset=0}={}){
  if(!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  return scoped(token,async(c,e)=>{
   const r=await c.query('SELECT id,operator_id AS "operatorId",operator_name AS "operatorName",equipment_scope AS "equipmentScope",workplace_scope AS "workplaceScope" FROM forklift_training_scopes WHERE employer_id=$1 ORDER BY operator_name,id LIMIT $2 OFFSET $3',[e,limit,offset]);
   return {records:r.rows};
  },false);
 }
 async function listForkliftEvidence(token,{scopeId,limit=25,offset=0}={}){
  if(!uuid(scopeId)||!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  return scoped(token,async(c,e)=>{
   const scope=await c.query('SELECT id FROM forklift_training_scopes WHERE employer_id=$1 AND id=$2',[e,scopeId]);
   if(scope.rowCount!==1)throw fail('FORKLIFT_SCOPE_NOT_FOUND');
   const r=await c.query('SELECT id,kind,occurred_on::text AS "occurredOn",evidence,related_event_id AS "relatedEventId",recorded_at AS "recordedAt" FROM forklift_training_events WHERE employer_id=$1 AND scope_id=$2 ORDER BY recorded_at DESC,id LIMIT $3 OFFSET $4',[e,scopeId,limit,offset]);
   return {scopeId,records:r.rows};
  },false);
 }
 return {listForkliftScopes,listForkliftEvidence};
}
