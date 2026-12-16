# Script → Binder

Reads a comic script with the shared reader and writes one CSV per Binder table (schema v0.1); `binder/build_binder.py` turns those CSVs into the Series Binder workbook for Google Sheets.

```bash
node tools/script-to-binder/script-to-binder.mjs issue-1.fdx --issue 1 --series SER-TBC \
     --series-title "Two Black Cats" --issue-title "Nuns of Corregidor" --out my-binder/csv
python3 binder/build_binder.py my-binder/csv "my-binder/Nuns Binder.xlsx"
```

Then in Google Sheets: File > Import > Upload > Replace spreadsheet.

**Fills:** series, issue, every page and panel (with words and lettering lines), and each character who speaks, with the panels they speak in. **Leaves for people:** locations, props, vehicles and other elements; design status; preparation; the team. Proposed elements from panel descriptions arrive in H1.

**Layout:** a Dashboard tab first (next step, status cards, page strip, *design these first*, a self-ticking getting-started checklist). Every data tab has a status band in rows 1–6 (its own numbers and a *Next* line written from the data), headers in row 7, data from row 8.

**Readiness:** a page is Ready when every element appearing on it has `design_status = approved`; otherwise Blocked, with a count of what blocks it.

Keep real scripts and their Binders out of this public repo.
