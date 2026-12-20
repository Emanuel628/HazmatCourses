# Warehouse Hazmat Courses

## 49 CFR domestic highway pilot

Download [the pilot ZIP](./49%20CFR%20Warehouse%20Pilot.zip), extract it and open **Course.html** in a browser. All 11 interactive lessons, the 20-question exam and the printable course completion certificate run locally. External regulatory references require internet access.

Use a fictional name for testing. A perfect score opens the print dialog. Save the certificate before closing the tab. Progress and scores are not stored centrally. The answer key is visible in the source.

[Instructor materials](./Instructor.html) include a lesson plan, practical assessments, employer training record and employer certificate. The online certificate documents knowledge course completion only. Employers must verify applicable job duties, materials, site procedures, training and testing before certifying employees. This pilot needs specialist review before commercial use.

## Railway

Connect the main branch at the repository root. Railway reads the build command (`npm run build`), start command (`npm start`) and health check (`/health`) from railway.json. Generate a domain in the service networking settings to open the course at the root URL.

For local preview use Node.js 24, run `npm run build` and then `npm start`. Open http://localhost:3000. The server uses the supplied PORT when available. It serves only the learner course and health endpoint. Public visitors can read the embedded exam answers.

## Development

Run the following from the repository root with Python 3.

- Edit the lesson content in `work/template.html`. Run `python build.py` to embed the warehouse illustration and nine label drawings into `Course.html`.
- For the offline browser test, install Google Chrome and run `python -m pip install playwright pypdf pymupdf` followed by `python work/verify.py`. This regenerates the two PDFs and checks the lessons, exam retake and certificate printing.
- Rebuild the distribution ZIP from the two HTML files and two PDFs after changes.

The monochrome training drawings come from [49 CFR Part 172, Subpart E](https://www.ecfr.gov/current/title-49/subtitle-B/chapter-I/subchapter-C/part-172/subpart-E) via Cornell LII. Each SVG filename identifies its section in Part 172. Use them only for recognition practice.
