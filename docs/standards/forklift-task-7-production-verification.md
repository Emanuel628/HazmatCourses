# Task 7 — Forklift release candidate verification

## Scope

Consolidates the still-unmerged Tasks 2–6 (payment/access, 40-item final, regulatory review, practical evaluation, certification and authorization) with current main as of 2026-12-29, preserving later website and ground-course changes. Task 1 was already merged. Two integration conflicts were resolved by retaining both the employer spacing styles and forklift form styles, and retaining recognition of both final versions with main's date formatting. No new course material, photographs, live payments, real employee records or production configuration changes.

The release is **not commercially approved**. The forklift curriculum remains online theory; the employer is responsible for qualified practical training, workplace evaluation, certification and authorization. Existing photo sourcing/licensing work is intentionally deferred.

## Automated checks

- `npm test`: 117/117 passed after increasing the test harness readiness window from 5 to 30 seconds and exposing server startup errors. `npm run build:offline` succeeded.
- `node --test tests/migrations.integration.mjs`: passed on disposable PostgreSQL 17.12, migrations through 031, existing account preservation, tenant separation, durable module and final attempts, payment and refund fixtures, evidence and certification, restrictive grants, expiry and replay.
- Added `tests/forklift-http-integration.mjs` to the migration suite: real HTTP handlers using the restricted effective database role, authenticated student and employer login using the same email/password for two separate fixture accounts, cross-role rejection, certification and authorization, CSRF, tenant isolation and persisted final history. No external email or payment service calls.
- Added `tests/forklift-release-smoke.mjs`: every numbered lesson, previous/next links, active page marker, nine malformed or anonymous assignment cases, and a loopback-only load profile. The merged candidate passed 209/209 lessons and 9/9 assignment denial cases.
- Local load run (50 concurrent workers, 1,000 distinct anonymous synthetic journeys, 4 requests per journey): 1,000 completed, 4,000 HTTP requests, zero failures, 7.314 s total, median journey 334 ms, p95 609 ms, p99 645 ms. This is not a Railway capacity claim or 1,000 simultaneous authenticated sessions.

- Added `tests/forklift-release-browser.py`: passed all 209 mobile lesson pages (no horizontal overflow, missing/duplicate heading, broken installed image or script error) and 16 representative axe snapshots across mobile and desktop; zero findings. This does not certify photo licensing or comprehensive accessibility conformance.
- Playwright offline, notices, student-learning, practical evaluation, certification and workspace suites passed. Header and homepage tests initially timed out under local CPU contention and passed on separate reruns. Chromium 156.0.8078.79 and Playwright were used locally. The full site-wide browser/accessibility regression (including non-forklift curriculum) requires CI confirmation; the long site-wide axe pass was not confirmed at report time.

## Read-only Railway smoke

2026-12-29, live API hostname `hazmatcourses-production.up.railway.app`:

| Endpoint | Observed | Interpretation |
|---|---|---|
| /health | HTTP 200 | Process reachable |
| /student-account | HTTP 404 | Student portal not served |
| /api/student/learning | HTTP 503 | Student learning unavailable |

An earlier same-day smoke also observed HTTP 200 on the public forklift lessons, HTTP 401 on unauthenticated employer session and forklift scope endpoints, and HTTP 200 on a lesson URL including an anonymous synthetic assignment parameter. That deployment was not the integrated candidate; on the candidate, anonymous assignment URLs are rejected rather than treated as valid assignments. The public preview itself is intentionally accessible before release. A health response does not validate database or authentication availability. No credentials or authenticated production records were accessed. No production load test.

## Deployment acceptance (not yet met)

1. Merge the consolidated release candidate and verify the exact Railway deployment commit, not merely the public health endpoint.
2. Using the existing authorized migration administrator process, ensure numbered migrations 028–031 (and all predecessors) are applied and current runtime/payment grants installed. Preserve data and do not rerun provisioning over existing runtime accounts. Confirm restricted-role release preflight and the existing authentication limiter.
3. Verify `EMPLOYER_BACKEND_ENABLED=true` and `STUDENT_BACKEND_ENABLED=true`, existing HTTPS origin, restricted database TLS, shared authentication-rate-limit key, proxy settings and transactional email configuration. The missing student routes are consistent with the backend switch being disabled; configuration and logs must be checked rather than assumed.
4. Keep `FORKLIFT_CHECKOUT_ENABLED=false` and `FORKLIFT_PAID_ACCESS_ENABLED=false` before release. Never invent release approval metadata. Keep the employer read/practical/certification flags off until production migration and security checks pass, then enable as a group for approved test use. Prior purchases, if any, require a separate access-preservation decision; this QA did not inspect them.
5. In a disposable staging environment, verify sign-in, a test-mode paid assignment, invitation claim, persistent assessments, practical evaluation and certification, withdrawal/refresher, and refund/access revocation using synthetic accounts. Confirm actual email delivery and payment processor integration separately. Do not use real employee credentials or run synthetic traffic against production.
6. Complete the deferred image/rights review, pilot and designated release approval gates. No live paid forklift launch until explicit approval. No new Railway variable is introduced by Task 7.

See the earlier task-specific documents for application features and required flags. External prior-training recognition, bulk record export and direct-to-student checkout are not part of the initial integrated platform workflow.
