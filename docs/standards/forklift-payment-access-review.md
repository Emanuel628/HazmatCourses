# Task 2 — Forklift payment and course access integration
Existing employer-paid checkout now accepts individual and bulk forklift theory enrollment, lists only configured and approved offers, uses the course-specific server amount and revision, creates the correct Stripe product, and verifies the same course/revision during payment fulfillment and invitation delivery. Existing refund and dispute processing remains shared. Learners claim the existing single-use invitation, sign in with their separate verified student account, and access their owned entitlement only when the verified payment matches an approved delivered forklift revision. History is preserved after revocation. No real Stripe transactions were made.

## Railway configuration
Existing Stripe, payment database, student/employer backend, email and commercial-release variables remain required. Leave these optional new variables at the safe values until all release gates are satisfied:
- FORKLIFT_CHECKOUT_ENABLED=false
- FORKLIFT_PAID_ACCESS_ENABLED=false
- STRIPE_FORKLIFT_PRICE_MINOR=2900 (USD $29.00, matches existing catalog)

For commercial release set both switches true only after the approved 40-question bank, OSHA review, practical evaluation/certification workflows, photographs, regression and actual release approval. The paid access switch can remain true while checkout is disabled, to keep purchased content protected without accepting new purchases. Before release the existing public theory preview remains available; preview scores do not become evidence. Once paid access is enabled, only the course contents and first lesson page remain public. All assignment links require a valid verified session, the exact claimed entitlement, confirmed non-revoked payment and approved current revision.

Migration 028 originally required 200 questions; migration 029 changes the release requirement to 40. no approval is seeded. The revision is derived from ordered forklift lesson HTML and root JSON sources. Task 3 binds the bank to this revision and validates the exact bank, objectives and approval metadata. Do not create a synthetic approval or enable checkout simply because this integration exists. Apply migrations 027 then 028 and reapply runtime grants using authorized administrative procedure before deployment.

This work covers the existing employer-paid Stripe checkout and student invitation flow. Independent direct-to-student payment checkout is not implemented by this repository's existing commercial architecture. Student course access and online theory results are not employer forklift certification. No photograph changes, exam-bank creation or production deployment.
