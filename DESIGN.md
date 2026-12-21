# Hazmat Courses interface

## Choose training

The homepage starts with a free DOT / 49 CFR preview and a course finder. The preview covers Module 1 and the available portion of Module 2. It awards no certification. Use the catalog in `src/components/catalog.mjs` for details, finder results and destinations.

| Offering | Availability |
| --- | --- |
| DOT / 49 CFR ground transportation | Free preview |
| IATA / ICAO air transportation | Planned |
| IMDG sea transportation | Planned |
| CDL Hazmat crash course | Coming soon |
| CDL Hazmat practice exams | Coming soon |
| Forklift operator theory | Coming soon |

Keep availability in text. A planned course leads to its own information page. Use the locally hosted warehouse photograph in the hero. Show four featured courses and link to the full six-course finder. Use the product photograph in the introductory lesson. Keep detail text and actions usable when external photos fail.

## Navigation

The wordmark goes home. Desktop links are Home, Courses, For Employers, Contact, Employer Dashboard and My learning. At 62rem and below a Menu button replaces the former always-visible rows. It controls the same links and closes on selection or Escape. The header stays in normal flow. Keep course navigation independent. Preserve native links for routes and use buttons for switching panels. On deliberate navigation, move focus to the destination. Preserve normal browser focus on refresh.

The public footer groups Learning and Support. The compact workspace footer keeps Contact and accessibility settings. Keep focus visible, use a non-color cue for the current selection and allow text to wrap. See [WCAG reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).

## Workspaces

My learning shows one main action, the saved page and reading progress. Keep the first unfinished page available when the saved page differs. Reading, practice passes and final exam eligibility are separate. The local dashboard uses this browser's records. Count a student once even with multiple assignments. Show planned assignments as awaiting release. Keep sample company activity and sample certificates separate from browser data. Sign-in and recovery forms are previews.

## Layout and review

The homepage, header and footer use locally hosted Inter, navy, white and amber. The learning workspaces retain system fonts. Keep full-width background bands with a fluid outer gutter of `clamp(1rem, 2.5vw, 3rem)`. Use rem spacing equivalent to 4, 8, 12, 16, 24, 32, 48 and 64px. Allow 8px between label and field, 12–16px inside groups and 24–32px between groups. Constrain forms and prose separately from wide tables. Prefer 44px touch controls. Let controls wrap as text grows.

Run the hosted and offline builds, server tests and both browser suites. Check fresh and resumed previews, practice before finishing reading, completed reading before practice, local and sample switches, keyboard focus, narrow and enlarged layouts and landscape print. See the [visual review and test log](docs/ux-review/README.md).
