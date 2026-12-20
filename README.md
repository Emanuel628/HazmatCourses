# Warehouse hazmat training

The 49 CFR Module 1 preview contains three lessons, optional knowledge checks and a module assessment. Air and sea courses are planned. No enrollment or verified certification is available. Browser storage is local preview state only.

## Development

Use Node.js 24. Run `npm ci`, `npm run build`, then `npm start` and visit http://localhost:3000. Run `npm test` for build and HTTP regression checks. For browser regression, install Python Playwright and Chromium, start the server, and run `python tests/browser.py`. GitHub Actions runs both suites.

Railway builds with `npm run build`, starts with `npm start` and checks `/health`. Generated Course.html and generated/pages/ are build outputs; edit source files instead. Use `npm run build:offline` for the self-contained preview.

## Source organization

- `courses/ground/curriculum.json`: stable route and heading metadata.
- `courses/ground/module-01/`: authored Module 1 lesson HTML.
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
