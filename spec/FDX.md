# FDX Compatibility Spec (v0.1 draft)

Status: built from public sources. Items marked **VERIFY** must be confirmed against real `.fdx` files saved from Final Draft 13's Graphic Novel templates and against Panel Foundry's parser before v1.0.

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

## Sources

- Format signature and XML basis: The National Archives (PRONOM fmt/1845)
- "Open file format" statement: Cast & Crew interview with Final Draft SVP Joe Jarvis
- Comic templates: Final Draft knowledge base, "Can I use Final Draft to write a graphic novel or a comic book?"
- Tags mode: Final Draft blog, tagging for writers
- Element structure: rsdoiel/fdx (Go package, fdx.go)
- TagData compatibility and category list: OpenDraft user manual, Tags & Entities
