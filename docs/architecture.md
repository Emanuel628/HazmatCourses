# Course engine architecture

Native HTML, CSS and JavaScript, built with Node.js 24.

## Responsibilities

- courses/ground/curriculum.json defines navigation order and stable heading identities.
- courses/ground/module-01/ contains authored lesson content; ground/ contains course-specific interactions and styles.
- src/core/storage.js centralizes browser persistence.
- src/core/bookmark.js manages reading position and interactive disclosure state.
- src/core/router.js resolves hash routes and mounts the active article.
- src/components/assessment.js manages assessment grading, feedback and persistence.
- shared/reading.js manages reading preferences and accessible tables.
- server.mjs serves the generated preview and allowlisted media with compression and caching.

## Invariants

Each curriculum route maps to exactly one article. Preserve existing route identities when editing content. Hosted lessons are fetched individually on demand from revision-specific allowlisted URLs. Only the active lesson is mounted. Offline builds use inert templates. Detached articles retain their initialized controls and state. Optional knowledge checks are independent of instructional completion. Browser records are preview-only, not verified certification.

## Validation

Run npm test and the Playwright browser suite before merging. Keep the offline build functional. Preserve instructional content, references and visual presentation during refactors.

## Known limitations

Progress, bookmarks, practice and assessments are scoped to a hash of authored content. Authenticated training records are not implemented. Do not describe local preview completion as federal certification.
