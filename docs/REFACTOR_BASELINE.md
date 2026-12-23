# Step 1: refactor safety net

Baseline source: pre-refactor (c2a0e90). No application or existing test changes.

Run from repository root with Node 24 and dependencies installed:

- `node scripts/build-baseline.mjs record`: build online and offline twice, require identical hashes, write baseline/build.json.
- `node scripts/build-baseline.mjs compare`: rebuild and compare against the saved manifest; exit nonzero for changed, missing or new files or revision.
- With the server running and Playwright Chromium installed, `python scripts/capture-baseline.py` captures full-page references at 390 and 1280 pixels.

The separate safety-net workflow captures the initial manifest and screenshots as an artifact. Download and retain the initial artifact before subsequent refactors; never replace the baseline merely to make a comparison pass. The initial workflow is a capture, not a comparison against a previously approved manifest. External image availability and browser/font versions may affect screenshots; review visually. Existing regression workflow remains unchanged.

Step 1 is not accepted until the initial artifact and all four regression checks are verified.
