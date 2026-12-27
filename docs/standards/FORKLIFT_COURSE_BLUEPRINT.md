# Forklift OSHA 29 CFR Course — Final Production Blueprint

Source of truth for completing the forklift course for real users. Instructional content is complete and should not be rebuilt. This blueprint covers the six production phases required to finish the course.

## Certification document distinction

Two separate documents are required:

| Document | Issued by | Online instruction | Knowledge assessment | Practical training | Workplace evaluation | Authorizes operation |
|---|---|---|---|---|---|---|
| Theory completion certificate | Hazmat Courses | Required | Required by course | Not required | Not required | No |
| Operator certification record | Employer | Required or otherwise satisfied | Recorded when applicable | Required (subject to prior-training provisions) | Required | Subject to employer authorization |

## Phase 1 — Instructional photography

Status: In progress

- Audit all image placeholders (verified count: 125 unique assignments).
- Replace placeholders with relevant, real photographs.
- Consolidate redundant image requirements where appropriate.
- Verify technical accuracy and commercial usage rights.
- Store images locally and optimize file sizes.
- Add alternative text and licensing records.

## Phase 2 — Assessment infrastructure

Status: Incomplete

- Preserve the existing 40-question final assessment.
- Move authoritative scoring to the server.
- Preserve the 80% passing requirement and mandatory safety-critical answers.
- Prevent client-side score manipulation.
- Record attempts, scores, answers, timestamps and assessment versions.
- Implement retakes and appropriate feedback.
- Integrate results into student and employer dashboards.

## Phase 3 — Durable completion records

Status: Incomplete

- Persist lesson progress and course completion.
- Restore progress across browsers and devices.
- Issue downloadable, verifiable theory completion documents.
- Assign unique completion record identifiers.
- Maintain historical training records.
- Clearly distinguish theory completion from employer operator certification.

## Phase 4 — Employer evaluation and certification

Status: Incomplete

- Convert draft toolkit worksheets into functional digital forms.
- Record practical training and workplace performance evaluations.
- Record trainer and evaluator identities.
- Track equipment types and workplace-specific restrictions.
- Record deficiencies and corrective actions.
- Implement employer-controlled authorization and certification records.
- Track three-year evaluation deadlines.
- Implement refresher training triggers.
- Support certification suspension and withdrawal.
- Provide downloadable compliance records.

## Phase 5 — Regulatory accuracy verification

Status: Incomplete

- Review every lesson against the applicable provisions of 29 CFR 1910.178.
- Verify regulatory citations and terminology.
- Create a regulation-to-lesson traceability matrix.
- Verify assessment questions and answer explanations.
- Identify equipment-specific and workplace-specific training requirements.
- Verify instructional photographs for safe and accurate representations.
- Distinguish OSHA requirements from recommended practices and manufacturer-specific instructions.
- Document findings and corrections.

## Phase 6 — Production integration

Status: Incomplete

- Integrate the forklift course into purchasing and enrollment.
- Enable student and employer course assignments.
- Integrate course progress into existing dashboards.
- Enable completion documents and employer certification records.
- Update catalog descriptions and course information.
- Remove preview-only messaging once functionality is operational.
- Verify database persistence, authorization and account isolation.
- Complete final end-to-end production verification.

## Definition of done

The course is not finished until:

- All instructional image requirements are resolved.
- Assessment scores are calculated server-side and permanently recorded.
- Students can obtain verifiable theory completion documents.
- Employers can document practical training and workplace evaluations.
- Employers can issue and manage operator certification records.
- Evaluation deadlines and refresher training requirements are tracked.
- Regulatory accuracy is reviewed and documented.
- Purchasing, enrollment, dashboards and reporting are fully operational.
- Production functionality is verified.

## Scope control

Reuse existing authentication, database, assessment, enrollment and dashboard infrastructure wherever possible. Do not build separate systems unnecessarily.

Existing assets to reuse:
- Migration 016: forklift_training_scopes and forklift_training_events
- Migration 017: course completion certificates
- Client-side assessment pattern in src/components/assessment.js
- Employer dashboard and training records infrastructure
