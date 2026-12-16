# ID and file-naming standard (v0.1)

**The test:** anyone on the team finds an approved design in 15 seconds, by ID, in the Binder, the bible binder on the shelf, or a folder.

## Rules

1. **IDs are permanent.** Once issued, an ID never changes or gets reused, even if the element is renamed or cut. Names can change; IDs cannot.
2. **This system issues element IDs** (ADR-002). Story Continuity System adopts them later through its `scs_ref` link. Final Draft, Panel Foundry and Underlay Forge identities are never canonical.
3. **IDs are numbered in order of first appearance** when a script is first read, then in order of creation.
4. **Uppercase, hyphenated, zero-padded**, so they sort correctly as text and print legibly on a label.

## Formats

| Thing | Format | Example |
|---|---|---|
| Series | `SER-` + short code | `SER-TBC` |
| Issue | `ISS-` + 3 digits | `ISS-001` |
| Page | issue + `-P` + 2 digits (3 past page 99) | `ISS-001-P07` |
| Panel | page + `-` + 2 digits | `ISS-001-P07-04` |
| Character | `CHR-` + 3 digits | `CHR-001` |
| Environment / location | `ENV-` | `ENV-004` |
| Prop | `PROP-` | `PROP-012` |
| Vehicle | `VEH-` | `VEH-001` |
| Animal | `ANI-` | `ANI-002` |
| Atmosphere (weather, fog, smoke) | `ATM-` | `ATM-003` |
| Difficult action (riding, swimming) | `ACT-` | `ACT-001` |
| Graphic (signage, maps, symbols) | `GFX-` | `GFX-005` |
| Effect (magic, explosions) | `FX-` | `FX-001` |
| Person | `PPL-` + 2 digits | `PPL-01` |

A spread (`PAGE 2-3`) takes its first page: panels are `ISS-001-P02-01`; the page row records `spread_to = 3`.

## File names

`{ID}_{ShortName}_{Kind}_v{###}.{ext}`, letters, digits, hyphens and underscores only.

| File | Meaning |
|---|---|
| `CHR-001_Merrick_Turnaround_v003.pdf` | Third version of Merrick's turnaround |
| `ENV-004_IslandBay_Plan_v002.pdf` | Second version of the bay's plan |
| `ENV-004_IslandBay_REF_012.jpg` | Reference photo 12 for the bay |
| `ISS-001-P07_Inks_v002.tif` | Page 7 inks, second scan |

### Documents (pitch, legal, business, production)

The Binder's documents tab generates each name; save the file under exactly that name.

| File | Meaning |
|---|---|
| `SER-TBC_TREATMENT_v003.pdf` | Third version of the series treatment |
| `SER-TBC_CONTRACT_v001.pdf` | The publishing contract (kept in a private folder; the Binder only names it) |
| `SER-TBC_ISS-001_PRINTFILES_v002.pdf` | Issue 1 print files, second delivery |

Type codes (`TREATMENT`, `SYNOPSIS`, `CONTRACT`…) are listed in `schema/schema-v0.1.json` under `document_types`.

**Approval lives in the Binder, never in a file name.** No `FINAL`, no `useTHISone`.

## Analog

Physical sheets carry the same ID in the top-right corner, and the bible binder is tabbed by prefix (`CHR`, `ENV`, `PROP`…) in ID order. The flat-file drawer for an element is noted in its Binder row.
