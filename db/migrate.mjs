import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Client } from 'pg';
import { pathToFileURL } from 'node:url';

export async function migrate(client, directory = new URL('./migrations/', import.meta.url)) {
  const names=(await readdir(directory)).filter(n=>n.endsWith('.sql')).sort();
  if(!names.length || names.some((n,i)=>!/^\d{3}_[a-z_]+\.sql$/.test(n)||Number(n.slice(0,3))!==i+1))throw Error('Invalid migration sequence');
  const migrations=await Promise.all(names.map(async name=>{
    const source=(await readFile(new URL(name,directory),'utf8')).replace(/\r\n/g,'\n');
    const match=source.match(/^(?:--[^\n]*\n|\s)*BEGIN;\s*([\s\S]*?)\s*COMMIT;\s*$/);
    if(!match)throw Error('Invalid migration transaction envelope: '+name);
    return {name,sql:match[1],checksum:createHash('sha256').update(source).digest('hex')};
  }));
  await client.query('SET search_path TO public');
  await client.query("SET lock_timeout = '10s'");
  await client.query("SET statement_timeout = '120s'");
  await client.query('SELECT pg_advisory_lock(728491, 1)');
  try {
    await client.query('BEGIN');
    try {
      await client.query('CREATE TABLE IF NOT EXISTS public.hazmat_schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
      await client.query('REVOKE ALL ON public.hazmat_schema_migrations FROM PUBLIC');
      const {rows}=await client.query('SELECT name,checksum FROM public.hazmat_schema_migrations ORDER BY name');
      if(rows.some((row,i)=>row.name!==migrations[i]?.name||row.checksum!==migrations[i]?.checksum))throw Error('Migration history mismatch');
      for(const m of migrations.slice(rows.length)){
        await client.query(m.sql);
        await client.query('INSERT INTO public.hazmat_schema_migrations(name,checksum) VALUES($1,$2)',[m.name,m.checksum]);
      }
      await client.query('COMMIT');
      return migrations.length-rows.length;
    } catch(error){await client.query('ROLLBACK');throw error;}
  } finally {await client.query('SELECT pg_advisory_unlock(728491, 1)');}
}

async function main(){
  const connectionString=process.env.MIGRATION_DATABASE_URL;
  if(!connectionString || process.env.CONFIRM_DATABASE_MIGRATION!=='yes')throw Error('Explicit migration credential and confirmation required');
  const url=new URL(connectionString);
  if(!['postgres:','postgresql:'].includes(url.protocol)||[...url.searchParams.keys()].length)throw Error('Invalid migration connection URL');
  if(['hazmat_runtime','hazmat_payments'].includes(decodeURIComponent(url.username)))throw Error('Runtime role cannot migrate');
  const client=new Client({connectionString,ssl:{rejectUnauthorized:true,...(process.env.DB_CA_CERT?{ca:process.env.DB_CA_CERT}:{})},connectionTimeoutMillis:5000});
  try{await client.connect();const identity=await client.query('SELECT current_user AS name');if(['hazmat_runtime','hazmat_payments'].includes(identity.rows[0].name))throw Error('Runtime cannot migrate');const count=await migrate(client);console.log('Applied migrations: '+count);}
  finally{await client.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main().catch(()=>{console.error('Migration failed; inspect database state and configuration securely.');process.exitCode=1;});
}
