import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialReleaseGate,requiredEvidence} from '../src/security/release-gate.mjs';
const revision='1234567890abcdef',commit='a'.repeat(40),now=Date.parse('2026-12-28T12:00:00Z');
const evidence={schema:1,commit,curriculumRevision:revision,approvedAt:'2026-12-28T11:00:00Z',approvedBy:'Authorized reviewer',evidence:Object.fromEntries(requiredEvidence.map(k=>[k,'Record reference '+k]))};
const env={COMMERCIAL_RELEASE_ENABLED:'true',EMPLOYER_BACKEND_ENABLED:'true',STUDENT_BACKEND_ENABLED:'true',PUBLIC_ORIGIN:'https://example.invalid',ACCOUNT_EMAIL_KEY:'a'.repeat(64),AUTH_RATE_LIMIT_KEY:'b'.repeat(64),INVITATION_ENCRYPTION_KEY:'c'.repeat(64),RESEND_API_KEY:'test',ACCOUNT_EMAIL_FROM:'team@example.invalid',EMPLOYER_TRUSTED_PROXY_IPS:'10.0.0.1',RAILWAY_GIT_COMMIT_SHA:commit,COMMERCIAL_RELEASE_EVIDENCE_JSON:JSON.stringify(evidence)};
test('live checkout cannot activate without explicit release gate; test mode stays opt-in',()=>{
 assert.equal(commercialReleaseGate({},revision,null),false);
 assert.equal(commercialReleaseGate({},revision,{live:false}),false);
 assert.throws(()=>commercialReleaseGate({},revision,{live:true}),/approval/);
 assert.throws(()=>commercialReleaseGate(env,revision,{live:false},now),/configuration/);
 assert.equal(commercialReleaseGate(env,revision,{live:true},now),true);
});
test('reject missing, stale, placeholder, mismatched, or future evidence and unsafe config',()=>{
 for(const override of [{RAILWAY_GIT_COMMIT_SHA:'b'.repeat(40)},{COMMERCIAL_RELEASE_EVIDENCE_JSON:'{}'},{COMMERCIAL_RELEASE_EVIDENCE_JSON:JSON.stringify({...evidence,approvedAt:'2026-12-29T00:00:00Z'})},{COMMERCIAL_RELEASE_EVIDENCE_JSON:JSON.stringify({...evidence,evidence:{...evidence.evidence,privacyAndRetention:'pending approval'}})},{EMPLOYER_TRUSTED_PROXY_IPS:''},{AUTH_RATE_LIMIT_KEY:env.ACCOUNT_EMAIL_KEY},{PUBLIC_ORIGIN:'http://example.invalid'},{STUDENT_BACKEND_ENABLED:'false'}])assert.throws(()=>commercialReleaseGate({...env,...override},revision,{live:true},now));
 assert.throws(()=>commercialReleaseGate(env,'abcdef1234567890',{live:true},now),/stale/);
});

test('runtime pool requires the actual restricted login, not a privileged connection with SET ROLE',async()=>{
 const {createRuntimePool}=await import('../db/runtime-pool.mjs');
 const role={name:'hazmat_runtime',login_name:'hazmat_runtime',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,inherited:false,owns_relations:false,schema_create:false};
 const env={DATABASE_URL:'postgresql://hazmat_runtime:fixture@example.invalid/db'};
 let actual=role,closed=0,opened=0;
 class FixturePool {
  constructor(options){opened++;assert.equal(options.ssl.rejectUnauthorized,true);}
  on(){}
  async query(sql){assert.match(sql,/session_user AS login_name/);return {rows:[actual]};}
  async end(){closed++;}
 }
 await createRuntimePool(FixturePool,env);
 assert.equal(opened,1);
 await assert.rejects(createRuntimePool(FixturePool,{DATABASE_URL:'postgresql://postgres:fixture@example.invalid/db?options=-c%20role%3Dhazmat_runtime'}),/Restricted database login/);
 assert.equal(opened,1);
 for(const patch of [{login_name:'postgres'},{rolcanlogin:false},{rolbypassrls:true},{inherited:true},{schema_create:true},{owns_relations:true}]){
  actual={...role,...patch};
  await assert.rejects(createRuntimePool(FixturePool,env),/Unsafe database runtime role/);
 }
 assert.equal(closed,6);
});

test('commercial approval requires canonical HTTPS origin and a real UTC calendar timestamp',()=>{
 for(const PUBLIC_ORIGIN of ['https://user@example.invalid','https://example.invalid?x=1','https://example.invalid#fragment','https://example.invalid:443','https://EXAMPLE.invalid','https://example.invalid/']){
  assert.throws(()=>commercialReleaseGate({...env,PUBLIC_ORIGIN},revision,{live:true},now),/configuration/);
 }
 for(const approvedAt of ['2026-02-30T12:00:00Z','2026-12-27T24:00:00Z','2026-12-28T11:00:00+00:00']){
  assert.throws(()=>commercialReleaseGate({...env,COMMERCIAL_RELEASE_EVIDENCE_JSON:JSON.stringify({...evidence,approvedAt})},revision,{live:true},now),/evidence/);
 }
});
