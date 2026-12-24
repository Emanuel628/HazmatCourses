# Hazmat Courses
## Application-wide design system and modernization plan

**Prepared:** December 22, 2026  
**Status:** Proposal for owner review; not authorization to implement or deploy  
**Baseline:** Emanuel628/HazmatCourses, main at `40abbfbd0e03d64f17b5ba38087c2fc0fce7fe9b`  
**Visual authority:** The currently approved homepage (do not redesign it).  
**Live reference:** https://hazmatcourses-production.up.railway.app/

## 1. Executive direction

Unify the marketing site, learner workspace, employer workspace, instructional engine, assessments, account screens and records under one design system. Keep the application native HTML/CSS/JavaScript. Do not migrate framework, replace routing, introduce charts for decoration, add payment/account systems or rewrite regulatory content as part of this visual project.

The same brand should be evident on every page, but the density must follow the task: inviting marketing pages, efficient dashboards, distraction-free instructional pages and dignified print records. Cohesion is achieved through shared type, colors, spacing, containers, components, iconography and state definitions—not by copying the homepage hero onto every page.

### Verified findings

- The approved homepage uses local Inter, a deliberate navy/amber/white palette, photographic course cards, restrained borders/shadows, and a 92%-width shell (105rem maximum). The application body retains Segoe UI/system fonts and an independent page-gutter rule in `shared/reading.css` and `shared/identity.css`. The live student workspace confirms this computed font difference.
- At a live 1363-pixel viewport the header shell starts around x=54px while the student workspace starts around x=34px. The student content is capped to 62rem (992px at default size) and left-aligned, leaving unused right-hand space. This is particularly visible in Courses and Records.
- The student overview has a useful main resume action, but reading percentage is a thin default-looking progress control. Courses presents 25 individually styled lesson links in a long list; assessment statuses are separated from their modules. Records repeats five large assessment sections even in a fresh profile with no attempts.
- The employer overview already has useful metrics, tabs, assignments, search, filters and records. Its tabs stretch across the width unlike student tabs. Some screens contain duplicate navigation and action labels, tables stop short of their cards, and form widths are inconsistent. The certificate screen and sample dialog need a shared approach. Preserve local vs sample company separation.
- The current source dynamically renders the five-module course outline, and the live site confirms five modules, 25 lessons and five module assessments. The current manifest contains 160 routes: 130 required reading/recap screens, 25 optional knowledge checks, and five module assessments. An earlier audit's Module 1-only summary is not the present source behavior.
- The course finder uses a different text-only pathway card from the homepage's photographic card. It can keep its task filters and grouped categories while adopting the storefront component family. The DOT detail has text/outline before its photograph, with much unused space above the fold.
- The lesson player changes its reading axis when the rail expands. The rail works as a nested menu, but after jumping between modules I observed the current page in an expanded section below the visible scroll region while earlier modules occupied the visible rail. Later pages can lack the same page-context format as others; the player displays a planned total of 16 modules while five are currently available. Make these two concepts explicit.
- Generated lesson markup uses more than one structure for callouts, page headings, references and media. For example the present generated pages do not use the existing `.lesson-section` styling convention; the Class 3 illustration uses inline size styles. There are no figure elements in the Module 4 generated articles. This is a template and authoring consistency problem, not authorization to add images or rewrite instruction indiscriminately.
- Optional checks and module exams currently share a tall pale-blue question fieldset with nested answer rectangles. The first two questions consume most of a desktop screen. The structure works, but needs a tighter consistent question/answer pattern, clear progress and distinct educational vs scored states.
- Course pages currently get the large public footer rather than the compact workspace variant. Account pages have a large navy marketing side panel and uneven field/help-link gaps. The sample certificate still uses the prior cube wordmark while the live header uses the hazard diamond.
- The repository includes the current blueprint and internal quality registers. The current build rewriters map legacy instructional image references to local files; I verified one Class 3 illustration loading in the live browser. This is not an all-assets licensing/technical review.

## 2. Scope and invariants

