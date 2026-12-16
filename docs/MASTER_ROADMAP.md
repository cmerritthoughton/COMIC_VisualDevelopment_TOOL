# Master Roadmap — Comic Visual Development Tool

**Status:** v0.2 · December 16, 2026 · D1–D3 decided (ADR-001, 002, 003)
**Supersedes:** the release table in `ROADMAP.md` (kept as the GitHub milestone index)

---

## North star

**Know what you have to draw before you have to draw it.**

A four-person comic team should never discover on page 12 that the corn maze was never designed, the colorist has no keys, or the letterer has no balloon notes. Studios avoid this by hiring departments. A small team avoids it by scheduling decisions and skills early. This system does that scheduling.

## Constraints that shape everything

| Constraint | Consequence |
|---|---|
| **2–4 hours a week** of build time (~12 hours a month, ~150 a year) | One release at a time. Every release must be worth using alone. Most "tools" start as Sheet tabs, not apps. |
| **First user: Charles's own series** (Two Black Cats, *Nuns of Corregidor*) | Every release is tested on real pages, not a demo. The sample series exists only as a public test fixture. |
| **Panel Foundry stays personal; its script reader is shared** | The reader is extracted into a small shared module. The rest of Panel Foundry is never a dependency. |
| **Analog-first making** | Everything a person must look at while drawing can print. |

---

## The ecosystem: who owns what

Four repos, one rule: **each fact has exactly one owner, and others refer to it by ID.**

| Repo | Owns | Gives this system | Takes from this system |
|---|---|---|---|
| **COMIC_VisualDevelopment_TOOL** (this) | Production facts: what must be drawn, readiness, risk, rehearsal, pages, handoffs, approvals, time | — | — |
| **COMIC_FOUNDRY** (Panel Foundry, private) | Page layout, balloons, lettering exports | The **shared script reader** (`scriptImport` → extracted module) | Panel IDs (`ISS-001-P07-04`) |
| **storycontinuitysystem** (SCS, private) | Story facts over time: characters, relationships, story state, locations, visual continuity, open loops | Element identity and states (costume, damage, age) as they change through the story | Which elements are approved designs; where each first appears on the page |
| **shatterwar-underlay-forge** (private) | Procedural Blender environments for Shatterwar places | Plan views, scout cameras, hidden-line and tonal exports → **location packets** and blockouts | Which places the script needs, and which camera views pages ask for |

### The overlap, settled (ADR-002)

SCS plans its own Final Draft reader (its M11) and a Production State (its M17). Proposed boundary:
- **Story truth lives in SCS.** A character's costume in issue 3 is a story fact.
- **Production truth lives here.** Whether that costume has an approved design, and whether the artist can draw it, are production facts.
- **One script reading, three readers kept identical** by shared conformance fixtures: Panel Foundry (TypeScript), this system (TypeScript, same module), SCS (Python — must pass the same fixtures).
- SCS's rule applies everywhere: *Final Draft identity never becomes canonical identity.*
- **This system issues element IDs now; SCS adopts them** when it ships. No repo blocks another; they exchange files keyed by shared IDs. Test for any field: *true in the story* → SCS; *true about making the book* → here.
- **The script reader's home is Panel Foundry** (extracted, dependency-free); this repo vendors a pinned copy; public conformance fixtures keep every reader, including SCS's Python one, identical (ADR-003).

---

## Horizons

Hours are build hours at the stated pace. Each horizon ends with a **pilot test on *Nuns of Corregidor***.

### H0 · Foundation — Dec 2026 to Jan 2027 (~20 hours) — ✅ done Dec 16, 2026

**Goal:** one script reader, one data contract, one Binder.

| Deliverable | Hours | Notes |
|---|---:|---|
| Merge COMIC_FOUNDRY #297 (Final Draft-native import fixes) | 1 | Review only |
| Extract the reader into `app/scriptReader/` in Panel Foundry, dependency-free; vendor it here with a sync script (ADR-003) | 6 | No behavior change; its 1,167 tests must still pass |
| Conformance fixture set (public synthetic scripts + private Nuns fixtures) | 3 | Run in both repos |
| ADR-001 Sheets as system of record · ADR-002 ecosystem boundaries | 2 | Decisions, not code |
| Schema v0.1, cut to what H1–H2 need (series, issues, pages, panels, elements, appearances, prep, people) | 4 | Smaller than ARCHITECTURE §4; the rest arrives when a release needs it |
| Series Binder v0.1 in Google Sheets, with Nuns entered | 4 | |

**Pilot exit:** the Nuns script imports into the Binder with every page and panel, and Panel Foundry gives the same panel IDs. **Met:** 7 pages, 33 panels, 4 speaking characters; the shared reader guarantees identical panel IDs. Carried to H1: Final Draft tag storage (needs a tagged script) and the Binder's Apps Script menu.

