# Warehouse hazmat training

See the [16-module lesson plan](LESSON_PLAN.md) and [course authoring rules for Codex](AGENTS.md). These supersede the preliminary progression proposal in DESIGN.md.

Open **Course.html** and select **Start 49 CFR training** or use the hosted site at `/#ground`. The 54-lesson ground course is an open pilot. Enter a unique learner name to save locally or choose unrestricted review. Use a private browser profile. Learner names, notes, answers and results stay in browser storage and are accessible to others using that profile. Names provide no authentication. There is no central gradebook. Exam keys are bundled in the page. Air and sea remain planned. Set CONTACT_EMAIL at build time to publish an email link.

The pilot uses excerpts from the [electronic Code of Federal Regulations](https://www.ecfr.gov/current/title-49), Title 49, Parts 171, 172, 173, 177 and 178 as displayed through December 17, 2026. Excerpts are partial. Check the full linked sections and effective dates. Obtain qualified review and pilot with new learners before commercial use. Course completion alone cannot establish employer certification. The 12-hour duration is a planning estimate.

Lesson content is in ground/book.json, exercises in ground/practice.txt and exam questions in ground/final.txt. Each exam row starts with the zero-based index of the relevant lesson. Run `python work/test_ground.py` after building to exercise the course and print flow.

Railway builds with `npm run build`, starts with `npm start` and checks `/health`. For local preview use Node.js 24 and open http://localhost:3000. Run `npm run test:accessibility` with npm dependencies, Python Playwright and Chrome installed.

Shared reading controls, scoring rules and reference media remain available for future development.

Color illustrations come from [U.S. DOT Chart 17](https://www.oregon.gov/odot/MCT/Roadside_Inspector_Documents/DOT-Hazmat-Chart17.pdf). The photos [Ferric chloride Tanker](https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker.jpg) and [Ferric chloride Tanker 2](https://commons.wikimedia.org/wiki/File:Ferric_chloride_Tanker_2.jpg) by Epolk are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
