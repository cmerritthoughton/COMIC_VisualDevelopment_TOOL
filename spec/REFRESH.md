# Refreshing the Binder from a re-exported script (v0.1)

Scripts grow a few pages at a time (artist-led books are scripted in Panel Foundry and exported as they go). Re-reading the script must bring in new and changed pages **without losing anything people typed**.

## Who owns what

| Owned by the script (replaced on refresh) | Owned by people (kept on refresh) |
|---|---|
| pages: page, spread, notes | pages: setting, when someone typed one |
| panels: everything | series, issues (except `script_file`, `script_read`) |
| appearances with `source = speaker` | elements: all rows, all typed columns |
| | appearances from `tag`, `proposed`, `manual` |
| | prep, people |

## Rules

1. **Element IDs never change.** A speaker in the new script is matched to an existing element by name or any alias (case-insensitive). Only a speaker with no match gets a new ID, numbered after the highest existing one.
2. **Elements are never deleted.** One that no longer appears keeps its row and design status; its frequency becomes 0.
3. **People-added appearances survive** if their panel still exists. If a panel disappeared (for example, two panels merged at layout), the appearance is listed in the refresh report so someone can re-place it.
4. **Pages not yet scripted are not blocked.** A page with no panels reads *Unscripted*. The issue's `page_target` says how many pages the finished issue will have.

## How

```bash
node tools/script-to-binder/script-to-binder.mjs issue-1.fdx --issue 1 --series SER-TBC --out new-csv
python3 binder/refresh_binder.py --binder "Current Binder.xlsx" --csv new-csv --out "Refreshed Binder.xlsx"
```

Download the current Binder from Google Sheets first (File > Download > Microsoft Excel), refresh it, then import the result (File > Import > Replace spreadsheet). In H1 this becomes a menu inside Google Sheets (issue #37).