### Preserve
- Approved homepage composition, palette, logo, photos, existing public actions and responsive behavior.
- Existing stable hash routes, article IDs, question keys, content, regulatory citations, answer explanations, data correctness and module/lesson sequence.
- Manual previous/next, no automatic advancement, all available pages reviewable, completion circles/checks, sidebar independent of site nav.
- Reading vs assessment completion vs practice record eligibility, optional checks independent of completion, current 80% module assessment policy, retry and feedback behavior.
- Resume location, disclosure state, per-learner records, local/fictional assignments, invitation flows, practice-record eligibility/revocation, offline mode, saved accessibility settings.
- Native controls, semantic headings, fieldsets/legends, labels, screen-reader status feedback, keyboard focus, reduced motion, text enlargement, high contrast and forced colors, print styling.
- Preview/demo language. No fabricated real accounts, training certificates, enrollments, completion dates, renewal dates, payments, deadlines, scores or course duration.

### Important data migration safeguard

In `build.mjs`, the course revision is derived from `curriculum.json` and authored lesson HTML. Progress and assessment records are scoped to this revision. A purely visual change to a lesson manuscript could therefore invalidate saved progress or resume/assessment history. Prefer CSS, shared presentation wrappers and rendered-markup normalization **after** deriving the content revision. If authored markup or curriculum must change, assess content identity and introduce a tested migration or separate presentation/content revision only as authorized. Never blindly rewrite 160 lesson pages or clear local records.

## 3. Design system

Extract common styles from the approved homepage; do not apply desktop marketing typography at lesson scale. Use the local Inter variable font, with existing fallback, on all screens. Preserve accessibility-specific and print-specific typography overrides where needed.

| Role | Existing brand value / proposed use |
|---|---|
| Primary ink/brand | #132D49, headings, navy text, controls |
| Dark hero | #142438, marketing panels only |
| Footer | #142B40, all page families |
| Primary accent | #FFB334, primary action with dark text; use sparingly |
| Link | #134F8B / existing #245A92 citation treatment, underlined for references |
| Light surface | #EDF5FC, subtle summary, selected or informative states |
| Border | #CCD9E5, card/table boundaries |
| Muted text | #475E76, secondary information |
| Canvas | White; optionally very light neutral dashboard background proposed and subject to review |
| Correct/success | Existing green intent; icon plus text, not color alone |
| Incorrect/error | Existing red intent; icon plus text, not color alone |

Normalize palette roles using semantic variables; check contrast with actual text sizes, focus outlines, selected states, forced colors and high contrast. Keep regulated hazard label artwork unchanged; never tint or crop it to brand colors.

### Layout and components

- One full-width outer shell aligned to the approved homepage: 92% desktop width, max 105rem; minimum 16px responsive gutter. Use content-specific inner widths, not one giant full-width paragraph. Dashboard target: wide fluid layout max 80–90rem; reading content typical 70–85ch with larger media/table exceptions; account form approximately 28–32rem.
- Spacing tokens 4/8/12/16/24/32/48/64px equivalent in rem. Page title spacing 24–32px; 24–32px between sections; typical card padding 20–24px; form label-to-input gap 8px; 12–16px within groups.
- Desktop interior headings approximately 30–36px; section heading 22–26px; card titles 18–20px; body 16px; secondary text 14px minimum as appropriate. Use rem/clamp, legible line-height 1.5–1.7. Prioritize wrapping over shrinking.
- Shared branded page header: optional contextual breadcrumb only where needed; one H1; genuine concise supporting text and primary action if applicable.
- Standard action hierarchy: amber primary; navy outline secondary; underlined blue text links tertiary. Primary actions 44–48px minimum height, consistent radius around .4–.55rem and padding. Keep navy sign-in button in global header as approved. No amber for every interaction. Separate destructive action styles.
- Shared cards: white with thin border, 8–10px radius, subtle shadow only where needed (especially photographic marketing cards); avoid all nested cards. Standard tabs: same active navy fill/amber underline plus visual and accessible selected cue. Keep existing buttons for view switching, not links to nowhere.
- Shared progress bar with explicit label + value; real determinate progress from data; same semantic status chips across screens (Not started, In progress, Reading complete, Preview complete, Pending, Passed, Failed, Awaiting release). Distinguish counts and denominators; use no fake values. Native controls and 44px targets where practical.
- Shared responsive table, input, select, search, disclosure, notice, modal, empty state, error and loading state. Avoid applying button styling globally to every link in a card. Every action has a role and visible focus.
- Standard inline icon set from the current brand icon helper. No nonsensical decorative icons or stock photos in utility interfaces.

