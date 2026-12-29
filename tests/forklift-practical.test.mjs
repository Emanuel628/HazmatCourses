import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {forkliftPracticalService} from '../src/employer/forklift-practical.mjs';

test('practical workflow uses session digest and typed database write, not browser evidence or direct table writes',async()=>{
 const token='a'.repeat(64),requestId=randomUUID(),scopeId=randomUUID(),calls=[];
 const service=forkliftPracticalService({query:async(sql,args)=>{calls.push({sql,args});return {rows:[{result:{eventId:requestId,outcome:'needs_reassessment'}}]};}});
 await assert.rejects(service.write(token,'certification',{requestId}),/INVALID_REQUEST/);
 await assert.rejects(service.write(token,'practical',{requestId:'invalid'}),/INVALID_REQUEST/);
 await assert.rejects(service.candidates('invalid'),/UNAUTHENTICATED/);
 assert.equal(calls.length,0);
 const input={requestId,scopeId,person:'Qualified fixture',date:'2026-12-29'};
 assert.deepEqual(await service.write(token,'evaluation',input),{eventId:requestId,outcome:'needs_reassessment'});
 assert.deepEqual(calls[0].args,[createHash('sha256').update(token).digest(),'evaluation',requestId,JSON.stringify({scopeId,person:'Qualified fixture',date:'2026-12-29'})]);
 assert.match(calls[0].sql,/public\.forklift_practical_write/);
 await service.candidates(token,' Student ',25);assert.deepEqual(calls[1].args,[createHash('sha256').update(token).digest(),'Student',25]);
});
test('practical workflow fails closed on tenant or validation result',async()=>{
 const service=forkliftPracticalService({query:async()=>({rows:[{result:{error:'FORKLIFT_SCOPE_NOT_FOUND'}}]})});
 await assert.rejects(service.write('b'.repeat(64),'scope',{requestId:randomUUID()}),{code:'FORKLIFT_SCOPE_NOT_FOUND'});
});
test('migration and runtime grant maintain restricted ledger access and evaluation prerequisites',()=>{
 const sql=readFileSync(new URL('../db/migrations/030_forklift_practical_workflow.sql',import.meta.url),'utf8');
 const grants=readFileSync(new URL('../db/runtime-grants.sql',import.meta.url),'utf8');
 assert.match(sql,/f\.assessment_version='forklift-final-v2'/);
 assert.match(sql,/f\.passed IS TRUE/);
 assert.match(sql,/practical\.id::text IS DISTINCT FROM p_data->>'practicalId'/);
 assert.match(sql,/needs_reassessment/);
 assert.match(sql,/on_date\+interval '3 years'/);
 assert.match(grants,/GRANT SELECT ON forklift_training_scopes,forklift_training_events TO hazmat_runtime/);
 assert.doesNotMatch(grants,/GRANT (?:INSERT|UPDATE|DELETE).*forklift_training_(?:scopes|events)/);
});

test('certification status and writes use authenticated typed database functions',async()=>{
 const token='a'.repeat(64),requestId=randomUUID(),scopeId=randomUUID(),calls=[];
 const service=forkliftPracticalService({query:async(sql,args)=>{calls.push({sql,args});return {rows:[{result:{eventId:requestId}}]};}});
 await assert.rejects(service.certificationWrite(token,'forge',{requestId}),/INVALID_REQUEST/);
 await assert.rejects(service.certificationStatus(token,Array(51).fill(scopeId)),/INVALID_REQUEST/);
 await assert.rejects(service.certificationStatus('invalid',[scopeId]),/UNAUTHENTICATED/);
 assert.equal(calls.length,0);
 await service.certificationStatus(token,[scopeId]);
 assert.match(calls[0].sql,/public\.forklift_certification_status/);
 await service.certificationWrite(token,'certify',{requestId,scopeId,attested:true});
 assert.deepEqual(calls[1].args,[createHash('sha256').update(token).digest(),'certify',requestId,JSON.stringify({scopeId,attested:true})]);
 assert.match(calls[1].sql,/public\.forklift_certification_write/);
});
