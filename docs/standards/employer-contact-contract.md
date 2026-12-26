# Employer contact storage contract — Phase 2B
Status: design contract only; no production endpoint or database is enabled. Governed by employer-dashboard-blueprint.md v1.2.

## Data boundaries
Reusable contact: opaque server-generated ID, employer ID derived from authenticated session, required first/last name, optional email/department/location, version for optimistic concurrency. Location is manual only. Import allowlist excludes location and accepts only first name, last name, email, department. No raw spreadsheet storage. Normalize whitespace without changing meaningful Unicode or punctuation. Validate lengths and email server-side. Do not identify a person by name alone. Same name/different email is permitted; exact normalized name/email duplicates require explicit resolution. Empty optional values are null.

Enrollment and training evidence have independent identifiers and minimum necessary identity snapshots; no cascading foreign key from reusable contact deletion to training evidence, assessments, certification or transactions. Regulatory retention rules require separate mode-specific review. Department/location are simple tenant-scoped contact attributes, not HR entities.

## Proposed authenticated API
All routes below are proposed, not deployed. Server derives employer scope from verified session; never trusts client employer ID. Deny unauthenticated access, validate CSRF where applicable, rate-limit and use parameterized queries. Reject unknown input fields.
- GET /api/employer/contacts: bounded pagination, search, department/location filters; return only scoped contacts and counts.
- POST /api/employer/contacts: validate allowlisted fields; return created contact or explicit conflict.
- PATCH /api/employer/contacts/:id: explicit editable fields, expected version; reject stale edits and cross-tenant IDs.
- POST /api/employer/contacts/delete: explicit selected IDs and versions; validate entire set within tenant before atomic deletion. Never accept a filter as a deletion instruction.
- POST /api/employer/contacts/department: rename or remove exact department value; no merging; removal sets department null without deleting contacts.
- POST /api/employer/contacts/delete-all: future emergency action, recent reauthentication and explicit DELETE confirmation, transaction scoped to authenticated employer; return actual deleted count.
- Import and enrollment endpoints belong to later phases; no raw file upload.

## Safety and consistency
Use transactional writes and concurrency checks; serialize conflicting department operations and deletions. Reject mixed-tenant batches atomically without disclosing other tenant data. Invalidate autocomplete and caches after successful mutations; stale edits must not recreate deleted IDs. Audit actor, event, count and time, not contact contents. TLS, encryption at rest, least privilege, retention/backup controls and incident response required before real data. No production contact data in localStorage or demo. Existing fictional directory remains session-only. No production deletion claim until backend verified.

## Acceptance tests before enabling real data
Authentication and tenant isolation; malformed and unknown fields; optional fields and Unicode; duplicate handling; stale version conflicts; mixed-tenant batch rollback; department rename collision and removal; deletion preserves independent training evidence; cache invalidation; import allowlist; audit redaction; backup restore safeguards. No production release until blueprint security and regulatory gates pass.

## Phase 3B enrollment contact resolution
The Phase 3B implementation extends the authenticated employer API (the historical proposed routes above remain design background).
- POST /api/employer/contacts/enrollment-match accepts only first, last and email. It returns an exact normalized name/email match or up to 50 same-name contacts within the signed-in employer. The exact match is ordered ahead of the bounded candidate list. No client-supplied tenant.
- POST /api/employer/enrollment accepts department as optional contact metadata and requires an explicit resolution: reuse (exact contact ID and version), save (new contact), skip (continue without saving), or update (selected same-name contact ID and version). An update replaces email and department only; existing name and location are preserved. An exact match is reused without any overwrite. No new fields are added to the independent enrollment-request snapshot.
- Resolve contact changes and prepare the unpaid request within one employer-scoped transaction. Exact duplicates and stale or foreign targets fail without creating a request. Existing request-key replays return the prior request without repeating contact mutations. Contact deletion does not remove or recreate an enrollment request.
- This batch preserves the current ground-only request flow. Air/sea selection and bulk assignment are subsequent scope; no payment, course access, certificate or invitation is issued.
- Acceptance evidence: focused contact-service tests, restricted PostgreSQL integration cases and desktop/mobile browser fixture cases; full regression and visual CI must pass before merge. Production release remains separately gated.

