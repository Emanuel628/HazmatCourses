// Accept a PostgreSQL Pool constructor from the application composition root.
export async function createRuntimePool(Pool, env = process.env, expectedRole='hazmat_runtime') {
  if(!['hazmat_runtime','hazmat_payments'].includes(expectedRole))throw Error('Invalid runtime role');
  const connectionString = env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Invalid database protocol');
  if (decodeURIComponent(url.username) !== expectedRole) throw new Error('Restricted database login required');
  const max = Number(env.DB_POOL_MAX ?? 10);
  if (!Number.isInteger(max) || max < 1 || max > 100) throw new Error('Invalid DB_POOL_MAX');
  if ([...url.searchParams.keys()].some(key => /^(ssl|uselibpqcompat)/i.test(key))) throw new Error('Configure TLS separately from DATABASE_URL');
  const pool = new Pool({ connectionString, max, ssl: { rejectUnauthorized: true, ...(env.DB_CA_CERT ? { ca: env.DB_CA_CERT } : {}) }, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 15000, query_timeout: 20000 });
  pool.on('error', () => console.error('Unexpected idle database connection failure'));
  try {
    const { rows: [role] } = await pool.query(`SELECT current_user AS name, session_user AS login_name, rolcanlogin, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication,
      has_schema_privilege(current_user,'public','CREATE') AS schema_create,
      EXISTS (SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid) AS inherited,
      EXISTS (SELECT 1 FROM pg_class WHERE relowner = pg_roles.oid) AS owns_relations
      FROM pg_roles WHERE rolname = current_user`);
    if (!role || role.name !== expectedRole || role.login_name !== expectedRole || role.rolcanlogin !== true ||
      ['rolsuper','rolbypassrls','rolcreaterole','rolcreatedb','rolreplication','inherited','owns_relations','schema_create'].some(key=>role[key]!==false)) {
      throw new Error('Unsafe database runtime role');
    }
    return pool;
  } catch (error) {
    await pool.end();
    throw error;
  }
}
