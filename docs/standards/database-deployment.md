# PostgreSQL deployment — Phase 7H
Production operator reported verified TLS 1.3 and four applied migrations on December 24, 2026. Backend activation remains gated.

## Railway setup
Provision PostgreSQL in the existing project after reviewing cost and backup settings. Use private networking and a supported PostgreSQL version. Keep credentials in Railway variables, never source control. Require encrypted transport appropriate to the deployment, verify certificate trust, and confirm encryption at rest and backup/restore policy with provider.

Use separate migration and runtime roles. Runtime must not own tables, be superuser, inherit privileged roles, have BYPASSRLS, or have schema creation rights. Do not use the default privileged Railway database credential as the application credential. Grant only required table operations; audit events are append-only for runtime. No runtime DDL. Verify role permissions before connecting the application.

## Migration process
Run `node db/migrate.mjs` with `MIGRATION_DATABASE_URL`, `DB_CA_CERT` and `CONFIRM_DATABASE_MIGRATION=yes` in a controlled administrator session. The runner checks migration history and checksums and serializes changes. Never edit applied migrations or automatically migrate on web server startup. Verify backups and restore on a disposable database.

## Tenant boundary
Resolve employer ID from authenticated account membership server-side. Every tenant operation must run inside a transaction using parameterized SELECT set_config('app.employer_id', $1, true). Never accept tenant authority from request data. Use explicit employer predicates as well as RLS. Roll back and release the connection on error. Missing scope denies tenant rows. RLS is defense in depth, not protection against arbitrary SQL execution under the runtime role.

## Release gates
No real employee data, account registration or payment enabled by this migration. Add verified email ownership, password hashing, session rotation and revocation, idle and absolute expiry, CSRF, rate limiting, recovery, transactional contact APIs, training evidence schema, privacy and retention policy before production. Enrollment table is a placeholder foundation, not a complete evidence or entitlement model. Student account relationships remain to be designed. No secrets or personal data in logs.

Test actual PostgreSQL with distinct migration/runtime roles: cross-tenant read/write denial, missing scope, transaction scope reset, duplicate contacts, stale edits, atomic deletion, independent enrollment retention and backup restoration. Do not infer security from static SQL inspection.

## Runtime provisioning and activation
Use the private hostname matching the certificate SAN and the public root CA PEM in DB_CA_CERT. Never disable certificate verification. Generate a random 32-byte hex password securely; supply HAZMAT_RUNTIME_PASSWORD, MIGRATION_DATABASE_URL and CONFIRM_RUNTIME_PROVISIONING=yes to node db/provision-runtime.mjs in a controlled session. The script refuses an existing role and sends a SCRAM verifier rather than plaintext in SQL; protect statement logs as the verifier is sensitive. Remove temporary administrator credentials from the application service after provisioning. Store the restricted connection URL as EMPLOYER_DATABASE_URL. Keep EMPLOYER_BACKEND_ENABLED=false until restricted login, service integration, TLS, recovery and UI integration are verified. Set PUBLIC_ORIGIN to the canonical HTTPS origin before activation.

Contact operations lock the session row only; runtime cannot update identity or ownership tables. Administrative ownership or verification changes must revoke affected sessions in the same transaction, before changing identity records, to serialize with in-flight contact operations. Test these administrative workflows before exposing them.
