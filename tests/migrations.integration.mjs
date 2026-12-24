import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Client} from 'pg';
import {readFile} from 'node:fs/promises';
import {migrate} from '../db/migrate.mjs';
test('migration ledger, replay, and checksum drift on disposable PostgreSQL',async()=>{
 const connectionString=process.env.TEST_DATABASE_URL;
 assert.ok(connectionString);
 assert.equal(new URL(connectionString).pathname,'/hazmat_migration_test');
 const client=new Client({connectionString});
 await client.connect();
 try{
  assert.equal(await migrate(client),4);
  assert.equal(await migrate(client),0);
  const {rows}=await client.query('SELECT name,checksum FROM public.hazmat_schema_migrations ORDER BY name');
  assert.equal(rows.length,4);
  assert.ok(rows.every(r=>/^[a-f0-9]{64}$/.test(r.checksum)));
  await client.query("UPDATE public.hazmat_schema_migrations SET checksum='invalid' WHERE name=$1",[rows[0].name]);
  await assert.rejects(migrate(client),/Migration history mismatch/);
  await client.query('UPDATE public.hazmat_schema_migrations SET checksum=$1 WHERE name=$2',[rows[0].checksum,rows[0].name]);
  assert.equal(await migrate(client),0);
  await client.query('CREATE ROLE hazmat_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT');
  await client.query(await readFile(new URL('../db/runtime-grants.sql',import.meta.url),'utf8'));
  const {rows:[a,b]}=await client.query("INSERT INTO employers(name) VALUES('Tenant A'),('Tenant B') RETURNING id");
  await client.query('SET ROLE hazmat_runtime');
  try{
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[a.id]);
   await client.query("INSERT INTO employee_contacts(employer_id,first_name,last_name) VALUES($1,'Test','Learner')",[a.id]);
   assert.equal((await client.query('SELECT * FROM employee_contacts')).rowCount,1);
   await client.query('COMMIT');
   assert.equal((await client.query('SELECT * FROM employee_contacts')).rowCount,0);
   await client.query('BEGIN');
   await client.query("SELECT set_config('app.employer_id',$1,true)",[b.id]);
   assert.equal((await client.query('SELECT * FROM employee_contacts')).rowCount,0);
   assert.equal((await client.query('DELETE FROM employee_contacts WHERE employer_id=$1',[a.id])).rowCount,0);
   await assert.rejects(client.query("INSERT INTO employee_contacts(employer_id,first_name,last_name) VALUES($1,'Forbidden','Contact')",[a.id]),{code:'42501'});
   await client.query('ROLLBACK');
   await assert.rejects(client.query('CREATE TABLE public.forbidden(id int)'),{code:'42501'});
   await assert.rejects(client.query('DELETE FROM employer_audit_events'),{code:'42501'});
   await assert.rejects(client.query('SELECT * FROM hazmat_schema_migrations'),{code:'42501'});
  }finally{await client.query('ROLLBACK');await client.query('RESET ROLE');}
 }finally{await client.end();}
});
