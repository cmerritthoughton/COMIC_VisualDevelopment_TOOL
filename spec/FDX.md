# FDX Compatibility Spec (v0.2)

Status: public sources plus two real files — Final Draft's Image Comics Graphic Novel template and a working script (Two Black Cats, "Nuns of Corregidor" v005). Reference parser: `packages/core/fdx.js`. Items marked **VERIFY** must be confirmed against real `.fdx` files saved from Final Draft 13's Graphic Novel templates and against Panel Foundry's parser before v1.0.

## 1. What Final Draft offers integrators

- **No public API or SDK.** Integration is through the file format alone.
- **The `.fdx` file is open XML** (Final Draft 8, 2009, onward). Final Draft describes it as an open, text-based format, and many third-party tools read and write it.
- Signature: `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>` then `<FinalDraft DocumentType="Script" Template="No" Version="…">`.
- Comic templates (FD 12 and 13): Dark Horse Graphic Novel, Graphic Novel, Image Comics Graphic Novel, Plot Outline.
- Tags mode tracks elements across a script and produces reports. Third-party tools that round-trip tags refer to the structure as `TagData`.

**Consequence:** compatibility = disciplined XML parsing plus a written convention for how comic scripts use Final Draft elements. No tool in this system calls Final Draft; every tool reads the file.

## 2. Document structure (from public parsers)

```
FinalDraft  @DocumentType @Template @Version
├─ Content
│  └─ Paragraph  @Type @Number @StartsNewPage …
│     ├─ SceneProperties  @Length @Page @Title
│     ├─ DynamicLabel     @Type
│     └─ Text  @Style @Font @Size @Color @RevisionID …   (text; may repeat for style runs)
├─ TitlePage
├─ ElementSettings  @Type        ← defines every paragraph Type the template uses
├─ HeaderAndFooter, PageLayout, SmartType, Revisions, ScriptNoteDefinitions,
│  MoresAndContinueds, Macros, Cast, SceneNumberOptions …
└─ TagData                        ← VERIFY exact children and ID linkage
```

Rules derived from this:
1. **A paragraph's text is the concatenation of all its `Text` children.** Style runs split text into several `Text` nodes.
2. **`ElementSettings` is the authoritative list of paragraph types** for a given file. The parser reads it first and never hard-codes type names beyond the mapping table below.
3. **`SmartType/Characters`** is a free, writer-maintained cast list: use it to seed `CHR-` element candidates.
4. **Unknown elements are preserved, never dropped.**

## 3. Comic convention mapping

Paragraph `Type` strings in the comic templates are **VERIFY**. The mapping is held in one table (`spec/fdx-type-map.csv`) so that confirming them changes data, not code.

| System concept | Expected FDX source | Notes |
|---|---|---|
| Page | Page-level paragraph type (e.g. "Page") or Scene Heading used as page | VERIFY per template |
| Panel | Panel paragraph type (e.g. "Panel") | Panel numbers restart each page |
| Panel description | Action / Description | Element mentions mined here |
| Character speaking | Character | Maps to `CHR-` |
| Balloon text | Dialogue | Counted for lettering load |
| Caption | Caption type or Character = "CAPTION" | VERIFY |
| SFX | SFX type or Character = "SFX" | Maps to `GFX-`/lettering |
| Issue | One `.fdx` per issue; issue number from TitlePage or filename | Convention, not FDX |

**Panel identity:** `ISS-{issue:03}-P{page:02}-{panel:02}`, derived by counting Page and Panel paragraphs in order. Panel Foundry must produce the same ID from the same file. This is the whole interface contract between the tools.

## 4. Tags → element categories

Final Draft's standard production categories (as reproduced by FDX-compatible tools) map to our prefixes:

| FD category | Prefix |
|---|---|
| Cast, Extras | `CHR-` |
| Props, Set Dressing | `PROP-` |
| Vehicles | `VEH-` |
| Animals | `ANI-` |
| Costumes, Makeup/Hair | `element_states` of the character |
| Special Effects, VFX | `FX-` |
| Greenery | `ENV-` (vegetation) or `ATM-` |
| Locations (SmartType) | `ENV-` |
| Custom categories | Writers may add `ATM` (weather/atmosphere) and `ACT` (difficult actions) as custom categories |

Untagged scripts still work: the breakdown tool proposes candidates from Character cues, SmartType lists and capitalized nouns; a person confirms.

## 5. Read/write policy

| Phase | Behavior |
|---|---|
| v0.x | **Read-only.** Tools import `.fdx`; nothing writes back. Zero risk to the writer's file. |
| v1.x | Optional write-back of tags only, using a preserve-everything round trip: parse to a DOM, change only `TagData`, serialize. Diff test: an untouched file must round-trip byte-identical in content. |

## 6. Fallback format

Fountain (plain-text screenplay markup) is supported as a secondary input for writers without Final Draft, using the same paragraph-type mapping.

## 7. Test fixtures required

- One `.fdx` saved from each comic template (Graphic Novel, Image Comics Graphic Novel, Dark Horse Graphic Novel), with at least two pages, three panels each, a caption, an SFX and dialogue.
- One tagged file using at least four categories plus one custom category.
- One file Panel Foundry already parses correctly.

## 8. Parser requirements (packages/core)

- Pure browser JavaScript (`DOMParser`), no dependencies, so it runs inside any single-file HTML tool.
- Returns: pages → panels → paragraphs, with derived panel IDs; character list; tag list with category and occurrences; warnings for unknown types.
- Never throws on unknown structure; reports it.
- Same parser shared by Panel Foundry and every tool in this system.