## 4. Screen design specifications

### A. Global chrome
Preserve logo/header and public footer appearance. Align all pages to same outer shell; retain compact workspace footer for dashboards and extend to lessons with Contact/Accessibility/credits reachable. Shared navigation state should reflect the current page family without fake links. Footer never overlays content. Keep home access through the brand; remove generic Back Home links when redundant, retain contextual return to course catalog or dashboard. Reflow navigation on tablet/mobile; one mobile menu, independent course rail.

### B. Student: My learning (highest priority)
Maintain Overview / Courses / Records with consistent workspace tabs.

Overview:
- Header: My learning; learner identity and brief browser-local notice.
- Responsive two-column grid: primary course card approximately 2/3 width, progress summary about 1/3.
- Active course card: recognizable 49 CFR thumbnail or course icon; course availability, current module/lesson, saved page, clear Start/Continue learning action; reading progress and link to first unfinished page only when different.
- Progress summary: reading reviewed X/130, lessons X/25, assessments X/5, all computed. Criteria never conflated. A single next assessment action or review record affordance below.
- Final exam: unobtrusive text if not yet available, not a large dormant locked exam card. Keep actual exam behavior when available.
- Helpful new/returning/completed states, without filler welcome slogans. No invented deadline or completion time. Support/link to catalog in an unobtrusive place.

Courses:
- Assigned course cards with consistent photos/icon, status and relevant action. Planned assignments indicate awaiting release, not enrollable.
- Expandable module rows in one card: module title, reading completion, assessment status; expand to see individual lessons, completion and direct review. Use aligned compact rows, not 25 oversized blue buttons. Default expand current module, others collapsed. Assessment sits in the module row/expanded section.
- Use curriculum manifest and course catalog; automatic inclusion of Module 6+ and future course types. Current full preview data remains exact; do not hardcode 5/25/130 across components.

Records:
- Separate authentic preview practice records, assessment attempt history and sample certificate preview. Default fresh state compact, e.g. "No practice records yet" and relevant course/review action. For each module show status, latest score/attempt date if available, attempts and contextual button; details reveal history. No five full empty sections.
- Printable practice records released only under existing rules. Keep sample credential clearly not valid, separate from actual local data. Display expiry only when valid and actually supplied; not for local preview.

### C. Employer Dashboard
Keep local workspace default and explicit sample company switch. No new backend or marketplace features.
- Header: Employer Dashboard, actual workspace display name, clear local/demo notice and one Assign training primary button. Switch stays visible but secondary.
- Same tab component as student dashboard, Overview / Employees / Assign training / Certificates or Records (label based on mode with clear practice distinction) / Account settings; purchase history sample-only.
- Overview metric cards in one balanced grid: Students, with practice records or completed preview assignments, in progress, not started, awaiting release. Clearly label whether each metric counts unique learners or assignments. Reading complete/preview complete states distinct. Consider showing counts in compact overview summary rather than adding new cards indiscriminately.
- Full-width assignment table with Student, Course, Status, Reading progress, Assessments and appropriate actions. Human-readable assessment summary (e.g. 3 of 5 passed) from course data, optionally detailed per-module result in disclosure, instead of horizontal concatenation that will grow indefinitely.
- Employees: search, course/status filters in one aligned toolbar; clear filters and count; semantic desktop table and labeled mobile stacked rows. Put contact editing near roster and form controls as appropriate. Avoid repeated Assign buttons. Do not expose real student data.
- Assign: one structured form; saved student/name, email, course, status/availability and existing Assign action. Keep local preview warning visible and actual invitation delivery semantics accurate. Keep success, validation, unavailable/awaiting release, email draft and optional access-code paths functional. No purchases or live invitations during visual testing.
- Records/certificates: consistent search/results/empty states, view/print; sample-mode renewal, endorsement and purchase behavior confined to sample company.
- Settings: compact aligned account-profile form, consistent inputs and save feedback; explain storage limitation once, no real authentication claim.

