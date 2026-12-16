# Comic Visual Development Tool

**Studios buy competence. Small teams have to schedule it.**

A concept art and production pipeline for small comic teams — writer, artist/inker, colorist, letterer — making a long-form series. It adapts the visual development and production methods of feature animation, live-action film and game studios to a four-person, low-budget crew, with room for analog and hybrid workflows.

The method in four words: **Research. Design. Rehearse. Produce.**

## The principle

Anything that blocks later work gets decided early. No dependency blockades: no artist discovers on page 12 that the corn maze was never designed, and no colorist receives pages without color keys.

## Pipeline phases

| Phase | Name | Unblocks |
|---|---|---|
| 00 | Brief — creative and production constraints, roles, sign-off owners | Everything |
| 01 | Breakdown and risk — visual inventory, risk score, four-kinds triage | Research, rehearsal |
| 02 | Research — source, curated, production reference | Visual development |
| 03 | Visual development — world rules, cast, locations, color script | Scripts to artist |
| 04 | Look development and rehearsal — rendering cost per page, automaticity ladder | Pilot |
| 05 | Production resources — bible, modular kits, layout packages, handoff specs | Production |
| 06 | Pilot and pitch — 6–10 timed pages, pitch packet | Schedule, solicitation |
| 07 | Production loop — horizons, buffer, page tracker, weekly review | Shipping |

## Repository layout

| Folder | Contents |
|---|---|
| `research/` | Research briefs and source notes |
| `templates/` | One folder per phase; each template carries a what / why / how teaching block |
| `schema/`, `spec/` | The contract: data schema, ID rules, FDX conventions |
| `binder/` | Google Sheets Series Binder template and Apps Script |
| `packages/script-reader/`, `tools/` | Vendored script reader (from Panel Foundry) and the single-file HTML tools |
| `samples/` | Fictional reference series used to test every tool |
| `docs/` | Architecture and decision records |
| `teaching/` | Explanatory material shared across templates |

## Conventions

- Text lives in Markdown and CSV so every change diffs cleanly. User-facing formats (sheets, PDFs, printable binder pages) are generated from these sources.
- Every template must: answer a named production question; include what / why / how; offer an analog path; state which phase it unblocks.
- Stable IDs for every visual element: `CHR-`, `ENV-`, `PROP-`, `VEH-`, `ANI-`, `ATM-`, `ACT-`, `GFX-`.

See [ROADMAP.md](ROADMAP.md) for milestones.
