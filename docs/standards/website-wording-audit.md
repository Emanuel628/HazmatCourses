# Website wording audit — Section 1A

Scope: static review of customer-facing source on main, December 29, 2026. No production copy changes. Findings below are editorial candidates, not approved replacements or verified live capabilities. Competitor positioning: Lion (regulatory precision), Labelmaster (business benefits), Hazmat University (mode-specific naming), Hazmat School (purchase information), DGI (shipping functions), TDG (training administration). Use original plain English, not competitor copy.

| Source | Existing wording / finding | Recommended treatment | Priority |
|---|---|---|---|
| src/components/home.mjs | Professional Training for Hazardous Materials | Retain direct tone; clarify transportation scope in supporting copy. | Medium |
| same | Learn to recognize hazardous materials and read federal shipping rules with warehouse examples. | Describe actual classification, packaging and documentation topics where supported. | Medium |
| same | Organize employee contacts, prepare DOT training requests and manage training records. Progress from the free training preview is saved in each learner’s browser. | Separate live employer capability from local preview; verify availability before changing. | High |
| same | Free CDL Hazmat Practice Exams; Take a Practice Exam | Retain clear labels. | Keep |
| src/components/catalog.mjs | Build confidence in everyday hazardous materials shipping decisions. | Replace vague benefit with actual job tasks. | Medium |
| same | Understand the specialized requirements for preparing dangerous goods for air transportation. | Specify air shipment duties and preserve planned status. | Medium |
| same | Build knowledge of safe packaged dangerous goods transportation by vessel. | Use natural description of packaged dangerous goods shipped by vessel. | Medium |
| same | Shipping, receiving, packaging, loading and logistics personnel whose duties affect transportation safety. | Retain function-based audience; verify scope. | Keep |
| same | Employers must ensure training, testing and certification appropriate to each employee’s assigned functions. | Preserve regulatory distinction; verify against applicable rules. | High |
| same | Instructional preview. Course completion records are not currently issued. Online theory alone does not authorize independent operation. | Preserve limitations unless release status changes. | High |
| same | 350 original multiple-choice questions | Verify against current bank before publication. | High |
| same | Study aid only; does not replace required ELDT, state testing or other endorsement requirements. | Retain. | Keep |
| src/components/course-guide.mjs | Find the right training for your responsibilities and professional goals. | Focus on job duties and transportation mode, remove generic goals language. | Medium |
| src/components/employers.html | Simplify employee training. Strengthen workplace compliance. | Prefer concrete employer benefit over paired slogan. | Medium |
| same | Build a knowledgeable workforce with flexible hazardous materials training and a dedicated employer workspace designed to keep training organized. | State what employers can assign, track and retrieve, subject to release verification. | High |
| same | Professional training that works around your business | Replace with specific self-paced scheduling benefit or remove redundant heading. | Medium |
| same | Atlantic Distribution; Illustrative data; Sample dashboard snapshot | Keep sample clearly identified; never imply real customers. | High |
| same | prepare an invitation to send through your email application | Verify against current invitation delivery implementation. | High |
| same | These features illustrate the planned production workflow | Reconcile with actual enabled functionality; do not simply delete caveat. | High |
| src/components/dashboard.html | Continue your training and manage your qualifications. | Avoid implying qualifications are issued by platform; use direct training wording. | High |
| same | Expand your qualifications; Build your skills with additional training and exam preparation. | Replace with concise course discovery language. | Medium |
| same | Learning Progress; Continue learning; Start learning | Harmonize with training terminology where clearer. | Medium |
| same | Verified certificate history is not available in this workspace yet. Local course progress is not an issued certificate. | Preserve distinction between local and verified records. | High |
| same | The full course and final exam are in development. | Preserve until release verified. | High |
| src/components/employer-live.html | Active access grants; Access not issued | Consider plain-language labels, preserve access vs completion semantics. | Medium |
| same | No verified progress | Retain; absence of evidence is not proof of no training. | Keep |
| same | Counts are enrollment requests for DOT, air and sea, not unique employees. Only verified platform records count; no record does not mean training has not started. Course completion is not employer certification or regulatory compliance. | Improve readability without dropping qualifications. | High |
| same | Planning date passed; Planning date today | Do not rename planning dates as legal expiration dates. | High |
| same | Evidence history does not establish current authorization. | Preserve forklift authorization distinction. | Keep |
| src/pages/account.mjs | Choose a student account to manage your own training, or an employer account to manage training for your team. | Retain natural account-choice explanation. | Keep |
| same | Purchase and assign training, monitor employee progress and manage training records. | Verify purchasing availability before advertising. | High |
| src/pages/enrollment.mjs | Hazmat Complete Training Bundle | Consider Multimodal Hazmat Training; preserve pricing logic. | Medium |
| same | Secure payment processing will be provided by Stripe. | Keep future tense until live checkout verified. | High |
| same | Checkout is not yet available. No payment information is collected. | Preserve accurate availability notice. | High |
| src/components/cdl-exams.html | Create a FREE account | Use normal capitalization. | Low |
| same | Five original practice questions based on federal rules. These questions are study aids, not official exam questions or qualifying ELDT training. | Retain clear limitation. | Keep |
| src/student/account-page.mjs | My learning | Align with shared training terminology. | Medium |
| same | Sign in with the email address your employer used for your training invitation. | Clarify independent learners if applicable; retain invitation guidance. | Medium |
| same | Only released final assessments create course completion evidence. Course completion is not employer certification. | Preserve release and certification distinctions; simplify only if equivalent. | High |

## Cross-page findings

- The public employer page still describes illustrative and planned workflows while a separate live workspace exists. Audit release configuration before claiming functionality.
- Local student workspace and authenticated student workspace use different completion and certificate language. Do not conflate them.
- Prefer specific shipping duties over confidence, professional goals, qualifications and broad promotional slogans.
- Preserve direct labels and existing regulatory caveats. Do not mechanically replace every occurrence of learning, course or exam.
- Verify course names, availability, question counts, duration, pricing and training documentation against actual implementation before revising commercial copy.
- No changes to URLs, internal identifiers, scoring, payment logic, design or curriculum.

## Coverage and outstanding review

Reviewed source text from home.mjs, catalog.mjs, course-guide.mjs, employers.html, dashboard.html, employer-live.html, account.mjs, enrollment.mjs, cdl-exams.html and student/account-page.mjs. Source extraction focused on visible markup; dynamic messages in final.js and workspace.js were not captured by that extraction. Contact, accessibility, image credits, navigation/footer, account recovery, dynamic employer messages and assessment feedback still require targeted review during their implementation sections. This is an initial source-based audit, not an exhaustive inventory or live production verification. No automated tests or browser checks performed. Section 1B will establish the normative editorial standard separately.
