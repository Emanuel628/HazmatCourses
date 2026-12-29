# Task 4 — Federal forklift theory regulatory review

Review date: 2026-12-29. Scope: the seven-module U.S. general-industry theory curriculum and the revised 40-item final. This is an internal content review, not an employer certification, legal opinion, or commercial-release approval.

## Evidence and scope

The [December 27 federal content audit](forklift-osha-content-audit.md) already provides the full 40-lesson matrix, including 209 numbered pages and 313 practice or assessment items. Its lesson-level findings and recorded runtime checks are retained as historical evidence. Compared the lesson sources at baseline commit `9ed3ee2` with Task 3 head `486ee062`: no numbered lesson HTML changed; the only added curriculum source was the separate final-exam bank. Thus the existing review covers the unchanged lessons, and this pass reconciles its conclusions with current primary sources, reviews every item of the new bank and corrects the final in both practice and server forms. This is not a claim to have independently repeated the prior page-by-page browser audit.

Primary references checked:

- [1910.178, powered industrial trucks](https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.178), particularly (a)–(q); [Appendix A](https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.178AppA) and [OSHA PIT eTool](https://www.osha.gov/etools/powered-industrial-trucks/) are guidance, not additional statutory requirements.
- [1926.602(d)](https://www.osha.gov/laws-regs/regulations/standardnumber/1926/1926.602): construction operator training uses the same requirements as 1910.178(l); the remainder of this course is not a complete construction-specific compliance program.
- [570.58](https://www.ecfr.gov/current/title-29/section-570.58): federal nonagricultural youth-employment restrictions on high-lift trucks; the definition distinguishes low-lift transport-only equipment.
- [1910.26](https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.26) and [1910.176](https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.176): dockboard stability and material storage.
- [1910.1000 Table Z-1](https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.1000TABLEZ1): federal general-industry CO limit; does not establish an alarm threshold or permission to remain during suspected exposure.
- [OSHA charging-only directive](https://www.osha.gov/enforcement/directives/std-01-11-004): limited enforcement clarification for specified charging-only operations; do not generalize it to battery changing or electrolyte handling. Other related source references remain in the December 27 audit.

## Final assessment item traceability

Page IDs identify teaching sources within the corresponding module. Unless stated otherwise, provision numbers below refer to 1910.178. Guidance/application rows assess a safe decision derived from the rule and equipment/workplace instruction, not a verbatim regulatory command. All answer positions, objective IDs and scoring remain unchanged.

| Item | Teaching page(s) | Source and reviewed decision |
| --- | --- | --- |
| FK-01 | 1.2-02, 1.2-03 | (l)(1)–(2): online theory alone does not permit independent operation; qualified direct supervision and safe trainee conditions. Clarified. |
| FK-02 | 1.3-04 | (l)(4)(iii): periodic performance evaluation at least every three years, not automatic full-course renewal. |
| FK-03 | 1.3-02, 1.3-05 | (l)(4)(i), (ii)(D), (l)(5): different truck type requires relevant refresher training and effectiveness evaluation; duplicative topics can be avoided only when conditions and demonstrated competence permit. Corrected. |
| FK-04 | 1.2-03 | (l)(2)(iii): qualified trainer/evaluator. |
| FK-05 | 1.2-05 | (l)(6): four certification record elements. |
| FK-06 | 2.3-05, 2.4-03, 2.4-04 | (l)(3)(i)(H), (o)(2), Appendix A: verify actual load-center rating instead of relying on weight alone. |
| FK-07 | 2.1-01, 5.3-03 | (b)–(c), eTool: distinguish industry classes from fire-safety designations. |
| FK-08 | 2.2-02 | (l)(3)(i)(E), (n)(15), eTool: rear swing of conventional rear-steered truck. |
| FK-09 | 2.4-01, 2.4-05 | (l)(3)(i)(I), Appendix A: elevated center of gravity and instability. |
| FK-10 | 2.6-03, 2.6-04 | (a)(4)–(6), (o)(2)–(4): approved attachment and applicable markings. |
| FK-11 | 2.3-02, 2.7-05 | (l)(3)(i)(A), (C), (M): obtain instruction before operating unfamiliar controls. |
| FK-12 | 2.4-03 | Appendix A; (l)(3)(i)(H)–(I): definition and significance of load center. |
| FK-13 | 2.5-05, 5.3-03 | (b)–(c), (m)(11): electric power alone does not establish approval. |
| FK-14 | 2.6-04 | (a)(4): prior written manufacturer approval and corresponding marking changes. Clarified. |
| FK-15 | 3.3-04, 3.4-02 | (p)(1), (q)(1), (q)(7): unsafe truck removed from service. |
| FK-16 | 3.1-02 | (q)(7): each shift examination for round-the-clock operation. |
| FK-17 | 3.2-04 | (l)(3)(i)(J), (p)(1), (q)(7): avoid contact with suspected hydraulic leak and report; technical injury prevention. |
| FK-18 | 3.3-03, 3.4-02 | (p)(1), (q)(1): defective brakes must be corrected before use. |
| FK-19 | 3.4-03 | (q)(1): authorized repair personnel. |
| FK-20 | 3.1-03, 3.2-01 | (q)(7), eTool pre-operation guidance: identify visible defects before power-on functional checks. |
| FK-21 | 4.2-02 | (o)(1): stable or safely arranged loads only. |
| FK-22 | 4.3-05 | (m)(2): no person under an elevated part, loaded or unloaded. |
| FK-23 | 4.5-03, 4.5-04 | (l)(3)(i)(A), (M), (l)(4)(ii)(D), eTool: actual truck-specific emergency instruction. |
| FK-24 | 4.1-03 | (n)(4), (6): load trailing if obstructed forward view; maintain clear path visibility. |
| FK-25 | 4.4-04, 4.4-05 | (m)(5): out of view is unattended irrespective of distance. |
| FK-26 | 4.1-02, 4.1-04 | (n)(1), (8): approximately three truck lengths and safe stopping distance. |
| FK-27 | 4.1-04 | (n)(4): slow and sound horn at obstructed cross aisles. |
| FK-28 | 4.3-02, 4.3-03 | (m)(8), (o)(1)–(6), 1910.176(b): load and rack support, capacity and clearance. |
| FK-29 | 5.1-03, 5.1-04 | (m)(1), (l)(3)(ii)(D), eTool: pedestrian separation from rear swing. |
| FK-30 | 5.2-02, 5.2-03, 5.2-05 | (k)(1), (3), (m)(7), (n)(11), 1910.26(d): verified trailer security distinct from dockboard rating. Follow applicable jurisdiction and approved restraint procedure. |
| FK-31 | 5.3-03, 5.3-04 | (a)(7), (b)–(c), (m)(11): actual approval and location restrictions; some atmospheres forbid truck use. Clarified. |
| FK-32 | 4.4-02, 4.4-03, 5.4-04 | (n)(7), (8), (10): loaded grade over 10 percent requires load upgrade, slow travel and safe surface/equipment suitability. Clarified. |
| FK-33 | 5.5-04, 5.5-05 | (i)(1), (l)(3)(ii)(H), 1910.1000 Table Z-1; emergency response practice, not a regulatory alarm threshold. |
| FK-34 | 5.6-03, 5.6-04 | (m)(8), (l)(3)(ii)(E): verify loaded truck clearance. |
| FK-35 | 5.7-04, 5.7-05 | (l)(4)(i), (ii)(E): workplace change potentially affecting safety triggers relevant refresher training and effectiveness evaluation. |
| FK-36 | 5.7-02, 5.7-03 | (o)(1), 1910.176(b): obtain evaluation for uncertain storage support. |
| FK-37 | 6.1-05 | (p)(4): fuel leak prevents operation until corrected. |
| FK-38 | 6.4-02, 6.4-03 | (g)(5), (p)(1): battery securement and removal from service. |
| FK-39 | 6.2-03, 6.2-04 | (f)(2), (l)(3)(i)(K), (p)(4): approved compatible LPG equipment, manufacturer-specific procedure. |
| FK-40 | 6.3-02, 6.3-04 | (g), (l)(3)(i)(K), (M): approved battery/charger compatibility, not connector fit alone. |

## Review conclusions and limits

- The theory component covers the truck/workplace topics in (l)(3), including regulatory requirements; equipment-specific manuals, site-specific hazards and the employer's documented applicability decisions remain necessary.
- The 80% and 13 critical-objective scoring policy is the course's internal standard, not an OSHA-mandated numerical score.
- Five answers were clarified without changing the correct choices or introducing new items. Both public practice HTML and the server-issued bank were updated together. The content hash changes; release must use the new exact revision, not recycle an approval for earlier material.
- Online theory cannot complete the demonstrations, trainee exercises, workplace evaluation, or employer certification required under (l). Practical evaluation, certification/records, photography, state-specific applicability, model-specific verification, independent expert review and production release testing remain separate gates. No new Railway variables or migrations are needed for these content corrections.

## Local verification

- `npm test`: 113 passed, including full public-practice/server-bank content parity, critical objective parity, answer-key parity, and validation of all 40 mapped teaching-page paths.
- `npm run build:offline`: passed.
- Playwright was attempted using the system Chromium wrapper; the underlying browser executable was missing, so the local browser regression and axe checks could not execute. The previous audit's browser evidence does not establish passing browser results for this change. CI must run the configured browser suite against this exact revision.
