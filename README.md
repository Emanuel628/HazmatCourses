# Warehouse hazmat training

The 49 CFR preview contains all three Module 1 lessons and Lessons 2.1–2.2, with optional knowledge checks and a Module 1 practice assessment. Air and sea courses are planned. No enrollment or verified certification is available. Browser storage is local preview state only.

## Development

**My learning** opens without sign-in. Continue learning returns to the last loaded page and scroll position. Preview progress counts required instructional screens and recaps from all available curriculum lessons. Module 1 practice records remain independent of Module 2 reading. Use Next on instructional pages and visit the recap after reading them. Optional checks and the practice assessment do not change the reading percentage. 

**Employer** opens **My employer** by default. Assign any catalog course to fictional students under Assign Training. Use Employees to open student views and print practice records. Planned courses stay listed until release. Search Certificates by student name to see awards across courses. The overview includes the default browser student. The local roster updates across tabs. Everyone using this browser can view and change the data. Nothing syncs between devices. Clearing site data removes all records.

Select **Sample company demo** to explore simulated purchases, endorsements, renewals and sample certificates. Those examples stay separate from local assignments and never issue credentials.

Reading every required Module 1 screen and passing its practice assessment unlocks a printable practice record. Resetting or editing the assessment withdraws the current record and preserves past submissions. No official certificates are issued. The sample certificate remains a design preview.

Run `python tests/workspace.py` alongside the browser checks to test assignments, progress, records and resume behavior.

Use Node.js 24. Run `npm ci`, `npm run build`, then `npm start` and visit http://localhost:3000. Run `npm test` for build and HTTP regression checks. For browser regression, install Python Playwright and Chromium, start the server, and run `python tests/browser.py`. GitHub Actions runs both suites.

Railway builds with `npm run build`, starts with `npm start` and checks `/health`. Generated Course.html and generated/pages/ are build outputs; edit source files instead. Use `npm run build:offline` for the self-contained preview.

## Source organization

- `courses/ground/curriculum.json`: stable route and heading metadata.
- `courses/ground/module-01/`: authored Module 1 lesson HTML.
- `courses/ground/module-02/`: authored Lessons 2.1 and 2.2.
- `ground/`: ground-specific presentation and interactions.
- `src/core/`: routing, storage and bookmarks.
- `src/components/`: shared assessment behavior.
- `shared/`: reading controls, site styles and shared assets.
- `media/`: separately served images.
- `tests/`: HTTP and browser regression tests.

See [architecture](docs/architecture.md), [author outline](LESSON_PLAN.md) and AGENTS.md before changing course content.

## Illustration credits

Color illustrations come from [U.S. DOT Chart 17](https://www.oregon.gov/odot/MCT/Roadside_Inspector_Documents/DOT-Hazmat-Chart17.pdf). The photos [Ferric chloride Tanker](https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker.jpg) and [Ferric chloride Tanker 2](https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker_2.jpg) by Epolk are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The New Jersey illustration uses [state outlines](https://github.com/PublicaMundi/MappingAPI/blob/master/data/geojson/us-states.json) and [OpenStreetMap](https://www.openstreetmap.org/copyright) route data via OSRM for illustration only. Other illustrations include AI-generated images.

## Assignment invitations

Save test contacts in Employees. Name suggestions and contact addresses stay in this browser. The employer profile is a local display profile with no login or account password. Do not use shared devices for personal information.

Hosted assignments provide an email draft by default. The employer sends it through their mail app. To enable automatic delivery, configure Railway service variables `RESEND_API_KEY`, `INVITE_FROM` (a verified Resend sender), `PUBLIC_ORIGIN` (the exact HTTPS site origin without a trailing slash), and `INVITE_CODE` (a private random value of at least 32 characters). Keep these values out of Git. Authorized testers enter only the invitation code under Assign Training. The server limits requests to 20 messages per minute per instance and accepts only catalog destinations. Provider acceptance does not guarantee delivery. The code controls sending only and does not protect local accounts.

Public links open available content or planned course details. They never include student data or synchronize progress across devices. Offline builds cannot send invitations.

Set Railway `CONTACT_EMAIL` to the actual public business contact address before advertising contact availability. Do not commit secrets or invent an address.
