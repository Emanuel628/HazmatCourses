import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Client} from 'pg';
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
 }finally{await client.end();}
});
