# Interface review

Chrome on Windows, baseline `af2f34b`. Positions are CSS pixels from the top of a 390 × 844 viewport at default text size. The screenshots use half-resolution capture. The comparison uses an empty browser profile and blocks third-party pictures.

| Element | Before | After |
| --- | ---: | ---: |
| Closed header height | 171 | 65 |
| Home preview button | 570–621 | 437–488 |
| Student primary action | 956–1001 | 380–432 |
| First employer student name | 1521–1553 | 596–628 |

Assign training spans 238–282px after the update. These are layout checks, separate from accessibility requirements.

| View | First screen | Full page |
| --- | --- | --- |
| Home 390 | [Before](before-390-home-0.png) / [After](after-390-home-0.png) | [Before](before-390-home-1.png) / [After](after-390-home-1.png) |
| Student 390 | [Before](before-390-student-dashboard-0.png) / [After](after-390-student-dashboard-0.png) | [Before](before-390-student-dashboard-1.png) / [After](after-390-student-dashboard-1.png) |
| Employer 390 | [Before](before-390-team-0.png) / [After](after-390-team-0.png) | [Before](before-390-team-1.png) / [After](after-390-team-1.png) |
| Home 1440 | [Before](before-1440-home-0.png) / [After](after-1440-home-0.png) | [Before](before-1440-home-1.png) / [After](after-1440-home-1.png) |
| Student 1440 | [Before](before-1440-student-dashboard-0.png) / [After](after-1440-student-dashboard-0.png) | [Before](before-1440-student-dashboard-1.png) / [After](after-1440-student-dashboard-1.png) |
| Employer 1440 | [Before](before-1440-team-0.png) / [After](after-1440-team-0.png) | [Before](before-1440-team-1.png) / [After](after-1440-team-1.png) |

## Test log

- Installed locked dependencies and built hosted and offline versions. Local Node 25 differs from the Node 24 deployment target. All seven server tests passed. Opened the offline lesson from disk and restored the hosted build.
- Ran `tests/browser.py` and `tests/workspace.py` with Playwright and Chrome. Both passed, including axe checks, keyboard navigation, rail placement, resume, partial and complete reading, separate practice status, assignments and profile isolation. No live invitations or purchases.
- Captured home, student and employer first screens and full pages at 320×568, 390×844, 768×1024, 1024×768, 1360×850, 1440×900 and 1920×1080. Representative mobile and desktop captures are linked above.
- Checked document width with images blocked and reduced motion at those widths, 367/368, 496/497, 624/625, 700/701, 896/897, 992/993, 1280 and 667×320. Included the finder, both sign-in pages and the first lesson. No horizontal document overflow. Repeated at 320, 390, 768 and 1280 with 200% root text and forced colors. With denied storage and extra text spacing, home, both dashboards and lesson one still opened at 320px.
- Chrome PDF output with CSS page size produced one 792 × 612 point landscape Letter sheet. The original print width pushed part of the border to page two. Only the print scale and centering changed.

## Remaining manual checks

Verify real zoom at 400%, physical print margins, slow network behavior, long translated labels, touch devices, NVDA and iOS VoiceOver. Automated results alone cannot establish WCAG conformance. Confirm a monitored production support address before launch. The local contact page shows the coordinator fallback when CONTACT_EMAIL is absent.
