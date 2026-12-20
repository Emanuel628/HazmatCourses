# Course engine architecture

Native HTML, CSS and JavaScript, built with Node.js 24.

## Responsibilities

- courses/ground/curriculum.json defines navigation order and stable heading identities.
- ground/ contains authored lesson content and course-specific interactions.
- src/core/storage.js centralizes browser persistence.
- src/core/bookmark.js manages reading position and interactive disclosure state.
- src/core/router.js resolves hash routes and mounts the active article.
- src/components/assessment.js manages assessment grading, feedback and persistence.
- shared/reading.js manages reading preferences and accessible tables.
- server.mjs serves the generated preview and allowlisted media with compression and caching.

## Invariants

Each curriculum route maps to exactly one article. Preserve existing route identities when editing content. Only the active lesson is mounted after initialization. Detached articles retain their initialized controls and state. Optional knowledge checks are independent of instructional completion. Browser records are preview-only, not verified certification.

## Validation

Run npm test and the Playwright browser suite before merging. Keep the offline build functional. Preserve instructional content, references and visual presentation during refactors.

## Known limitations

All lesson markup is still delivered in the initial HTML. True network-level lazy loading, explicit revision-aware progress and authenticated training records are not implemented. Do not describe local preview completion as federal certification.
