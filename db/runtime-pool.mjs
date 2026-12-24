// Accept a PostgreSQL Pool constructor from the application composition root.
export async function createRuntimePool(Pool, env = process.env) {
  const connectionString = env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Invalid database protocol');
  const max = Number(env.DB_POOL_MAX ?? 10);
  if (!Number.isInteger(max) || max < 1 || max > 100) throw new Error('Invalid DB_POOL_MAX');
  const pool = new Pool({ connectionString, max, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000 });
  pool.on('error', () => console.error('Unexpected idle database connection failure'));
  try {
    const { rows: [role] } = await pool.query(`SELECT current_user AS name, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication,
      EXISTS (SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid) AS inherited,
      EXISTS (SELECT 1 FROM pg_class WHERE relowner = pg_roles.oid) AS owns_relations
      FROM pg_roles WHERE rolname = current_user`);
    if (!role || role.name !== 'hazmat_runtime' || role.rolsuper || role.rolbypassrls || role.rolcreaterole || role.rolcreatedb || role.rolreplication || role.inherited || role.owns_relations) {
      throw new Error('Unsafe database runtime role');
    }
    return pool;
  } catch (error) {
    await pool.end();
    throw error;
  }
}
