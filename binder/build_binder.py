#!/usr/bin/env python3
"""Builds the Series Binder workbook from schema-v0.1 CSVs (ADR-001).

    python binder/build_binder.py <csv folder> <out.xlsx>
    python binder/build_binder.py --empty <out.xlsx>      a blank Binder with one example row per tab

Import the .xlsx into Google Sheets (File > Import > Upload > Replace spreadsheet). Formulas,
dropdowns and frozen headers come with it.

Yellow columns are for people to fill in. Grey columns are formulas: never type in them.
"""
import csv, json, sys
from pathlib import Path
from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = json.loads((ROOT / "schema" / "schema-v0.1.json").read_text())
TABLES = SCHEMA["tables"]
SPARE_ROWS = 100  # formula rows ready for new entries

FONT = "Arial"
HEAD = PatternFill("solid", fgColor="1F2A44")
EDIT = PatternFill("solid", fgColor="FFF4C2")
COMPUTED = PatternFill("solid", fgColor="E7E7E7")
WIDTH = {"description": 60, "notes": 50, "name": 22, "title": 28, "setting": 26, "aliases": 22, "signs_off": 26}


def col(table, name):
    names = [c["name"] for c in TABLES[table]["columns"]]
    return get_column_letter(names.index(name) + 1)


def ref(table, name):
    c = col(table, name)
    return f"{table}!${c}:${c}"


# Formulas for computed columns, written per row. {r} is the row; every one is blank on a blank row.
def formulas():
    return {
        ("issues", "pages"): f'=IF($A{{r}}="","",COUNTIF({ref("pages","issue_id")},$A{{r}}))',
        ("issues", "pages_ready"): f'=IF($A{{r}}="","",COUNTIFS({ref("pages","issue_id")},$A{{r}},{ref("pages","ready")},"Ready"))',
        ("pages", "panels"): f'=IF($A{{r}}="","",COUNTIF({ref("panels","page_id")},$A{{r}}))',
        ("pages", "blocking"): f'=IF($A{{r}}="","",COUNTIFS({ref("appearances","page_id")},$A{{r}},{ref("appearances","approved")},"no"))',
        ("pages", "ready"): f'=IF($A{{r}}="","",IF(${col("pages","blocking")}{{r}}=0,"Ready","Blocked"))',
        ("elements", "frequency"): f'=IF($A{{r}}="","",COUNTIF({ref("appearances","element_id")},$A{{r}}))',
        ("appearances", "page_id"): '=IF($A{r}="","",LEFT($A{r},LEN($A{r})-3))',
        ("appearances", "approved"): f'=IF($A{{r}}="","",IF(IFERROR(INDEX({ref("elements","design_status")},MATCH(${col("appearances","element_id")}{{r}},{ref("elements","element_id")},0)),"none")="approved","yes","no"))',
    }


GUIDE = {
    "series": ("The series.", "Everything else hangs off it.", "One row. Add the trim and color now; they decide rendering cost later."),
    "issues": ("One row per issue.", "Shows at a glance how many pages of each issue are ready to draw.", "Filled when a script is read in. Update status as the issue moves."),
    "pages": ("Every page, from the script.", "Ready means every element on the page has an approved design. Blocked means the artist will stall.", "Filled from the script. Fix setting and notes here; never edit ready or blocking."),
    "panels": ("Every panel. panel_id is the same in Panel Foundry.", "Words over 35 crowd a panel; lines tell the letterer the load.", "Filled from the script. Re-read the script after edits rather than typing here."),
    "elements": ("Everything that must be drawn more than once.", "Frequency x how hard it is decides what to design and rehearse first.", "Characters arrive from the script. Add locations, props and vehicles by hand. Set design_status to approved only when the design is signed off."),
    "appearances": ("Which elements appear in which panel.", "This is what makes pages ready or blocked.", "Speakers arrive from the script. Add other elements by panel; mark confirmed yes."),
    "prep": ("What each element needs before it is drawn.", "Research: don't know what it looks like. Design: haven't decided. Construction: don't know how it fits together. Practice: can't draw it reliably yet. A reference folder only fixes the first.", "One row per element per kind of preparation still needed."),
    "people": ("The team.", "Every approval has one owner.", "One row per person. List the gates they sign off."),
}


