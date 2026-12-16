# Script reader (vendored)

Panel Foundry's script reader, copied here unchanged so every tool in this system reads a script exactly as Panel Foundry does (ADR-003). It reads Final Draft (`.fdx`), Fountain and plain-text comic scripts into pages, panels, notes and lettering lines.

**Do not edit `src/` or `dist/`.** Change the reader in Panel Foundry (`app/scriptReader.ts`), then re-sync.

## Use it in a tool

`dist/script-reader.js` is one plain ES module with no dependencies. Inline it in a single-file HTML tool, or import it:

```js
import { readScriptFile } from "./script-reader.js";
const script = readScriptFile("issue-1.fdx", fileText); // { format, pages: [{ page, notes, panels: [{ panel, notes, lines }] }], warnings }
```

Panel IDs in this system: `ISS-{issue:3}-P{page:2}-{panel:2}`, from `page` and `panel`.

## Keep it in step with Panel Foundry

| Command | What it does |
|---|---|
| `node sync.mjs <COMIC_FOUNDRY path> [ref]` | Copies the reader at that commit, runs every fixture against it, and vendors it only if all pass. Records the commit in `VENDOR.json`. |
| `node sync.mjs --check <COMIC_FOUNDRY path> [ref]` | Reports whether the vendored copy still matches. Exit 1 on drift. |
| `npm test` | Runs the vendored reader against the public fixtures. Also runs on every push (GitHub Actions). |
| `node test/fixtures.mjs --private <folder>` | Also checks scripts kept out of git, such as real issues; their expected JSON sits beside them as `<name>.expected.json`. |
| `node test/fixtures.mjs --update` | Rewrites expected JSON. Only for an intended reading change; review the diff. |

## Fixtures

`fixtures/` holds synthetic scripts only, never real work:

- `fd-comic-template.fdx`: written the way Final Draft's comic templates are used (Page/Panel elements, `NAME:` cues in any case, numbered captions and SFX with words on the cue line, a panel typed as a cue, a spread, template instructions below the script).
- `fd-standard-elements.fdx`: Panel Foundry's own export style (Scene Heading pages, Shot panels, New Act chapter, styled dialogue).
- `plain-full-script.txt`: a full script in plain text with numbered lettering lines.
- `fountain-comic.fountain`: Fountain with forced and parenthetical cues.

Any change to how scripts are read starts with a new or changed fixture.
