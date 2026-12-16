# Script → Binder

Reads a comic script with the shared reader and writes one CSV per Binder table (schema v0.1); `binder/build_binder.py` turns those CSVs into the Series Binder workbook for Google Sheets.

```bash
node tools/script-to-binder/script-to-binder.mjs issue-1.fdx --issue 1 --series SER-TBC \
     --series-title "Two Black Cats" --issue-title "Nuns of Corregidor" --out my-binder/csv
python3 binder/build_binder.py my-binder/csv "my-binder/Nuns Binder.xlsx"
```

Then in Google Sheets: File > Import > Upload > Replace spreadsheet.

**Fills:** series, issue, every page and panel (with words and lettering lines), and each character who speaks, with the panels they speak in. **Leaves for people:** locations, props, vehicles and other elements; design status; preparation; the team. Proposed elements from panel descriptions arrive in H1.

**Layout:** organised the way a comic is made, in five colour-coded stages: **Script** (series, issues, pages, panels), **Breakdown** (elements, appearances, Page Out of Pages), **Design**, **Prep** (prep, people) and **Pages**. Design and Pages fill in with H2-H4. The Dashboard opens with a launcher for the stages, then the next step, status cards, a page strip, *design these first*, and a self-ticking checklist. Every data tab has a status band (rows 1–6) with its own numbers and a *Next* line, headers in row 7, data from row 8.

**Element kinds** are a comic artist's, each with its own colour everywhere it appears: characters, locations, props, vehicles, creatures, atmosphere, hard actions, graphics & signs, effects. The elements tab counts each kind; an empty kind shows amber.

**Page Out of Pages:** elements down the side, comic pages across (spreads as one column), and in each cell the number of panels the element is drawn in on that page. Its first page is red until the design is approved, then green. Rows are sorted by design-by page, so the sheet reads top to bottom as the design schedule.

**Documents (Publish stage):** the Binder lists the 30 documents an agent, publisher, printer or the team will ask for: the pitch package (logline, synopsis, treatment, character designs, sample pages, cover, comps, bios, outline, bible, script sample, query letter, full proposal), agreements (co-creator, work-for-hire, NDA, submission, agency, publishing contract, copyright, trademark), business papers (schedule, invoices, tax forms) and production deliverables (print files, lettering files, solicitation copy, credits and indicia, back-cover copy, ISBN and metadata). Each gets a canonical file name such as `SER-TBC_TREATMENT_v003.pdf`. Confidential documents are tracked by name and location only; the files stay in a private folder.

**Readiness:** a page is Ready when every element appearing on it has `design_status = approved`; otherwise Blocked, with a count of what blocks it.

Keep real scripts and their Binders out of this public repo.