### D. Course finder and details
- Course finder: retain existing task filters/groups and descriptions. Reuse the homepage course photo card anatomy (approved local photo, consistent icon, course name, short description, status strip and direct action). Responsive grids 3/2/1 or 4/2/1 as content warrants. Six offerings; do not create fake course access.
- Details: immediately identify course, purpose, audience, availability and primary action in a balanced photo+text header. Use existing course photography in its appropriate context. Below, modular sections: Available curriculum, what learners will learn, audience, planned full course topics, reference/limitations. Available outline from manifest; accordion rows for modules and assessments. Use clear planned vs available distinction.
- Apply same template to DOT, air, sea, CDL crash, CDL exams and forklift theory. Planned courses get details-only actions and no fabricated enroll button, price or duration.
- Employers info, contact and account selection inherit shared heading, callout, link, form and footer patterns. Correct stale references to available content using source-of-truth metadata only after checking approved wording.

### E. Course player (highest design and regression risk)
- Compact top context inside course body, not global header: course identity, module/lesson and page position derived from curriculum. Clearly label preview range vs planned total. Use stable identifiers and show recap/check/assessment context. Avoid adding duplicate progress bars; use labeled current page position and optional course progress separately.
- Retain 44–48px collapsed hamburger in a narrow left rail; desktop expanded rail approximately 240–280px depending on viewport; nested module/lesson/page disclosure. Active page visible with text/outline, completion empty circle and green filled circle with black check. Current branch expands and scrolls active page into view inside rail; preserve user toggle state. Desktop rail and content occupy separate grid columns; no overlay. Desktop rail may remain sticky within player bounds if approved; never fixed over content. On narrow screens prefer in-flow disclosure above article instead of overlap; test opening/closing and restoring position/focus.
- Center bounded lesson reading surface within remaining content space; text and media aligned on a stable reading axis. Full-width table or comparison variant when necessary. Match homepage heading, border, radius and color, but no oversized hero or marketing decoration in lessons.
- Common content patterns: standard prose/sections; objective/information pale-blue card; caution/takeaway amber-accent card; worksheet/scenario neutral bordered card; exercise and result card; regulation reference with bold blue underlined citation opening a new tab where required; media with captions near explanation; data table with legible headings and labeled local scroll only when necessary.
- Use shared CSS/component recipes for legacy and new markup; remove hardcoded presentation after confirming equivalence. Do not require identical layout on every instructional screen. Reading, image comparison, table, scenario, simulation and recap need appropriate variations.
- Instructional visuals: keep real, commercially reusable, technically correct and locally served under blueprint. Preserve official/regulatory diagrams and markings accurately, using contain and intrinsic dimensions without cropping, distortion, recoloring or misleading context. Use appropriate aspect ratio and maximum dimensions; allow enlargement when necessary. Credit data and accessible captions. Do not add decorative imagery merely to fill space.
- Navigation at bottom on every applicable route: outlined Previous, context/page count where useful, amber Next; correct Next Page/Next Lesson/Next Module wording per approved flow. No auto advance or forced completion. No overlap with content or footer. Finish practice scroll behavior retained.
- Recap: consistent completion/review heading and actual state, learning takeaways, optional check with 2–5 questions and Next Lesson. Preserve approved text and completion rules. Green complete feedback only when earned.

### F. Checks and assessments
- One shared answer component with accessible fieldsets/legends, bold question, full-width selection targets, A–D radio options or supported multiple answer checkboxes. Selected state neutral/navy; correct green and incorrect red plus explicit text/check/X. Consistent spacing without enclosing each question in excessive layers of colored boxes.
- Optional check: visually distinct from scored module assessment; label optional, question count, check answers, reset/retry and skip/next behavior. Educational answer-specific feedback and summary. Do not introduce formal passing or failure as a condition. Preserve approved feedback wording. No grade, advance or certificate consequences.
- Module exam: title, question count, answered count (not completion percentage), existing passing/retry policy, consistent answer controls and submit/retry. Results summary: raw score, percentage, Passed/Failed, correct answers, explanations and record eligibility context. Make submit feedback visible without auto navigation or losing entries. Retain all scoring and answer persistence; no new quiz engine or scoring rule. Use compact spacing, not smaller touch targets.
- Final exam remains as implemented/planned; only style states when present. No launch or credential logic changes.

