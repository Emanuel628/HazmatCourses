# Warehouse hazmat training

The free 49 CFR preview follows [the course manifest](courses/ground/curriculum.json). The course detail page lists every available lesson and module assessment. Air and sea courses are planned. See the [internal quality registers](docs/quality/README.md) for verification status.

## Development

**My learning** opens without sign-in. Continue learning returns to the last loaded page and scroll position. Preview progress counts required instructional screens and recaps from all available curriculum lessons. Each module has its own practice record. Use Next on instructional pages and visit the recap after reading them. Optional checks and module assessments do not change the reading percentage.

**Employer** opens **My employer** by default. Assign any catalog course to fictional students under Assign Training. Use Employees to open student views and print practice records. Planned courses stay listed until release. Search Certificates by student name to see awards across courses. The overview includes the default browser student. The local roster updates across tabs. Everyone using this browser can view and change the data. Nothing syncs between devices. Clearing site data removes all records.

Select **Sample company demo** to explore simulated purchases, endorsements, renewals and sample certificates. Those examples stay separate from local assignments and never issue credentials.

Reading every required screen in a module and passing its practice assessment unlocks a printable practice record. Resetting or editing the assessment withdraws only that module’s current record and preserves past submissions. No official certificates are issued. The sample certificate remains a design preview.

Run `npm run build:offline` and `python tests/offline.py` to verify embedded images and independent assessment scoring. Run `python tests/workspace.py` alongside the browser checks to test assignments, progress, records and resume behavior.

Use Node.js 24. Run `npm ci`, `npm run build`, then `npm start` and visit http://localhost:3000. Run `npm test` for build and HTTP regression checks. For browser regression, install Python Playwright and Chromium, start the server, and run `python tests/browser.py`. GitHub Actions runs both suites.

Railway builds with `npm run build`, starts with `npm start` and checks `/health`. Before releasing database-dependent code, run `npm run migrate` in the controlled migration environment described in [database deployment](docs/standards/database-deployment.md); never place administrator credentials in the public application service. Generated Course.html and generated/pages/ are build outputs; edit source files instead. Use `npm run build:offline` for the self-contained preview.

## Source organization

- `courses/ground/curriculum.json`: stable route and heading metadata.
- `courses/ground/module-NN/` contains the approved HTML for each listed module.
- `ground/`: ground-specific presentation and interactions.
- `src/core/`: routing, storage and bookmarks.
- `src/components/`: shared assessment behavior.
- `shared/`: reading controls, site styles and shared assets.
- `media/`: separately served images.
- `tests/`: HTTP and browser regression tests.

See [architecture](docs/architecture.md), [author outline](LESSON_PLAN.md) and AGENTS.md before changing course content.

## Illustration credits

