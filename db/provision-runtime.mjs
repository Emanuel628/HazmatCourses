import {Client} from 'pg';
import {readFile} from 'node:fs/promises';
const connectionString=process.env.MIGRATION_DATABASE_URL;
if(!connectionString||process.env.CONFIRM_RUNTIME_PROVISIONING!=='yes')throw Error('Explicit provisioning confirmation required');
const url=new URL(connectionString);
if(!['postgres:','postgresql:'].includes(url.protocol)||url.search||decodeURIComponent(url.username)==='hazmat_runtime')throw Error('Invalid migration credential');
const password=process.env.HAZMAT_RUNTIME_PASSWORD;
if(!password||!/^[a-f0-9]{64}$/.test(password))throw Error('Supply a securely generated 32-byte hex runtime password');
const client=new Client({connectionString,ssl:{rejectUnauthorized:true,...(process.env.DB_CA_CERT?{ca:process.env.DB_CA_CERT}:{})},connectionTimeoutMillis:5000});
try{
 await client.connect();
 await client.query('BEGIN');
 await client.query("SET LOCAL lock_timeout='10s'");
 await client.query('SELECT pg_advisory_xact_lock(728491,1)');
 const {rows}=await client.query("SELECT rolname FROM pg_roles WHERE rolname='hazmat_runtime'");
 if(rows.length)throw Error('Runtime role already exists; review manually rather than rotate implicitly');
 await client.query('CREATE ROLE hazmat_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION');
 const grants=await readFile(new URL('./runtime-grants.sql',import.meta.url),'utf8');
 const match=grants.match(/^(?:--[^\n]*\n|\s)*BEGIN;\s*([\s\S]*?)\s*COMMIT;\s*$/);
 if(!match)throw Error('Invalid grants envelope');
 await client.query(match[1]);
 await client.query("ALTER ROLE hazmat_runtime LOGIN PASSWORD '"+password+"'");
 await client.query('COMMIT');
 console.log('Restricted runtime role provisioned');
}catch{await client.query('ROLLBACK').catch(()=>{});console.error('Runtime provisioning failed; inspect configuration securely');process.exitCode=1;}
finally{await client.end();}
