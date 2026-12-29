# Forklift production release checklist — Phase 10A

Status: NOT APPROVED for commercial release. See [Task 7 candidate verification](forklift-task-7-production-verification.md) for current local QA and the unresolved Railway readiness gates. Catalog wording identifies theory preview; this is not an access control or payment gate.

| Gate | Required evidence | Status |
|---|---|---|
| Course content | All pages merged, independent regulatory and technical review | Open |
| Assessment | 40-item bank, verified scoring, persistence, remediation | Open |
| Images | Local approved assets, attribution and licensing register | Open |
| Accessibility | Keyboard, screen reader, contrast and responsive review | Open |
| Employer records | Trusted writes, identity, evaluation and certification controls | Open |
| Commercial access | Trusted entitlement, pricing and payment configuration | Open |
| Database | Migration ledger, runtime grants and tenant isolation verified | Open |
| Regression | Server, browser, offline and workspace checks | Open |
| Deployment | Staging smoke check and production approval | Open |

Keep FORKLIFT_EMPLOYER_READ_ENABLED disabled until migration and tenant checks pass. Do not enable writes or issue credentials without approved evidence workflows. No secrets in repository. Before deployment record exact commit, migration checksums and previous known-good deployment. Roll back application to known-good revision if startup or security checks fail; do not blindly reverse applied migrations or delete evidence. Record incident and reconcile schema compatibility. Obtain explicit release approval after all gates close. No tests run; no deployment or payment changes. Phase 10A partial.
Task 4 follow-up: see [federal regulatory review](forklift-task-4-regulatory-review.md). Prior inventory and release findings are historical; the theory content review and revised 40-question bank do not authorize commercial release or employer certification.
