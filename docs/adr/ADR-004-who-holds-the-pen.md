# ADR-004 · Who holds the pen: the script's canonical tool, per issue

**Status:** Accepted · Dec 16, 2026

## Decision

1. **Each issue has one tool that holds the pen.** Artist-led issues (pages first, script backfilled, as Charles works): **Panel Foundry** is canonical. Writer-led issues (full script first): **Final Draft** is canonical.
2. **The `.fdx` export is the hub.** The Binder, Story Continuity System, editors and letterers read the exported `.fdx`, whichever tool wrote it. Panel Foundry's export is already one of the reader's conformance fixtures.
3. **Layout facts come from Panel Foundry in both cases.** The artist's layout decides the real panel count; the Binder learns it from Panel Foundry, not from the script (planned: Panel Foundry → Binder page status).
4. **Scripts arrive a few pages at a time.** Re-reading refreshes what the script owns and keeps what people typed (spec/REFRESH.md). Pages not yet scripted read *Unscripted*, never *Blocked*.

## Why

- Comics are made both ways: the cartoonist's pages-first method (close to the Marvel method) and the writer's full script. A small-team system meets both, sometimes in one series.
- One pen-holder per issue prevents two people editing one script in two tools.
- Final Draft's format is what writers, editors, letterers and publishers exchange; making a private app's project file the hub would make every tool depend on it (ADR-002).
- Working a few pages at a time is normal for artist-led books; a Binder that forgot people's work on each refresh would not be used.
