# Roadmap

**The master roadmap is [docs/MASTER_ROADMAP.md](docs/MASTER_ROADMAP.md)** — horizons, ecosystem boundaries, hours, pilot tests and open decisions. This file indexes the GitHub milestones.

Development follows releases; the pipeline phases (00–07) are labels. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full plan.

| Release | Name | Unlocks |
|---|---|---|
| R0 | Research round two | Spec |
| R1 | Spine: schema, ID and FDX spec, sample series, Binder template, core package | All tools |
| R2 | Breakdown: Script Breakdown tool, Risk Board, readiness rule | Preproduction |
| R3 | Visual development: element packets, Color Script Board, bible | Scripts to artist |
| R4 | Rehearsal: Rehearsal Planner, rendering cost test, pilot time log | Pilot |
| R5 | Production: Page Tracker, Handoff Packets, approvals, Buffer Calculator | Shipping |
| R6 | Pitch and teaching: Pitch Packet Builder, teaching pass, printable binder | Public release |
| R7 | Field test → 1.0 | 1.0 |

Platform decision: Google Sheets is the Series Binder (system of record); Final Draft `.fdx` is the script source; tools are single-file HTML apps that read and write schema-valid data.