### H1 · Breakdown — Feb to Mar 2027 (~20 hours)

**Goal:** *What will I have to draw, and what isn't ready?* — the single most valuable answer the system gives.

| Deliverable | Hours |
|---|---:|
| Script Breakdown tool: FDX → pages, panels, speakers, plus **proposed elements** mined from panel descriptions (nouns like Grumman Goose, Kaiju, PT boat, plantation house) for a person to confirm | 10 |
| Visual inventory and risk tabs: frequency × proficiency gap, story-critical override, four-kinds triage (research / design / construction / practice) | 5 |
| Readiness rule: a page is ready to draw when every element on it is approved | 3 |
| First teaching blocks: what / why / how on the inventory and risk tabs | 2 |

**Pilot exit:** Nuns issue 1 has a ranked list of what to research, design and rehearse, and every page shows ready or blocked. *If this is all that ever ships, it was worth building.*

### H2 · Visual development — Apr to Jun 2027 (~30 hours)

**Goal:** the artist has what's needed to draw on-model, on paper.

| Deliverable | Hours |
|---|---:|
| Character packet (printable): turnarounds slot, height chart, states, failure-mode page | 6 |
| Location packet (printable): plan, elevations, sightlines, establishing view, lighting states | 6 |
| **Underlay Forge → location packet:** an export contract (plan camera as floor plan, scout views as establishing shots, hidden-line export as underlay), tested on one Shatterwar place, since Forge builds Shatterwar worlds, not Nuns locations | 8 |
| Color script grid and color key log | 5 |
| SCS link (read-only): character states from SCS appear on character packets | 5 — *only if SCS has shipped its entity export; otherwise deferred* |

**Pilot exit:** Merrick, Detroit, the Wasp and the island bay each have a printed packet, and the Nuns arc has a color script. Separately, one Shatterwar place produces a location packet straight from Underlay Forge.

### H3 · Rehearsal and pilot pages — Jul to Sep 2027 (~20 hours)

**Goal:** prove the pipeline's cost in real hours before committing to a schedule.

| Deliverable | Hours |
|---|---:|
| Rehearsal planner tab: automaticity level 0–7 per high-risk element, sessions logged | 5 |
| Rendering cost test sheet | 3 |
| Time log and page tracker (script → thumbs → pencils → inks → scan → flats → color → letters) | 8 |
| Pilot page plan | 4 |

**Pilot exit:** 6–10 finished Nuns pages with real hours per stage, and a measured hours-per-page figure.

### H4 · Production loop — Oct to Dec 2027 (~25 hours)

**Goal:** the team can ship issues without blockades.

| Deliverable | Hours |
|---|---:|
| Handoff specs and Handoff Packet generator (the comic call sheet): per issue, per role | 10 |
| Buffer and solicitation calculator, driven by the time log | 5 |
| Approvals log and weekly review | 5 |
| Layout support package (per sequence) | 5 |

**Pilot exit:** one full Nuns issue moves through the pipeline with handoffs to a colorist and letterer.

### H5 · Share — 2028 (~30 hours)

**Goal:** other creators can use it.

Teaching layer pass, printable binder set, pitch packet builder, public template kit, field test with ASL students and Skool members, and *The Broken Page* series built from what the pilot taught. Public release only after H5's field test.

---

## What is deliberately deferred

- A custom web app or server. Sheets plus single-file tools until real use proves a need.
- Writing back into Final Draft files. Read-only until a pilot shows the need (SCS treats this the same way: its M27 is cancellable).
- Numbers support beyond CSV import and export.
- The full data model in ARCHITECTURE §4. Tables arrive with the release that needs them.

## How the roadmap stays honest

- **Monthly review (15 minutes):** hours spent vs. plan, what the pilot taught, what to cut.
- **Every horizon ends with the pilot test.** If a release doesn't save time on real Nuns pages, the next horizon fixes that before adding anything.
- **The roadmap changes only through dated revisions to this file.**

## Open decisions

| # | Decision | Needed by |
|---|---|---|
| ~~D1~~ | **Decided (ADR-002):** this system issues element IDs; SCS owns story state and adopts the IDs; production facts live here | — |
| ~~D2~~ | **Decided (ADR-003):** reader extracted inside Panel Foundry; vendored here; public conformance fixtures | — |
| ~~D3~~ | **Decided (ADR-003):** SCS keeps its Python reader, held to the same fixtures | — |
| D4 | Which *Nuns* issue and pages are the pilot | H1 |
| D5 | Which Shatterwar place tests the Underlay Forge export, and whether Shatterwar becomes a second pilot series | H2 |
| D6 | Whether a non-procedural blockout path (pencil plan, cardboard, SketchUp) is needed for Nuns locations, since Forge does not cover them | H2 |
