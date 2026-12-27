const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const fail=code=>Object.assign(Error(code),{code});
export function forkliftTrainingRecordService(scoped){
 async function forkliftScopes(token,limit=25,offset=0){
  if(!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  return scoped(token,async(c,e)=>{
   const r=await c.query('SELECT id,operator_name AS "operatorName",equipment_scope AS "equipmentScope",workplace_scope AS "workplaceScope" FROM forklift_training_scopes WHERE employer_id=$1 ORDER BY operator_name,id LIMIT $2 OFFSET $3',[e,limit+1,offset]);
   return {records:r.rows.slice(0,limit),hasMore:r.rows.length>limit};
  },false);
 }
 async function forkliftHistory(token,id,limit=25,offset=0){
  if(!uuid(id)||!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw fail('INVALID_FILTER');
  return scoped(token,async(c,e)=>{
   const scope=await c.query('SELECT id FROM forklift_training_scopes WHERE employer_id=$1 AND id=$2',[e,id]);
   if(scope.rowCount!==1)throw fail('FORKLIFT_SCOPE_NOT_FOUND');
   const r=await c.query('SELECT id,kind,occurred_on::text AS "occurredOn",recorded_at AS "recordedAt" FROM forklift_training_events WHERE employer_id=$1 AND scope_id=$2 ORDER BY recorded_at DESC,id LIMIT $3 OFFSET $4',[e,id,limit+1,offset]);
   return {records:r.rows.slice(0,limit),hasMore:r.rows.length>limit};
  },false);
 }
 return {forkliftScopes,forkliftHistory};
}
