# Warehouse Hazmat Courses

## 49 CFR domestic highway pilot

Select **Review entire course** on the home page to browse every lesson, practice station, workbook solution and exam question without enrollment. Review mode leaves saved progress unchanged. Training also allows free navigation. Complete the activities and pass the graded exam to earn a certificate.

Download [the pilot ZIP](./49%20CFR%20Warehouse%20Pilot.zip), extract it and open **Course.html** in a browser. All 50 lessons in 11 modules, the 40-question exam and the printable course completion certificate run locally. External regulatory references require internet access.

See the [course design and comparison](./Course%20Design.md), [study guide](./49%20CFR%20Study%20Guide.pdf) and [workbook](./Learner%20Workbook.pdf). Six hours is the planning estimate for lessons, workbook practice and exam. Site training and practical evaluation are additional.

Use a fictional name for testing. Optional local storage keeps a single profile on a private browser. Clear it when finished. A score of 80% or higher (32 of 40) opens the print dialog. Learners can review all answers and filter by result. Below 80%, only missed questions are retested. Credit carries forward across rounds. Save the certificate before closing the tab. Progress and scores are not stored centrally. The answer key is visible in the source.

[Instructor materials](./Instructor.html) include a lesson plan, practical assessments, employer training record and employer certificate. The online certificate documents knowledge course completion only. Employers must verify applicable job duties, materials, site procedures, training and testing before certifying employees. This pilot needs specialist review before commercial use.

## Railway

Connect the main branch at the repository root. Railway reads the build command (`npm run build`), start command (`npm start`) and health check (`/health`) from railway.json. Generate a domain in the service networking settings to open the course at the root URL.

For local preview use Node.js 24, run `npm run build` and then `npm start`. Open http://localhost:3000. The server uses the supplied PORT when available. It serves only the learner course and health endpoint. Public visitors can read the embedded exam answers.

## Shared assessment rules

Use `shared/exam.js` for the 49 CFR, IATA/ICAO and IMDG courses. Each course supplies its own questions and answer key. Only 49 CFR is currently implemented. Score against the full bank after each completed round. Review includes all responses and the correct answer. No retest is offered after passing.

## Accessibility and readability

Open **Reading settings** above the course or instructor materials to change text size, line and word spacing, or contrast. Preferences stay in this browser if storage is available. Reset display restores the defaults. **Common terms** explains regulatory abbreviations. Press Tab after opening a page for a link to skip to the main content. Wide tables support keyboard scrolling.

Use the shared reading controls, styles and navigation behavior in `shared/reading.*` for every course. Keep the learner's instructions in plain language, define new terms, describe instructional images and explain decisions in words even when color or an icon is present. Target WCAG 2.2 AA.

Before publishing changes, install Node development dependencies with `npm ci`, install Python Playwright and Chrome, and run `npm run test:accessibility`. This rebuilds both HTML files and checks the pages with axe-core and keyboard, zoom and layout tests. Run the course flow test below as well. Check with screen readers and real users before claiming conformance. Printed PDFs need separate accessibility review.

## Development

Run from the repository root using Node.js 24 and Python 3.

- Edit the numbered lesson files in `curriculum/`. The app, exam and workbook live there too. `work/template.html` contains the shell and practice stations. Edit the instructor guide in `work/instructor-template.html`. Run `npm run build` to generate `Course.html` and `Instructor.html`.
- For the offline browser test, install Google Chrome and run `python -m pip install playwright pymupdf` followed by `python work/verify.py`. Run `python work/reader.py` for the study guide. The test regenerates the other three PDFs and checks the lessons, exam retake and certificate printing.
- Rebuild the distribution ZIP from the two HTML files, four PDFs and Course Design.md after changes.

## Pilot 0.4 sources and delivery

The 50 demonstrations and exercises live in `curriculum/demonstrations.json`. Review the short excerpts against the linked [current HMR](https://www.ecfr.gov/current/title-49/subtitle-B/chapter-I/subchapter-C) before each release. The table explorer uses selected [§ 172.101](https://www.ecfr.gov/current/title-49/section-172.101) rows with abbreviated headings. The release uses a separate progress key to ensure learners complete the new exercises. Finish or print prior records using the previous release on the original browser and origin.

Color training illustrations are regions of [U.S. DOT Chart 17, 2021 edition](https://www.oregon.gov/odot/MCT/Roadside_Inspector_Documents/DOT-Hazmat-Chart17.pdf). To reproduce them, save the source as `work/dot17.pdf` and run `python work/render_chart.py`. Refer to current regulations for display requirements. The photos [Ferric chloride Tanker](https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker.jpg) and [Ferric chloride Tanker 2](https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker_2.jpg) by Epolk are reproduced under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
