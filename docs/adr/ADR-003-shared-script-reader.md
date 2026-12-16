# ADR-003 · One script reader, kept identical by shared fixtures

**Status:** Accepted · Dec 16, 2026 (product decision, delegated by Charles)

## Decision

1. **Canonical home: Panel Foundry.** The reader is extracted from `app/scriptImport.ts` into a dependency-free module inside COMIC_FOUNDRY (`app/scriptReader/`), with no imports from the rest of the app.
2. **This repo vendors a pinned copy** at `packages/script-reader/`, with the source commit and version in a header, refreshed by a sync script. No package registry, no build step, no runtime dependency on a private repo.
3. **Conformance fixtures live in this public repo** (`packages/script-reader/fixtures/`): synthetic scripts plus expected output as JSON. Private fixtures (Nuns) stay out of git and run locally.
4. **Every reader must pass the fixtures:** Panel Foundry's, the vendored copy here, and SCS's Python reader when it exists. SCS keeps its own Python reader (it is a Python app); the fixtures make it agree.
5. `packages/core/fdx.js` is retired once the vendored reader lands.

## Why

- **Useful:** the reader that works best is the one used daily. Panel Foundry's is the most complete and is tested by 1,167 tests; moving its home elsewhere would separate it from the place it gets exercised and fixed.
- **Robust:** a third repo, or a published package, adds overhead a 2–4-hour week cannot carry. Vendoring keeps every tool self-contained and working offline as a single HTML file.
- **Resilient:** drift is caught by fixtures, not by memory. If a fix lands in Panel Foundry and the copy here falls behind, the conformance test fails in this repo.
- **Private stays private:** Panel Foundry remains a private app; only the reader is shared, as Charles chose.

## Consequences

- H0 tasks: extract the module (no behavior change), write the fixture runner, vendor and sync script.
- Any change to reading behavior starts with a new fixture.
