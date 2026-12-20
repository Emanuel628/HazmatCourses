# Warehouse Hazmat Courses

## 49 CFR domestic highway pilot

Download [the pilot ZIP](./49%20CFR%20Warehouse%20Pilot.zip), extract it and open **Course.html** in a browser. All 50 lessons in 11 modules, the 40-question exam and the printable course completion certificate run locally. External regulatory references require internet access.

See the [course design and comparison](./Course%20Design.md), [study guide](./49%20CFR%20Study%20Guide.pdf) and [workbook](./Learner%20Workbook.pdf). Six hours is the planning estimate for lessons, workbook practice and exam. Site training and practical evaluation are additional.

Use a fictional name for testing. Optional local storage keeps a single profile on a private browser. Clear it when finished. A score of 80% or higher (32 of 40) opens the print dialog. Learners can review all answers and filter by result. Below 80%, only missed questions are retested. Credit carries forward across rounds. Save the certificate before closing the tab. Progress and scores are not stored centrally. The answer key is visible in the source.

[Instructor materials](./Instructor.html) include a lesson plan, practical assessments, employer training record and employer certificate. The online certificate documents knowledge course completion only. Employers must verify applicable job duties, materials, site procedures, training and testing before certifying employees. This pilot needs specialist review before commercial use.

## Railway

Connect the main branch at the repository root. Railway reads the build command (`npm run build`), start command (`npm start`) and health check (`/health`) from railway.json. Generate a domain in the service networking settings to open the course at the root URL.

For local preview use Node.js 24, run `npm run build` and then `npm start`. Open http://localhost:3000. The server uses the supplied PORT when available. It serves only the learner course and health endpoint. Public visitors can read the embedded exam answers.

## Shared assessment rules

Use `shared/exam.js` for the 49 CFR, IATA/ICAO and IMDG courses. Each course supplies its own questions and answer key. Only 49 CFR is currently implemented. Score against the full bank after each completed round. Review includes all responses and the correct answer. No retest is offered after passing.

## Development

Run from the repository root using Node.js 24 and Python 3.

- Edit the numbered lesson files in `curriculum/`. The app, exam and workbook live there too. `work/template.html` contains the shell and practice stations. Run `npm run build` to embed all content and images into `Course.html`.
- For the offline browser test, install Google Chrome and run `python -m pip install playwright pymupdf` followed by `python work/verify.py`. Run `python work/reader.py` for the study guide. The test regenerates the other three PDFs and checks the lessons, exam retake and certificate printing.
- Rebuild the distribution ZIP from the two HTML files, four PDFs and Course Design.md after changes.

The monochrome training drawings come from [49 CFR Part 172, Subpart E](https://www.ecfr.gov/current/title-49/subtitle-B/chapter-I/subchapter-C/part-172/subpart-E) via Cornell LII. Each SVG filename identifies its section in Part 172. Use them only for recognition practice.