Color illustrations come from [U.S. DOT Chart 17](https://www.oregon.gov/odot/MCT/Roadside_Inspector_Documents/DOT-Hazmat-Chart17.pdf). The photos [Ferric chloride Tanker](https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker.jpg) and [Ferric chloride Tanker 2](https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker_2.jpg) by Epolk are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The New Jersey illustration uses [state outlines](https://github.com/PublicaMundi/MappingAPI/blob/master/data/geojson/us-states.json) and [OpenStreetMap](https://www.openstreetmap.org/copyright) route data via OSRM for illustration only. Other illustrations include AI-generated images.

## Assignment invitations

Save test contacts in Employees. Name suggestions and contact addresses stay in this browser. The employer profile is a local display profile with no login or account password. Do not use shared devices for personal information.

Hosted assignments provide an email draft by default. The employer sends it through their mail app. To enable automatic delivery, configure Railway service variables `RESEND_API_KEY`, `INVITE_FROM` (a verified Resend sender), `PUBLIC_ORIGIN` (the exact HTTPS site origin without a trailing slash), and `INVITE_CODE` (a private random value of at least 32 characters). Keep these values out of Git. Authorized testers enter only the invitation code under Assign Training. The server limits requests to 20 messages per minute per instance and accepts only catalog destinations. Provider acceptance does not guarantee delivery. The code controls sending only and does not protect local accounts.

Public links open available content or planned course details. They never include student data or synchronize progress across devices. Offline builds cannot send invitations.

Set Railway `CONTACT_EMAIL` to the actual public business contact address before advertising contact availability. Do not commit secrets or invent an address.

### Transactional email (Nine Diamonds)

Student and employer verification and password recovery, paid training invitations and opted-in renewal reminders use branded HTML and plain-text messages. Existing token lifetimes, account routes, queue encryption, idempotency keys and authorization gates are unchanged. The live workers use `ACCOUNT_EMAIL_FROM`; the legacy preview invitation and internal question-report handler use `INVITE_FROM`. Both must be authorized Resend senders. `CONTACT_EMAIL` is also the reply-to address for outward-facing training and account emails; use a real monitored inbox. `REPORT_TO` is the fixed destination for CDL question reports. No new environment variables are required for the templates. Keep the existing API and encryption keys; never commit or disclose their values.

Production mailbox test (after deployment):
1. Confirm `PUBLIC_ORIGIN=https://ninediamondstraining.com` and `CONTACT_EMAIL=support@ninediamondstraining.com`. Set `REPORT_TO` to the monitored inbox if question reporting is desired.
2. In Resend, ensure the sending domain is verified and turn off link/open tracking for transactional mail, particularly verification and recovery links. Do not use a tracking redirect on token-bearing links.
3. Using separate test student and employer accounts, confirm verification and password recovery arrive, display the expected account type, open the correct HTTPS account page, and reject expired/used links. Reply to a received message and confirm it arrives in the support inbox.
4. When the corresponding paid feature is enabled, verify a test training invitation and an explicitly authorized renewal reminder; a provider acceptance is not proof of delivery. Review Resend delivery status without exposing email bodies or secrets.

Deploy during a quiet email period if possible: a previously attempted queued message may keep its original provider idempotency key while the email body changes with this release. If a provider rejects a changed retry, retain the existing retry/stop protection and use the normal fresh account action or authorized invitation recovery flow; do not force duplicate sends.

For public website and policy release decisions, see [commercial readiness](docs/standards/commercial-readiness.md). The internal legal-policy drafts are intentionally not published. Set the existing `PUBLIC_ORIGIN` to the verified site origin for canonical metadata and sitemap generation.

## Renewal notices
Keep `RENEWAL_NOTICES_ENABLED` unset or false until the employer release gates are satisfied. Apply all numbered migrations (including 011–013 for renewal notices and 014 for reviewed contact imports) and reconcile runtime grants before deploying. Delivery requires the employer backend, mandatory email verification, `ACCOUNT_EMAIL_KEY`, `RESEND_API_KEY` and `ACCOUNT_EMAIL_FROM`. A deployment flag only makes delivery available: each verified employer must separately enable renewal emails under Renewal emails, and separately opt into planning dates already passed before enabling. Temporary verification-bypass accounts cannot authorize delivery. Only matching current contacts with dated evidence are eligible; opted-out, withdrawn, revoked or changed records do not start new sends. A stopped notice is not automatically replayed. Acceptance by the provider does not prove delivery.


## Employee import persistence
Before deploying the reviewed import workflow, apply numbered migration 014 with the controlled migration runner and reconcile `db/runtime-grants.sql` as the migration administrator. The runtime role must not run migrations. The new table stores only tenant/actor-scoped review IDs, salted digests, counts, approval flags and expiry/receipt metadata; spreadsheet contents and unrelated columns are never persisted. Reviews are usable for 15 minutes; a committed batch returns the same receipt for 24 hours without writing contacts again. Expired metadata is purged on subsequent eligible directory checks; active review metadata is bounded per tenant. Emergency employee deletion invalidates unused proposals, but preserves short-lived committed receipts to prevent a retry from restoring deleted contacts. Normal production release gates and backup/retention requirements remain in effect.

## Employer training evidence verification
Before deploying Phase 6C, apply numbered migration 015 using the controlled migration runner as the migration administrator, then reconcile `db/runtime-grants.sql`. The runtime role may only read/insert employer reviews and make the one-way withdrawal correction; it cannot edit or delete original review statements or create trusted platform evidence. Employer review statements and historical correction snapshots are independent of reusable contacts. They are not course certificates or independent regulatory compliance findings. Keep source documents in employer records; all existing production release gates remain in effect.
