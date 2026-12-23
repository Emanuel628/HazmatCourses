# PostgreSQL deployment — Phase 7A
Status: schema foundation only. No database provisioned or application connection enabled.

## Railway setup
Provision PostgreSQL in the existing project after reviewing cost and backup settings. Use private networking and a supported PostgreSQL version. Keep credentials in Railway variables, never source control. Require encrypted transport appropriate to the deployment, verify certificate trust, and confirm encryption at rest and backup/restore policy with provider.

Use separate migration and runtime roles. Runtime must not own tables, be superuser, inherit privileged roles, have BYPASSRLS, or have schema creation rights. Do not use the default privileged Railway database credential as the application credential. Grant only required table operations; audit events are append-only for runtime. No runtime DDL. Verify role permissions before connecting the application.

## Migration process
Apply db/migrations/001_identity_contacts.sql once to an empty disposable database first. Use psql with ON_ERROR_STOP=1 and a dedicated migration credential. The file is transactional; do not rerun blindly. Before subsequent migrations introduce a version/checksum ledger and serialized migration runner. Test restore and migration rollback on staging. Do not automatically migrate on web server startup.

## Tenant boundary
Resolve employer ID from authenticated account membership server-side. Every tenant operation must run inside a transaction using parameterized SELECT set_config('app.employer_id', $1, true). Never accept tenant authority from request data. Use explicit employer predicates as well as RLS. Roll back and release the connection on error. Missing scope denies tenant rows. RLS is defense in depth, not protection against arbitrary SQL execution under the runtime role.

## Release gates
No real employee data, account registration or payment enabled by this migration. Add verified email ownership, password hashing, session rotation and revocation, idle and absolute expiry, CSRF, rate limiting, recovery, transactional contact APIs, training evidence schema, privacy and retention policy before production. Enrollment table is a placeholder foundation, not a complete evidence or entitlement model. Student account relationships remain to be designed. No secrets or personal data in logs.

Test actual PostgreSQL with distinct migration/runtime roles: cross-tenant read/write denial, missing scope, transaction scope reset, duplicate contacts, stale edits, atomic deletion, independent enrollment retention and backup restoration. Do not infer security from static SQL inspection.
