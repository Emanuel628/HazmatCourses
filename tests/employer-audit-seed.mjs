// Disposable CI-only data. Never run against an application or customer database.
import {Client} from 'pg';
import {migrate} from '../db/migrate.mjs';
import {hashPassword} from '../src/auth/passwords.mjs';
import {readFile} from 'node:fs/promises';
const db=process.env.AUDIT_DB_URL;
if(process.env.EMPLOYER_AUDIT_ONLY!=='yes'||!db)throw Error('Audit fixture opt-in required');
const url=new URL(db);
if(url.hostname!=='127.0.0.1'||url.port!=='5432'||url.pathname!=='/hazmat_employer_audit'||url.username!=='postgres')throw Error('Disposable loopback audit database required');
const client=new Client({connectionString:db,ssl:false});
await client.connect();
try{
 if((await client.query("SELECT current_database() AS name")).rows[0].name!=='hazmat_employer_audit')throw Error('Wrong database');
 await migrate(client);
 await client.query("CREATE ROLE hazmat_runtime LOGIN PASSWORD 'audit-only-runtime-2026' NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION");
 await client.query(await readFile(new URL('../db/runtime-grants.sql',import.meta.url),'utf8'));
 // Same synthetic password hash for all fictional accounts, not real credentials.
 const hash=await hashPassword('Audit-only-owner-password-2026!');
 await client.query('BEGIN');
 await client.query(`INSERT INTO employers(id,name) SELECT md5('audit-tenant:'||i)::uuid,'Audit Company '||i FROM generate_series(1,1004) g(i)`);
 await client.query(`INSERT INTO accounts(id,email,password_hash,verified_at) SELECT md5('audit-account:'||i)::uuid,'owner'||i||'@example.invalid',$1,now() FROM generate_series(1,1004) g(i)`,[hash]);
 await client.query(`INSERT INTO employer_owners(employer_id,account_id) SELECT md5('audit-tenant:'||i)::uuid,md5('audit-account:'||i)::uuid FROM generate_series(1,1004) g(i)`);
 await client.query(`INSERT INTO sessions(token_hash,account_id,expires_at)
 SELECT sha256(convert_to(encode(sha256(convert_to('audit-session:'||i,'UTF8')),'hex'),'UTF8')),md5('audit-account:'||i)::uuid,now()+interval '12 hours' FROM generate_series(1,1000) g(i)`);
 await client.query(`INSERT INTO employee_contacts(employer_id,id,first_name,last_name,email,department,location)
 SELECT md5('audit-tenant:'||i)::uuid,md5('audit-contact:'||i||':'||j)::uuid,'Worker '||j,'Tenant '||i,
 'worker'||j||'.tenant'||i||'@example.invalid', CASE WHEN j%2=0 THEN 'Safety' ELSE 'Warehouse' END,CASE WHEN j%2=0 THEN 'North' ELSE 'South' END
 FROM generate_series(1,1003) g(i) CROSS JOIN LATERAL generate_series(1,CASE WHEN i<=1000 THEN 12 ELSE 55 END) c(j)`);
 await client.query(`INSERT INTO enrollment_requests(employer_id,id,request_key,learner_first,learner_last,learner_email,course_key)
 SELECT md5('audit-tenant:'||i)::uuid,md5('audit-request:'||i||':'||j)::uuid,md5('audit-key:'||i||':'||j)::uuid,'Worker '||j,'Tenant '||i,
 'worker'||j||'.tenant'||i||'@example.invalid','ground' FROM generate_series(1,1003) g(i) CROSS JOIN generate_series(1,3) c(j)`);
 await client.query('COMMIT');
 await client.query('ANALYZE');
 console.log('Seeded 1,004 isolated fictional tenants, 1,000 pre-issued stress sessions, 12,165 contacts and 3,009 enrollment requests; 1 empty browser tenant.');
}catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{await client.end();}