### G. Accounts, records and support
- Student/employer login, registration and both recovery variants use common centered auth shell and shared form styles. Desktop side panel only where informative; reduce unnecessary empty height and marketing filler. Mobile one column. Preserve inputs, labels, password show/hide/password requirements, demo form behavior, validation and recovery notices. No fake credentials or new sign-in service.
- Make recovery and registration links clear bold blue links; no duplicate generic Home at top. Form fields aligned on same grid, correct autocomplete and focus. Consistent helper/error spacing.
- Certificate preview wrapper: same page title, back/print controls, sample warning. Preserve formal print certificate design and mandated fields, update old cube logo with current brand diamond if owner approves, use navy and restrained gold/amber. Keep sample invalid status, employer endorsement and no misleading provider signature. Test US Letter landscape one page; no clipping/page two. Practice records have related but distinct simple print layout.

## 5. Technical implementation sequence

### Phase 0 — Baseline, approval and data protection
Capture fresh desktop, tablet, mobile screenshots for representative routes and states. Read `AGENTS.md`, blueprint and current design doc. Confirm current main/commit. Inventory all routes, rendered structures and class/inline styles. Create visual snapshots and regression baseline. Document any pre-existing defects. Confirm intended content-vs-presentation revision handling before changing authored articles. Owner approves the sample student, employer and lesson mockups.

### Phase 1 — Shared foundations
Refactor shared base and component CSS from approved homepage values (proposed `shared/theme.css` / `shared/components.css` names if beneficial). `build.mjs` imports once before feature-specific CSS in predictable order. Keep `shared/home.css` marketing-specific. Consolidate duplicated declarations in `shared/reading.css`, `shared/identity.css`, `shared/navigation.css`, and existing component styles. Avoid indiscriminate !important and repeated late overrides. Accessibility controls, font and CSS must work offline. Update DESIGN.md to the approved new design system. Golden-check homepage at every phase.

### Phase 2 — Workspace patterns and dashboards
Files: `src/components/dashboard.html`, `workspace.js`, `shared/student.css`, `shared/workspace.css`, `src/components/employer.html`, `team.html`, `employer.js`, `local-employer.js`, `shared/employer.css`, `contacts.js`. Refactor presentational DOM/render helpers to shared cards, module rows, tables and states; preserve existing selectors/data interfaces or update tests appropriately. Test fresh, partial, complete, retry, planned, local and demo states. Do not add backend functionality.

### Phase 3 — Learning player and assessments
Files: `ground/style.css`, `ground/navigation.css`, `ground/navigation.js`, `src/core/router.js`, `build.mjs`, `shared/identity.css`, `src/components/assessment.js`, `shared/exam.js`, `src/components/final.js` as needed. Extract manifest-based course context and route-type wrapper after revision computation. Use CSS/DOM rendering transformations to style existing content without authoring changes. Pilot one representative page each for plain reading, comparison image, regulatory reference, table, simulation, recap, optional check and assessment; then inspect 160 routes across all five modules. Ensure route identities, feedback/selection events and storage survive. Normalize authoring templates and document in blueprint or a referenced UI supplement after owner approval.

### Phase 4 — Public course screens and supporting routes
Files: `src/components/catalog.mjs`, `course-guide.mjs`, `home.mjs` only for shared card reuse without visual change, `shared/pathways.css`, `shared/programs.css`, `shared/public.css`, `src/components/employers.html`, `shared/accounts.css`, `shared/certificate.css`, `build.mjs`. Apply common course card/detail/public layout, auth shell, supporting forms and print record wrapper. Preserve approved marketing copy except authorized stale metadata correction.

### Phase 5 — QA, documentation and authorized release
Run hosted and offline builds, current Node 24 target, npm test, tests/browser.py, tests/workspace.py, tests/offline.py and automated accessibility checks. Compare screenshots to baseline, record specific findings with routes and resolved/unresolved issues. Follow blueprint and owner approval. Commit/push/deploy only when authorized. Verify actual Railway deployment and representative routes after push, not merely build status.