def build(rows_by_table, out, example=False):
    wb = Workbook()
    start = wb.active
    start.title = "Start Here"
    lines = [
        ("Series Binder", Font(name=FONT, size=16, bold=True)),
        (f"Schema v{SCHEMA['version']} · Comic Visual Development Tool", Font(name=FONT, size=10, italic=True)),
        ("", None),
        ("Yellow columns: you fill these in.  Grey columns: formulas, never type in them.", Font(name=FONT, bold=True)),
        ("IDs are permanent (spec/IDS.md). Rename things freely; never change or reuse an ID.", Font(name=FONT)),
        ("To use in Google Sheets: File > Import > Upload this file > Replace spreadsheet.", Font(name=FONT)),
        ("", None),
    ]
    for text, font in lines:
        start.append([text])
        if font:
            start.cell(row=start.max_row, column=1).font = font
    start.append(["Tab", "What it is", "Why it matters", "How to use it"])
    for c in start[start.max_row]:
        c.font = Font(name=FONT, bold=True, color="FFFFFF")
        c.fill = HEAD
    for table, (what, why, how) in GUIDE.items():
        start.append([table, what, why, how])
        for c in start[start.max_row]:
            c.font = Font(name=FONT)
            c.alignment = Alignment(wrap_text=True, vertical="top")
    for letter, w in zip("ABCD", (14, 38, 48, 58)):
        start.column_dimensions[letter].width = w

    calc = formulas()
    for table, spec in TABLES.items():
        ws = wb.create_sheet(table)
        cols = spec["columns"]
        ws.append([c["name"] for c in cols])
        for i, c in enumerate(cols, 1):
            h = ws.cell(row=1, column=i)
            h.font = Font(name=FONT, bold=True, color="FFFFFF")
            h.fill = HEAD
            tip = c.get("what") or (f"One of: {', '.join(c['values'])}" if c["type"] == "enum" else "")
            if c.get("computed"):
                tip = ("Formula. " + tip).strip()
            if tip:
                h.comment = Comment(tip, "Binder")
            ws.column_dimensions[get_column_letter(i)].width = WIDTH.get(c["name"], max(12, len(c["name"]) + 4))
        data = rows_by_table.get(table, [])
        if example and not data:
            data = [{c["name"]: c.get("example", "") for c in cols}]
        for r_i, row in enumerate(data, 2):
            for c_i, c in enumerate(cols, 1):
                v = row.get(c["name"], "")
                if c["type"] == "integer" and str(v).strip().lstrip("-").isdigit():
                    v = int(v)
                ws.cell(row=r_i, column=c_i, value=None if v == "" else v)
        last = max(len(data) + 1, 1) + SPARE_ROWS
        for c_i, c in enumerate(cols, 1):
            letter = get_column_letter(c_i)
            for r in range(2, last + 1):
                cell = ws.cell(row=r, column=c_i)
                cell.font = Font(name=FONT)
                if c.get("computed"):
                    cell.value = calc[(table, c["name"])].format(r=r)
                    cell.fill = COMPUTED
                elif c.get("required") or c["type"] in ("enum", "text") and c["name"] not in ("scs_ref",):
                    if r > len(data) + 1 or c["name"] not in ("panel_id", "page_id", "issue_id"):
                        cell.fill = EDIT
                if c["name"] in ("description", "notes"):
                    cell.alignment = Alignment(wrap_text=True, vertical="top")
            if c["type"] == "enum" and not c.get("computed"):
                dv = DataValidation(type="list", formula1='"' + ",".join(c["values"]) + '"', allow_blank=True)
                dv.error, dv.errorTitle = f"Choose one of: {', '.join(c['values'])}", "Not a listed choice"
                ws.add_data_validation(dv)
                dv.add(f"{letter}2:{letter}{last}")
        ws.freeze_panes = "B2"
        ws.auto_filter.ref = f"A1:{get_column_letter(len(cols))}{last}"
    wb.save(out)


def read_csvs(folder):
    out = {}
    for table in TABLES:
        p = Path(folder) / f"{table}.csv"
        if p.exists():
            with p.open(newline="", encoding="utf-8") as f:
                out[table] = list(csv.DictReader(f))
    return out


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--empty":
        build({}, sys.argv[2], example=True)
    elif len(sys.argv) == 3:
        build(read_csvs(sys.argv[1]), sys.argv[2])
    else:
        sys.exit(__doc__)
    print(f"Wrote {sys.argv[-1]}")
