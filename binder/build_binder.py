#!/usr/bin/env python3
"""Builds the Series Binder workbook from schema-v0.1 CSVs (ADR-001).

    python binder/build_binder.py <csv folder> <out.xlsx>
    python binder/build_binder.py --empty <out.xlsx>      a blank Binder with one example row per tab

Import the .xlsx into Google Sheets (File > Import > Upload > Replace spreadsheet). Formulas,
dropdowns and frozen headers come with it.

Coloured headers are columns people fill in. Dark slate headers are formulas: never type in them.
"""
import csv, json, sys
from pathlib import Path
from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.formatting.rule import CellIsRule, DataBarRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = json.loads((ROOT / "schema" / "schema-v0.1.json").read_text())
TABLES = SCHEMA["tables"]
SPARE_ROWS = 100  # formula rows ready for new entries

# ---- Design system ----
# A quiet canvas so status colour carries meaning: slate ink, white rows with hairline rules,
# one accent per tab group, and colour reserved for state (ready, blocked, approved).
FONT = "Arial"
INK, MUTED, RULE, CANVAS = "1E293B", "64748B", "E2E8F0", "F8FAFC"
GROUPS = {  # tab group: (accent, light tint)
    "story": ("2563EB", "EFF6FF"),       # series, issues, pages, panels
    "elements": ("7C3AED", "F5F3FF"),    # elements, appearances, prep
    "team": ("0D9488", "F0FDFA"),        # people
}
GROUP_OF = {"series": "story", "issues": "story", "pages": "story", "panels": "story",
            "elements": "elements", "appearances": "elements", "prep": "elements", "people": "team"}
# State colours: (fill, text)
STATE = {
    "good": ("DCFCE7", "166534"), "bad": ("FEE2E2", "991B1B"), "warn": ("FEF3C7", "92400E"),
    "info": ("DBEAFE", "1E40AF"), "idle": ("F1F5F9", "475569"),
}
STATE_OF_VALUE = {  # column: {value: state}
    "ready": {"Ready": "good", "Blocked": "bad"},
    "design_status": {"approved": "good", "designing": "info", "researching": "warn", "none": "idle"},
    "status": {"done": "good", "doing": "info", "to do": "idle", "shipped": "good", "lettering": "info",
               "production": "info", "preproduction": "warn", "breakdown": "warn", "writing": "idle"},
    "confirmed": {"yes": "good", "no": "warn"},
    "approved": {"yes": "good", "no": "bad"},
    "story_critical": {"yes": "bad"},
    "source": {"proposed": "warn", "speaker": "idle", "tag": "idle", "manual": "idle"},
}
WIDTH = {"description": 64, "notes": 48, "name": 22, "title": 28, "setting": 26, "aliases": 22, "signs_off": 26,
         "script_file": 34, "contact": 28, "panel_id": 17, "page_id": 14, "element_id": 12, "issue_id": 11}
fill = lambda hex_: PatternFill("solid", fgColor=hex_)
HAIRLINE = Border(bottom=Side(style="thin", color=RULE))

def col(table, name):
    names = [c["name"] for c in TABLES[table]["columns"]]
    return get_column_letter(names.index(name) + 1)


ROWS = 5000  # lookups run from row 2 so a header (e.g. "ready") is never counted as a value


