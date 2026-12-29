# PostgreSQL deployment — Phase 7H
Production operator reported verified TLS 1.3 and four applied migrations on December 24, 2026. Backend activation remains gated.

## Railway setup
Provision PostgreSQL in the existing project after reviewing cost and backup settings. Use private networking and a supported PostgreSQL version. Keep credentials in Railway variables, never source control. Require encrypted transport appropriate to the deployment, verify certificate trust, and confirm encryption at rest and backup/restore policy with provider.

Use separate migration and runtime roles. Runtime must not own tables, be superuser, inherit privileged roles, have BYPASSRLS, or have schema creation rights. Do not use the default privileged Railway database credential as the application credential. Grant only required table operations; audit events are append-only for runtime. No runtime DDL. Verify role permissions before connecting the application.

## Migration process
Run `node db/migrate.mjs` with `MIGRATION_DATABASE_URL`, `DB_CA_CERT` and `CONFIRM_DATABASE_MIGRATION=yes` in a controlled administrator session. The runner checks migration history and checksums and serializes changes. Never edit applied migrations or automatically migrate on web server startup. Verify backups and restore on a disposable database.

## Production upgrade and grant reconciliation

For an existing initialized database with a provisioned restricted runtime role, use `npm run migrate` from the exact revision being deployed. This invokes the existing runner with `--with-grants`. It validates the ordered ledger, applies only outstanding numbered migrations, and reconciles `db/runtime-grants.sql` and, if the payment role exists, `db/payment-grants.sql` under the same advisory lock and transaction. A missing runtime role, invalid ledger, unsafe grant role or SQL error aborts the transaction and returns a nonzero exit code. Re-running after success applies zero migrations but reconciles the grants again. Do not edit ledger checksums, run individual missing SQL files manually, or reset the database.

The current production report records 001–004; the repository has 031 numbered migrations. Those four reported checksums match the repository at the time of this change. Expect 27 new migrations if the ledger has not changed. Migration 020 intentionally clears legacy employer verification timestamps, revokes applicable sessions and consumes outstanding account actions; existing employers must verify again via the configured email flow. Migration 026 refuses ambiguous shared portal identities instead of silently moving data. Existing durable account IDs, password hashes, employer records and training/payment evidence are not reset.

### Railway execution

1. Confirm that the migration administrator and restricted runtime URLs target the same intended database, take an approved backup, verify the restore procedure, and pause incompatible application instances/workers during the maintenance window. Keep commercial/payment features disabled unless their separate release requirements have been met.
2. Build the exact release revision and install dependencies with `npm ci`. Use a controlled, private-network administrator session or a dedicated, non-public Railway migration job/service, not the public web server process. Provide these secrets/configuration only to that controlled execution:
   - `MIGRATION_DATABASE_URL`: the database owner/authorized migration administrator (not `hazmat_runtime` or `hazmat_payments`); PostgreSQL URL without query parameters.
   - `CONFIRM_DATABASE_MIGRATION=yes`: explicit authorization.
   - `DB_CA_CERT`: trusted CA PEM if needed, matching the verified private hostname. TLS certificate verification is mandatory.
   - `MIGRATION_REQUIRE_PAYMENT_ROLE=yes` if payments are configured or required. The runner also requires the payment role when `STRIPE_PAYMENTS_ENABLED=true` or `COMMERCIAL_RELEASE_ENABLED=true` is present. For an account-only deployment, a missing payment role is permitted; an existing payment role is always reconciled. Provision missing roles separately; this command never creates roles or rotates credentials.
3. Run `npm run migrate`. A successful run prints the number applied and grant reconciliation confirmation. On failure, keep deployment paused and inspect configuration, database logs and ledger securely; do not bypass TLS or manually modify checksums.
4. Verify the ledger and restricted role access, then deploy the application and test student/employer registration, verification, login and the email queue with fictional accounts. Keep restricted `EMPLOYER_DATABASE_URL` and, where applicable, `PAYMENTS_DATABASE_URL` on the application service. Do not put the administrator URL there.

Railway pre-deploy commands share the selected service's environment variables and run before its new deployment starts; they do not stop the previous live application. Do not add a permanent administrator credential or an unconditional pre-deploy hook to the public web service. For an isolated migration service, `npm run migrate` can be used as the pre-deploy command, with the above credentials and explicit release sequencing (the application deployment must wait for migration success). Configure a timeout appropriate to the maintenance window. Until such a separate release gate is configured, run the controlled migration first and only then deploy the web service. The existing `railway.json` build/start/health settings remain unchanged. Remove temporary administrator credentials after use. See [Railway pre-deploy documentation](https://docs.railway.com/deployments/pre-deploy-command).

## Tenant boundary
Resolve employer ID from authenticated account membership server-side. Every tenant operation must run inside a transaction using parameterized SELECT set_config('app.employer_id', $1, true). Never accept tenant authority from request data. Use explicit employer predicates as well as RLS. Roll back and release the connection on error. Missing scope denies tenant rows. RLS is defense in depth, not protection against arbitrary SQL execution under the runtime role.

## Release gates
No real employee data, account registration or payment enabled by this migration. Add verified email ownership, password hashing, session rotation and revocation, idle and absolute expiry, CSRF, rate limiting, recovery, transactional contact APIs, training evidence schema, privacy and retention policy before production. Enrollment table is a placeholder foundation, not a complete evidence or entitlement model. Student account relationships remain to be designed. No secrets or personal data in logs.

Test actual PostgreSQL with distinct migration/runtime roles: cross-tenant read/write denial, missing scope, transaction scope reset, duplicate contacts, stale edits, atomic deletion, independent enrollment retention and backup restoration. Do not infer security from static SQL inspection.

## Runtime provisioning and activation
Use the private hostname matching the certificate SAN and the public root CA PEM in DB_CA_CERT. Never disable certificate verification. Generate a random 32-byte hex password securely; supply HAZMAT_RUNTIME_PASSWORD, MIGRATION_DATABASE_URL and CONFIRM_RUNTIME_PROVISIONING=yes to node db/provision-runtime.mjs in a controlled session. The script refuses an existing role and sends a SCRAM verifier rather than plaintext in SQL; protect statement logs as the verifier is sensitive. Remove temporary administrator credentials from the application service after provisioning. Store the restricted connection URL as EMPLOYER_DATABASE_URL. Keep EMPLOYER_BACKEND_ENABLED=false until restricted login, service integration, TLS, recovery and UI integration are verified. Set PUBLIC_ORIGIN to the canonical HTTPS origin before activation.

Contact operations lock the session row only; runtime cannot update identity or ownership tables. Administrative ownership or verification changes must revoke affected sessions in the same transaction, before changing identity records, to serialize with in-flight contact operations. Test these administrative workflows before exposing them.