## 9. Verified findings (v0.2)

From the two files:

1. **Element types.** Comic templates declare `Page`, `Panel` and `SFX` alongside the screenplay types. Writers use `Page`, `Panel`, `Action`, `Character`, `Dialogue`, `Parenthetical`. The `SFX` element is declared but unused: **captions and SFX are written as Character cues** (`CAPTION 1:`, `SFX 1:`, `Sfx:`).
2. **Page headings vary:** `Page 1`, `PAGE 2-3` (a spread), `PAGE 4:`, `PAGE 1:  Two Panels`, `PAGE 7: Introduction to deBakker…`. Parsed as start/end page plus an optional note. A spread takes its first page number for panel IDs (`ISS-001-P02-01`) and carries `spread: true`.
3. **Panel headings vary:** `PANEL 1:`, `Panel one (up to 9 per page):`, `Panel Three:`, `PANEL 1: IN THE JUNGLE, WITH MERRICK…`. Number words one–fifteen are accepted; text after the colon becomes the start of the panel description.
4. **Cues carry lettering data.** Case is inconsistent (`Merrick:`, `MeRRICK:`, `DETROIT: `) and the Character style displays all caps, so speaker names are normalized to uppercase with the colon removed. Modifiers in parentheses — `(OP)`, `(off panel)`, `(weak)`, `(WHISPER)`, `(THOUGHT)` — become balloon modifiers for the letterer. Text after the colon on a cue line (`CAPTION 1: 15 hours ago…`) is the balloon text.
5. **Page notes.** Action lines between a Page and its first Panel are notes, not a panel.
6. **Leftover template text.** Template instructions survive below the real script. Rule: a Page paragraph that doesn't parse, or a page number that goes backwards, starts skipping until the next valid, increasing Page. Reported as a warning.
7. **Tags.** Both files carry `TagData/TagCategories` (29 categories, each with a UUID `Id`, `Name`, `Number`, `Color`). Neither file has tagged text, so how tag *occurrences* are stored is still **VERIFY** — needs one script with tags applied in Final Draft. Text runs carry `TagNumber="0"` when untagged, which is the likely link.
8. **Final Draft 13 category names** differ from the generic list in section 4: `Cast Members`, `Background Actors`, `Wardrobe`, `Visual Effects`, `Mechanical Effects`, `Art Department`, `Location`, `Camera`, `Sequence`, `Synopsis` and others. Section 4's mapping applies by these names.
9. **Writer errors the parser reports, never fixes:** a Panel heading typed as a Character (`PANEL 4:`), dialogue typed as a Parenthetical, dialogue with no cue, panel numbers that skip, more than 35 words in a panel (the template's own guidance).

Results on the Nuns script: 8 pages (one spread), 37 panels, speakers DETROIT, MERRICK, DEBAKKER, ASSASSIN, five warnings, all real.

## 10. Panel Foundry alignment

**Decision: Panel Foundry's script reader is the reference implementation.** `COMIC_FOUNDRY/app/scriptImport.ts` (`readScriptFile` → `readScriptParagraphs` → `importCue`) is far more complete than `packages/core/fdx.js`: chapters, settings, balloon styles, languages, joins, Fountain and plain text, and a merge that keeps placed balloons. `fdx.js` is kept only as an interim reader and test oracle until the shared reader is extracted.

### Conformance run (Panel Foundry b5e71b6, Dec 16 2026)

Run against Nuns v005 and the Image Comics template. Five defects on Final Draft-native scripts:

| # | Input | Panel Foundry result | Correct |
|---|---|---|---|
| 1 | `DETROIT:`, `Merrick:`, `MeRRICK:` | Three speakers, colon kept | One speaker, `MERRICK` / `DETROIT` |
| 2 | `SFX:`, `Sfx:`, `SFX 1:` | Speech balloon spoken by "SFX:" | Sound effect |
| 3 | `CAPTION 1: 15 hours ago…`, `SFX 1: Thunk (…)` | Inline words lost or read as a speaker name | Caption/SFX carrying that text |
| 4 | `CHARACTER 3: (off panel)` | Modifier kept inside the speaker name | Speaker `CHARACTER 3`, modifier `OFF PANEL` |
| 5 | Template instructions after the last page, ending in a second `Page 2` | Become page 9, and the stray `Page 2` merges its lines into the real page 2 | Skipped with a warning; page numbers must increase |

Also: `PANEL 4:` typed as a Character becomes a speech line (should be read as a panel, with a warning).

### Plan
1. Fix the five defects in Panel Foundry's `importCue` / `readScriptParagraphs`, with Nuns-style and template fixtures added to its tests.
2. Extract the reader (headings, cues, paragraphs → pages) into a dependency-free module both repos use, so there is one parser.
3. Conformance test in both repos: the same fixtures must give the same pages, panel numbers and line kinds/speakers.
4. Panel IDs in this system: `ISS-{issue}-P{page}-{panel}`, from Panel Foundry's page number and panel string.

## Sources

- Format signature and XML basis: The National Archives (PRONOM fmt/1845)
- "Open file format" statement: Cast & Crew interview with Final Draft SVP Joe Jarvis
- Comic templates: Final Draft knowledge base, "Can I use Final Draft to write a graphic novel or a comic book?"
- Tags mode: Final Draft blog, tagging for writers
- Element structure: rsdoiel/fdx (Go package, fdx.go)
- TagData compatibility and category list: OpenDraft user manual, Tags & Entities
