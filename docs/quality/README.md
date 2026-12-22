# Ground preview quality and release record

Reviewed 2026-12-22 · course revision 6da6bd40429c646d. **Preview only. Commercial release on hold for all five modules.** These are internal controls under the [governing blueprint](../standards/MASTER_MODULE_BLUEPRINT.md), separate from employer regulatory records.

## December 22 teaching revision

- The author requested a plain-language revision across all five existing modules. Lesson 1.1 retains its work orders and reading-only introduction. The other 24 lessons each have an ungraded case with two choices, immediate reasoning and saved responses. These exercises do not affect credit.
- All 49 instruction pages in Modules 4 and 5 have task-specific goals. Added comparison tables on ground-43-1, ground-44-3 and ground-54-3. Ground-56-2 uses fictional parts for comparison only.
- All 132 questions include an explanation. Each formal assessment in Modules 3–5 now puts three answers in each of the four positions. Verified that the correct answer text and question order stayed unchanged. The old revision’s browser data remains separate. Do not import answers by position.
- Earlier audit ratings are historical. Full item-level distractor review, independent workplace performance, reading-level validation with beginners and release checks remain open. This revision does not add a certificate or a final course exam.

## Working registers

- [Source register](sources.md) for provision IDs, US highway scope, dates, applicability and open verification.
- [Competency matrix and learning continuity map](competencies.md) for the 25 lesson objectives, prior knowledge, transfer and next steps.
- [Traceability](traceability.md) for 105 required instructional pages, 25 optional activities and 56 module assessment items. Item numbers refer to the version above.
- [Instructional asset register](assets.md) for sources, licensing, adaptations, relevance and limitations.
- [Prior lesson review and provisional ratings](modules-review.md) with [current rendered evidence](route-review.csv).

For each new or substantially revised module, update these files in the same change as the approved manuscript. Keep IDs stable, record changes to evidence, and retain history in Git. Check source currency, affected items and licenses again at release. A missing row is an open item. Keep the approved text and page authorization workflow intact.

## Implementation contract

List each module and its groups in courses/ground/curriculum.json. Use module-NN directories. Each lesson group lists ordered pages, required pages and its completion route. Append one single-page assessment group per module with no completion field. Use unique heading IDs, assessment form IDs, a knowledge-assessment form, keyed fieldsets and a knowledge-score status. Follow the existing check markup. The build discovers HTML files in listed directories, matches articles by heading, and generates the catalog and preparation index. Add descriptive topics when possible. Without topics the index names the activity and item number.

Reading earns credit on forward navigation and a recap after its prerequisites. Optional checks are ungraded practice with explanatory feedback. At least 80% on the module assessment plus that module's reading earns a local practice record. A reset or changed answer withdraws the current pass while retaining attempt history. The preview is complete after all required reading and module passes. The separate final exam policy and certificate workflow remain unchanged. No verified certification is available from this preview.

## Module review

| Module | Instruction and transfer evidence | Required follow-up before acceptance |
|---|---|---|
| 1 | ground-2 compares water and gasoline, ground-3 explores definitions, ground-4 addresses transport effects, ground-5b uses work orders. This is the benchmark for later modules. | Check whether operations staff can distinguish evidence from assumptions. Pilot the 4A/4B and 5A/5B sequence and confirm the early employer-duty item has sufficient preparation. |
| 2 | ground-21-3 connects workplace sorting to pre-transport tasks. Lesson 2.2 builds citation navigation, followed by employee scope and training decisions. | Confirm each exception and effective date. Pilot the switch from recognizing a product to finding the applicable paragraph. Verify supervision and retention reasoning independently. |
| 3 | ground-31-1 separates recognition and classification. Nine illustrations support comparison. Changed products and battery returns require escalation. | Check the evidence for each division and exception. Test independent application where a sign cannot settle classification. Confirm the visual examples cannot be mistaken for printable shipping artwork. |
| 4 | ground-41-1 links verified classification to research. ground-46-1 asks for an actual acetone row. | Check generic entries, technical-name exceptions, exact table values and special provisions. Recheck the table lookup and IB2 example with beginners. |
| 5 | Lessons progress from containment through marks and selection to closures and reuse. ground-56-2 asks whether hand tightening suffices. | The fictional D7 case teaches a mismatch. Observe an actual inspection with the correct manufacturer instructions before workplace signoff. |

## Verification and scoring

| Review pass | Evidence | Open work |
|---|---|---|
| Source accuracy | Part currency and selected section checks recorded in sources.md | Complete published CFR and effective amendment reconciliation |
| Applicability | US highway context, occupational tasks and exception prompts indexed | Resolve each claim, role, mode, cross-reference and special case |
| Instructional accuracy | Reviewed module sequences, sample pages, 17 rendered assets, classification and packaging examples | Full manuscript comparison, technical art review and comprehension pilot |
| Assessment integrity | Indexed 76 optional questions and 56 module questions. Tested both response outcomes and threshold behavior. | Independent substantive check of every key, distractor, explanation, critical competency and remediation path |

Scoring follows blueprint requirements 74–79. Accuracy 25, clarity and depth 20, application 15, progression 10, visuals 10, interaction 10, assessment 5 and accessibility 5. Score each category 0–5 and multiply the weight by rating divided by five. Require at least 90 overall, every category at least 4 and zero blockers. **Overall scores remain open** because evidence is incomplete. A missing score is neither zero nor approval.

Hosted and offline builds were exercised. The workspace test traverses all reading and recaps, per-module fail and pass, retries, reload and printable records. Browser checks cover keyboard paths, resume, optional feedback and automated accessibility at 1360, 390 and 320 CSS pixels. Validate assistive technology, representative beginners, task performance, duration and applicable approvals before release. No claim of human validation or commercial readiness. Owner publication decision pending.