## 6. Acceptance criteria (release gates)

- Home visually unchanged except explicitly approved shared fixes. Brand logo, font, color roles, page shell, button set, cards, tabs, links, input fields, progress, and footers visibly consistent across public pages/workspaces/course engine.
- At 320, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels, no document-wide horizontal scrolling, clipping/overlap, unreadable labels or hidden controls. Necessary wide content scrolls locally with label. Recheck portrait/landscape and text enlargement, 200% and appropriate 400% reflow, forced colors, high contrast, increased text spacing, reduced motion and keyboard-only interaction.
- First-screen student primary action prominent, no unutilized desktop columns in primary views; module grouping makes 25+ lessons manageable; new Module 6+ flows through shared layout without custom page edits. Employer task path short, no duplicate actions, aligned tables/fields and scoped local/demo data.
- Every one of 160 current course routes can load, navigate previous/next, show the correct context and respect learner completion. Inspect every route for layout and assets; check representative actual interactions and feedback in all modules. Compare with manifest, not hardcoded numbers. Rail works narrow/wide and active page is discoverable. Image/diagrams no clipping, correct proportions, real-photo policy preserved.
- Optional knowledge checks remain optional/ungraded and can skip/retry. Module assessments retain score thresholds, retries, correct/incorrect/explanation display and history. Final exam/certificate rules unchanged. Test all states, including no selection, partial answers, failure, pass, retry, saved resume and view records. Existing saved data remains recoverable and revision scope correct.
- Local and sample company remain separate. Planned assignments display correct state. No credentials or real enrollments/purchases invited during test. Print records/certificate view open correct format and one-page landscape sample certificate.
- Automated checks not a claim of full accessibility compliance; manual focus, assistive technology, print and real-device checks documented. New styles work offline without CDN fonts or broken local assets.
- No new marketing claims or regulatory edits hidden in UI refactor. Keep governing blueprint and internal quality registers current; retain regulatory source provenance.

## 7. Evidence and limitations

Current source and live deployment were inspected on December 22, 2026. Representative live screens: student Overview/Courses/Records, employer Overview/Employees/Assign training, DOT detail, initial lesson/navigation, Class 3 illustration, packaging lesson, optional check and Module 3 assessment, finder, student sign-in, sample certificate. Source review covers related alternate panel and route templates. A local hosted source build succeeded; standalone browser launch in the local executor was unavailable, so live desktop UI evidence and existing repo screenshots plus source analysis were used instead. No all-route visual regression, mobile live audit, assessment submission, real account setup, invitation, payment, or full compliance/accessibility test was performed for this planning exercise. No production or repository changes made.

Key sources (pinned repository baseline):
- Approved homepage review: https://github.com/Emanuel628/HazmatCourses/blob/40abbfbd0e03d64f17b5ba38087c2fc0fce7fe9b/docs/homepage/README.md
- Existing interface design: https://github.com/Emanuel628/HazmatCourses/blob/40abbfbd0e03d64f17b5ba38087c2fc0fce7fe9b/DESIGN.md
- Homepage rules: https://github.com/Emanuel628/HazmatCourses/blob/40abbfbd0e03d64f17b5ba38087c2fc0fce7fe9b/shared/home.css
- Shared baseline: https://github.com/Emanuel628/HazmatCourses/blob/40abbfbd0e03d64f17b5ba38087c2fc0fce7fe9b/shared/reading.css
- Manifest: https://github.com/Emanuel628/HazmatCourses/blob/40abbfbd0e03d64f17b5ba38087c2fc0fce7fe9b/courses/ground/curriculum.json
- Build/revision logic: https://github.com/Emanuel628/HazmatCourses/blob/40abbfbd0e03d64f17b5ba38087c2fc0fce7fe9b/build.mjs
- Blueprint: https://github.com/Emanuel628/HazmatCourses/blob/40abbfbd0e03d64f17b5ba38087c2fc0fce7fe9b/docs/standards/MASTER_MODULE_BLUEPRINT.md