def ref(table, name):
    c = col(table, name)
    return f"{table}!${c}$2:${c}${ROWS}"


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
    dashboard(start)
    calc = formulas()
    for table, spec in TABLES.items():
        accent, tint = GROUPS[GROUP_OF[table]]
        ws = wb.create_sheet(table)
        ws.sheet_properties.tabColor = accent
        ws.sheet_view.showGridLines = False
        cols = spec["columns"]
        ws.append([c["name"] for c in cols])
        ws.row_dimensions[1].height = 30
        for i, c in enumerate(cols, 1):
            h = ws.cell(row=1, column=i)
            computed = c.get("computed")
            # Typed columns: accent header. Formula columns: slate header with a function mark in the comment.
            h.fill = fill(INK if computed else accent)
            h.font = Font(name=FONT, bold=True, color="FFFFFF", size=10)
            h.alignment = Alignment(vertical="center", horizontal="left", indent=1)
            tip = c.get("what") or (f"One of: {', '.join(c['values'])}" if c["type"] == "enum" else "")
            tip = (("FORMULA, do not type here. " if computed else "TYPE HERE. ") + tip).strip()
            h.comment = Comment(tip, "Binder")
            ws.column_dimensions[get_column_letter(i)].width = WIDTH.get(c["name"], max(12, len(c["name"]) + 5))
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
            wrap = c["name"] in ("description", "notes", "setting", "title")
            for r in range(2, last + 1):
                cell = ws.cell(row=r, column=c_i)
                cell.border = HAIRLINE
                cell.alignment = Alignment(vertical="top", wrap_text=wrap, indent=1 if c_i == 1 else 0,
                                           horizontal="center" if c["type"] in ("integer", "enum") and not wrap else None)
                if c.get("computed"):
                    cell.value = calc[(table, c["name"])].format(r=r)
                    cell.fill = fill(CANVAS)
                    cell.font = Font(name=FONT, size=10, color=MUTED, italic=True)
                elif c["type"] == "id" or c_i == 1:
                    cell.font = Font(name=FONT, size=10, bold=True, color=INK)
                else:
                    cell.font = Font(name=FONT, size=10, color=INK)
                if c["type"] == "date":
                    cell.number_format = "mmm d, yyyy"
            rng = f"{letter}2:{letter}{last}"
            if c["type"] == "enum" and not c.get("computed"):
                dv = DataValidation(type="list", formula1='"' + ",".join(c["values"]) + '"', allow_blank=True)
                dv.error, dv.errorTitle = f"Choose one of: {', '.join(c['values'])}", "Not a listed choice"
                ws.add_data_validation(dv)
                dv.add(rng)
            for value, state in STATE_OF_VALUE.get(c["name"], {}).items():
                bg, fg = STATE[state]
                ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{value}"'],
                                              fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
            if c["name"] in ("frequency", "panels"):
                ws.conditional_formatting.add(rng, DataBarRule(start_type="num", start_value=0, end_type="max", color=accent))
            if c["name"] == "words":  # over 35 words crowds a panel
                bg, fg = STATE["bad"]
                ws.conditional_formatting.add(rng, CellIsRule(operator="greaterThan", formula=["35"], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
            if c["name"] == "blocking":
                bg, fg = STATE["bad"]
                ws.conditional_formatting.add(rng, CellIsRule(operator="greaterThan", formula=["0"], font=Font(name=FONT, color=fg, bold=True)))
        # Whole-row tint for a blocked page, so it reads across the sheet.
        if table == "pages":
            ready_col = col("pages", "ready")
            ws.conditional_formatting.add(f"A2:{get_column_letter(len(cols))}{last}",
                                          FormulaRule(formula=[f'${ready_col}2="Blocked"'], fill=fill("FFF7F7")))
        ws.freeze_panes = "B2"
        ws.auto_filter.ref = f"A1:{get_column_letter(len(cols))}{last}"
        ws.page_setup.orientation = "landscape"
        ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.print_title_rows = "1:1"
        ws.print_area = f"A1:{get_column_letter(len(cols))}{max(len(data) + 1, 2)}"  # data rows only, not the spare formula rows
        ws.oddHeader.center.text = f"&\"Arial,Bold\"{table.upper()}"
        ws.oddFooter.right.text = "Page &P of &N"
    wb.save(out)


def dashboard(ws):
    """Start Here: a status board on top, then the legend, then what / why / how for every tab."""
    ws.sheet_view.showGridLines = False
    ws.sheet_properties.tabColor = INK
    for letter, w in zip("ABCDEFGHI", (3, 20, 2, 26, 2, 30, 2, 36, 3)):
        ws.column_dimensions[letter].width = w
    ws.merge_cells("B2:H2")
    ws["B2"] = "Series Binder"
    ws["B2"].font = Font(name=FONT, size=22, bold=True, color=INK)
    ws.merge_cells("B3:H3")
    ws["B3"] = f"Know what you have to draw before you have to draw it.  ·  schema v{SCHEMA['version']}"
    ws["B3"].font = Font(name=FONT, size=10, italic=True, color=MUTED)

    pages = f'(COUNTA(pages!$A:$A)-1)'
    cards = [  # (label, formula, number format, state)
        ("PAGES READY", f'=IF({pages}<=0,0,COUNTIF({ref("pages","ready")},"Ready")/{pages})', "0%", "good"),
        ("PAGES BLOCKED", f'=COUNTIF({ref("pages","ready")},"Blocked")', "0", "bad"),
        ("DESIGNS APPROVED", f'=COUNTIF({ref("elements","design_status")},"approved")&" of "&(COUNTA(elements!$A:$A)-1)', "@", "info"),
        ("CROWDED PANELS", f'=COUNTIF({ref("panels","words")},">35")', "0", "warn"),
    ]
    for i, (label, formula, fmt, state) in enumerate(cards):
        c = "BDFH"[i]
        bg, fg = STATE[state]
        ws[f"{c}5"] = label
        ws[f"{c}5"].font = Font(name=FONT, size=8, bold=True, color=fg)
        ws[f"{c}6"] = formula
        ws[f"{c}6"].font = Font(name=FONT, size=24, bold=True, color=fg)
        ws[f"{c}6"].number_format = fmt
        for r in (5, 6, 7):
            ws[f"{c}{r}"].fill = fill(bg)
            ws[f"{c}{r}"].alignment = Alignment(horizontal="center", vertical="center")
    ws["B7"] = f'=COUNTIF({ref("pages","ready")},"Ready")&" of "&{pages}&" pages"'
    ws["D7"] = "need a design before drawing"
    ws["F7"] = "characters, places, props…"
    ws["H7"] = "over 35 words of lettering"
    for c in "BDFH":
        ws[f"{c}7"].font = Font(name=FONT, size=8, color=MUTED)
    ws.row_dimensions[6].height = 40

    r = 9
    ws.cell(row=r, column=2, value="HOW TO READ THIS BINDER").font = Font(name=FONT, size=9, bold=True, color=MUTED)
    legend = [
        (GROUPS["story"][0], "Blue tabs", "The script: series, issues, pages, panels"),
        (GROUPS["elements"][0], "Violet tabs", "What must be drawn, and what it needs"),
        (GROUPS["team"][0], "Teal tab", "The team and who signs off"),
        (INK, "Dark headers", "Formulas. Never type in these columns"),
        (STATE["good"][0], "Green", "Ready, approved, done"),
        (STATE["bad"][0], "Red", "Blocked, not approved, crowded"),
        (STATE["warn"][0], "Amber", "In progress or needs confirming"),
    ]
    for hex_, name, meaning in legend:
        r += 1
        ws.cell(row=r, column=2).fill = fill(hex_)
        ws.cell(row=r, column=2, value=name).font = Font(name=FONT, size=10, bold=True,
                                                          color="FFFFFF" if hex_ in (INK,) or hex_ in [g[0] for g in GROUPS.values()] else INK)
        ws.merge_cells(start_row=r, start_column=4, end_row=r, end_column=8)
        ws.cell(row=r, column=4, value=meaning).font = Font(name=FONT, size=10, color=INK)
    r += 2
    ws.cell(row=r, column=2, value="Import into Google Sheets: File > Import > Upload > Replace spreadsheet.  IDs are permanent: rename things freely, never change an ID.").font = Font(name=FONT, size=9, italic=True, color=MUTED)

    r += 2
    for i, h in enumerate(("TAB", "WHAT IT IS", "WHY IT MATTERS", "HOW TO USE IT")):
        cell = ws.cell(row=r, column=2 + i * 2, value=h)
        cell.font = Font(name=FONT, size=9, bold=True, color=MUTED)
        cell.border = HAIRLINE
    for table, (what, why, how) in GUIDE.items():
        r += 1
        accent = GROUPS[GROUP_OF[table]][0]
        ws.cell(row=r, column=2, value=table).font = Font(name=FONT, size=10, bold=True, color=accent)
        ws.cell(row=r, column=2).alignment = Alignment(vertical="top")
        ws.cell(row=r, column=2).hyperlink = f"#'{table}'!A1"
        for i, text in enumerate((what, why, how)):
            cell = ws.cell(row=r, column=4 + i * 2, value=text)
            cell.font = Font(name=FONT, size=9, color=INK)
            cell.alignment = Alignment(wrap_text=True, vertical="top")
        for c in range(2, 9):
            ws.cell(row=r, column=c).border = HAIRLINE
        ws.row_dimensions[r].height = 52
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True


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
