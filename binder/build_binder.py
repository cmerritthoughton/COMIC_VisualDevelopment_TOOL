#!/usr/bin/env python3
"""Builds the Series Binder workbook from schema-v0.1 CSVs (ADR-001).

    python binder/build_binder.py <csv folder> <out.xlsx>
    python binder/build_binder.py --empty <out.xlsx>      a blank Binder with one example row per tab

Import the .xlsx into Google Sheets (File > Import > Upload > Replace spreadsheet).

Organised the way a comic is made, in six stages: Script, Breakdown, Design, Prep, Pages, Publish. Each
stage has one colour, used on its tabs and on the Dashboard's launcher. Every data tab has a status
band (rows 1-6), headers in row 7 and data from row 8. Coloured headers are typed in; dark slate
headers are formulas, never typed in.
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
TABLES, STAGES = SCHEMA["tables"], SCHEMA["stages"]
HR = SCHEMA["binder"]["header_row"]   # 7: header row on data tabs
FIRST = HR + 1                         # 8: first data row
LAST = 5000                            # lookups run to here
SPARE_ROWS = 100                       # formula rows ready for new entries
REPORT = "Page Out of Pages"
REPORT_ELEMENTS, REPORT_PAGES = 120, 48

# ---- Design system ----
FONT = "Arial"
INK, MUTED, RULE, CANVAS, WHITE, FUTURE = "1E293B", "64748B", "E2E8F0", "F8FAFC", "FFFFFF", "CBD5E1"
# One colour per stage of making a comic: (accent, tint)
STAGE_COLOR = {"script": ("EA580C", "FFF7ED"), "breakdown": ("2563EB", "EFF6FF"), "design": ("7C3AED", "F5F3FF"),
               "prep": ("DB2777", "FDF2F8"), "pages": ("0D9488", "F0FDFA"),
               "publish": ("A16207", "FEFCE8")}
STAGE_OF = {tab: stage for stage, s in STAGES.items() for tab in s["tabs"]}
# One colour per kind of element, on every chip that names one: (fill, text, label)
KIND = {"character": ("E0E7FF", "3730A3", "Characters"), "location": ("CCFBF1", "115E59", "Locations"),
        "prop": ("FCE7F3", "9D174D", "Props"), "vehicle": ("E0F2FE", "075985", "Vehicles"),
        "creature": ("FEF9C3", "854D0E", "Creatures"), "atmosphere": ("E2E8F0", "334155", "Atmosphere"),
        "action": ("FFEDD5", "9A3412", "Hard actions"), "graphic": ("F3E8FF", "6B21A8", "Graphics & signs"),
        "effect": ("FAE8FF", "86198F", "Effects")}
STATE = {"good": ("DCFCE7", "166534"), "bad": ("FEE2E2", "991B1B"), "warn": ("FEF3C7", "92400E"),
         "info": ("DBEAFE", "1E40AF"), "idle": ("F1F5F9", "475569")}
STATE_OF_VALUE = {
    "ready": {"Ready": "good", "Blocked": "bad", "Unscripted": "idle"},
    "design_status": {"approved": "good", "designing": "info", "researching": "warn", "none": "idle"},
    "status": {"done": "good", "doing": "info", "to do": "idle", "shipped": "good", "lettering": "info",
               "production": "info", "preproduction": "warn", "breakdown": "warn", "writing": "idle"},
    "confirmed": {"yes": "good", "no": "warn"},
    "approved": {"yes": "good", "no": "bad"},
    "story_critical": {"yes": "bad"},
    "source": {"proposed": "warn"},
    "confidential": {"yes": "warn"},
}
DOC_STATUS = {"signed": "good", "done": "good", "sent": "info", "drafting": "warn", "needed": "idle", "not needed": "idle"}
CATEGORY = {"pitch": ("FEF9C3", "854D0E"), "legal": ("FEE2E2", "991B1B"), "business": ("E0F2FE", "075985"), "production": ("CCFBF1", "115E59")}
WIDTH = {"file_name": 34, "requested_by": 18, "location": 30, "sent_to": 18, "description": 64, "notes": 44, "name": 22, "title": 28, "setting": 26, "aliases": 22, "signs_off": 26,
         "script_file": 34, "contact": 28, "panel_id": 17, "page_id": 14, "element_id": 13, "issue_id": 12,
         "series_id": 12, "kind": 14, "first_panel": 17}
fill = lambda hex_: PatternFill("solid", fgColor=hex_)
HAIRLINE = Border(bottom=Side(style="thin", color=RULE))
f = lambda size=10, color=INK, bold=False, italic=False: Font(name=FONT, size=size, color=color, bold=bold, italic=italic)
L = get_column_letter


def col(table, name):
    return L([c["name"] for c in TABLES[table]["columns"]].index(name) + 1)


def R(table, name):
    """A data column, below its header: never counts the header (COUNTIF ignores case)."""
    c = col(table, name)
    return f"{table}!${c}${FIRST}:${c}${LAST}"


def N(table):
    return f"COUNTA({R(table, TABLES[table]['columns'][0]['name'])})"


def scripted():
    """Pages the script covers so far: one per page row, plus the extra pages of spreads."""
    return f'(COUNTIFS({R("pages","page")},">0",{R("pages","ready")},"<>Unscripted")+SUMPRODUCT(({R("pages","spread_to")}>0)*({R("pages","spread_to")}-{R("pages","page")})))'


def target():
    """The finished issue's length: its page_target, or the furthest page scripted, whichever is larger."""
    return f'MAX(IFERROR(INDEX({R("issues","page_target")},1)+0,0),MAX({R("pages","page")}),MAX({R("pages","spread_to")}))'


def link(tab):
    return f"#'{tab}'!A1"


# ---- Per-row formulas for computed columns; {r} is the row ----
def formulas():
    e = lambda name: f"${col('elements', name)}{{r}}"
    seen = f'COUNTIF({R("appearances","element_id")},$A{{r}})'
    return {
        ("issues", "pages"): f'=IF($A{{r}}="","",COUNTIF({R("pages","issue_id")},$A{{r}}))',
        ("issues", "pages_ready"): f'=IF($A{{r}}="","",COUNTIFS({R("pages","issue_id")},$A{{r}},{R("pages","ready")},"Ready"))',
        ("pages", "panels"): f'=IF($A{{r}}="","",COUNTIF({R("panels","page_id")},$A{{r}}))',
        ("pages", "blocking"): f'=IF($A{{r}}="","",COUNTIFS({R("appearances","page_id")},$A{{r}},{R("appearances","approved")},"no"))',
        ("pages", "ready"): f'=IF($A{{r}}="","",IF(${col("pages","panels")}{{r}}=0,"Unscripted",IF(${col("pages","blocking")}{{r}}=0,"Ready","Blocked")))',
        ("elements", "frequency"): f'=IF($A{{r}}="","",{seen})',
        ("elements", "priority"): f'=IF($A{{r}}="","",IF({e("design_status")}="approved",0,{e("frequency")}+IF({e("story_critical")}="yes",1000,0)+1-ROW()/100000))',
        ("elements", "design_by"): f'=IF($A{{r}}="","",IF({seen}=0,"",_xlfn.MINIFS({R("appearances","page")},{R("appearances","element_id")},$A{{r}})))',
        ("elements", "last_page"): f'=IF($A{{r}}="","",IF({seen}=0,"",_xlfn.MAXIFS({R("appearances","page")},{R("appearances","element_id")},$A{{r}})))',
        ("appearances", "page_id"): '=IF($A{r}="","",LEFT($A{r},LEN($A{r})-3))',
        ("appearances", "page"): '=IF($A{r}="","",VALUE(MID($A{r},FIND("-P",$A{r})+2,LEN($A{r})-FIND("-P",$A{r})-4)))',
        ("documents", "file_name"): f'=IF($A{{r}}="","",IF(LEFT(${col("documents","scope")}{{r}},4)="ISS-",IFERROR(INDEX({R("series","series_id")},1)&"_",""),"")&${col("documents","scope")}{{r}}&"_"&${col("documents","type")}{{r}}&"_v"&TEXT(IF(${col("documents","version")}{{r}}="",1,${col("documents","version")}{{r}}),"000")&"."&IF(${col("documents","ext")}{{r}}="","pdf",${col("documents","ext")}{{r}}))',
        ("appearances", "approved"): f'=IF($A{{r}}="","",IF(IFERROR(INDEX({R("elements","design_status")},MATCH(${col("appearances","element_id")}{{r}},{R("elements","element_id")},0)),"none")="approved","yes","no"))',
    }


def top(k, field):
    pr = R("elements", "priority")
    return f'IFERROR(IF(LARGE({pr},{k})<=0,"",INDEX({R("elements", field)},MATCH(LARGE({pr},{k}),{pr},0))),"")'


GUIDE = {
    "series": ("The series.", "Everything else hangs off it.", "One row. Add trim and colour now; they decide how much rendering a page can afford."),
    "issues": ("One row per issue.", "How many pages of each issue are ready to draw.", "Filled when a script is read in. Move the status along as the issue progresses."),
    "pages": ("Every comic page, from the script.", "Ready: every element on it has an approved design. Blocked: the artist will stall at the board.", "Filled from the script. Fix setting and notes here; never type in ready or blocking."),
    "panels": ("Every panel. Same panel_id as Panel Foundry.", "Over 35 words of lettering crowds a panel and fights the art.", "Filled from the script. Re-read the script after edits rather than typing here."),
    "elements": ("Everything drawn more than once: characters, locations, props, vehicles, creatures, atmosphere, hard actions, graphics, effects.", "Design-by page and priority decide what gets a model sheet first.", "Characters arrive from the script. Add the rest by kind. Set design_status to approved only when the model sheet is signed off."),
    "appearances": ("Which elements appear in which panel.", "This is what makes pages ready or blocked, and fills Page Out of Pages.", "Speakers arrive from the script. Add other elements per panel and mark them confirmed."),
    REPORT: ("Elements down the side, comic pages across, panels drawn per page in each cell.", "Shows the page each design is needed by, and how much drawing each element costs per page.", "Read only. Sorted by design-by page: read it top to bottom as the design schedule."),
    "prep": ("What each element needs before it is drawn.", "Research: don't know what it looks like. Design: haven't decided. Construction: don't know how it fits together. Practice: can't draw it reliably yet.", "One row per element per kind of preparation still needed."),
    "documents": ("Every document an agent, publisher, printer or the team will ask for, with its canonical file name.", "A deal moves at the speed of the slowest missing document. Search for any file by its file_name.", "Save each file under its file_name, put where it lives in location, and move status along. Confidential files stay in a private folder: the Binder only names them."),
    "people": ("The team: writer, artist, inker, colorist, letterer.", "Every approval has one owner.", "One row per person, with the gates they sign off."),
}


# ---- Status bands: (label, formula, number format, state) tiles and a 'Next' line ----
def bands():
    pr, ds = R("pages", "ready"), R("elements", "design_status")
    roles = R("people", "role")
    missing = "&".join(f'IF(COUNTIF({roles},"{x}")=0,"{x} · ","")' for x in ("writer", "artist", "colorist", "letterer"))
    kinds = [(KIND[k][2].upper(), f'=COUNTIF({R("elements","kind")},"{k}")', "0", f"kind:{k}") for k in KIND]
    return {
        "series": ([("ISSUES", f"={N('issues')}", "0", "info"), ("PAGES", f"={N('pages')}", "0", "info"),
                    ("ELEMENTS", f"={N('elements')}", "0", "info")],
                   f'=IF({N("series")}=0,"Next: add the series name, trim and colour.","Next: check trim and colour; they set how much rendering each page can afford.")'),
        "issues": ([("ISSUES", f"={N('issues')}", "0", "info"),
                    ("SCRIPTED", f'=IF({target()}=0,0,{scripted()}/{target()})', "0%", "info"),
                    ("PAGES BLOCKED", f'=COUNTIF({pr},"Blocked")', "0", "bad")],
                   f'=IF({N("issues")}=0,"Next: read a script in to create the issue.",IF(IFERROR(INDEX({R("issues","page_target")},1)+0,0)=0,"Next: set page_target, the number of pages this issue will have.","Next: move each issue\'s status along as it progresses."))'),
        "pages": ([("SCRIPTED", f"={scripted()}", "0", "info"), ("OF TARGET", f"={target()}", "0", "idle"),
                   ("READY", f'=COUNTIF({pr},"Ready")', "0", "good"), ("BLOCKED", f'=COUNTIF({pr},"Blocked")', "0", "bad")],
                  f'=IF(COUNTIF({pr},"Blocked")=0,IF({N("pages")}=0,"Next: read a script in.",IF({scripted()}<{target()},"Every scripted page is ready. "&({target()}-{scripted()})&" pages still to script.","Every page is ready to draw.")),"Next: approve "&{top(1,"name")}&" first. It is drawn in "&{top(1,"frequency")}&IF({top(1,"frequency")}=1," panel."," panels."))'),
        "panels": ([("PANELS", f"={N('panels')}", "0", "info"),
                    ("AVG WORDS", f'=IFERROR(ROUND(AVERAGE({R("panels","words")}),0),0)', "0", "idle"),
                    ("CROWDED", f'=COUNTIF({R("panels","words")},">35")', "0", "warn")],
                   f'=IF(COUNTIF({R("panels","words")},">35")=0,"Lettering fits: no panel is over 35 words.","Next: trim lettering on the red panels, or give them more room on the page.")'),
        "elements": (kinds,
                     f'=IF({N("elements")}=0,"Next: read a script in.",IF(COUNTIF({R("elements","kind")},"location")=0,"Next: add the locations. Every page happens somewhere, and none are listed yet.",IF({top(1,"name")}="","Every element is approved.","Next: design "&{top(1,"name")}&" first ("&{top(1,"frequency")}&IF({top(1,"frequency")}=1," panel"," panels")&", needed by page "&{top(1,"design_by")}&").")))'),
        "appearances": ([("APPEARANCES", f"={N('appearances')}", "0", "info"),
                         ("NOT APPROVED", f'=COUNTIF({R("appearances","approved")},"no")', "0", "bad"),
                         ("TO CONFIRM", f'=COUNTIF({R("appearances","confirmed")},"no")', "0", "warn")],
                        f'=IF(COUNTIF({R("appearances","confirmed")},"no")>0,"Next: confirm the amber rows, or delete them.","Next: add the locations, props and vehicles each panel shows.")'),
        "prep": ([("TO DO", f'=COUNTIF({R("prep","status")},"to do")', "0", "idle"), ("DOING", f'=COUNTIF({R("prep","status")},"doing")', "0", "info"),
                  ("DONE", f'=COUNTIF({R("prep","status")},"done")', "0", "good"),
                  ("OVERDUE", f'=COUNTIFS({R("prep","due")},"<"&TODAY(),{R("prep","status")},"<>done")', "0", "bad")],
                 f'=IF({N("prep")}=0,"Next: add prep for the top elements on the Dashboard: research, design, construction, practice.","Next: finish overdue prep first, then what is needed soonest by page.")'),
        "documents": ([("PITCH READY", f'=IFERROR((COUNTIFS({R("documents","category")},"pitch",{R("documents","status")},"done")+COUNTIFS({R("documents","category")},"pitch",{R("documents","status")},"sent"))/(COUNTIF({R("documents","category")},"pitch")-COUNTIFS({R("documents","category")},"pitch",{R("documents","status")},"not needed")),0)', "0%", "good"),
                        ("NEEDED", f'=COUNTIF({R("documents","status")},"needed")', "0", "idle"),
                        ("DRAFTING", f'=COUNTIF({R("documents","status")},"drafting")', "0", "warn"),
                        ("SENT", f'=COUNTIF({R("documents","status")},"sent")', "0", "info"),
                        ("SIGNED", f'=COUNTIF({R("documents","status")},"signed")', "0", "good")],
                       f'=IF({N("documents")}=0,"Next: read a script in to list the standard documents.",IFERROR("Next: "&LOWER(INDEX({R("documents","title")},MATCH("needed",{R("documents","status")},0)))&". Save it as "&INDEX({R("documents","file_name")},MATCH("needed",{R("documents","status")},0)),"Every document is done, sent or signed."))'),
        "people": ([("PEOPLE", f"={N('people')}", "0", "info")],
                   f'=IF({missing}="","Next: list the gates each person signs off.","Next: add "&{missing})'),
    }


def status_band(ws, table, accent, tint, ncols):
    kpis, nxt = bands()[table]
    width = max(ncols, len(kpis))
    stage = STAGES[STAGE_OF[table]]["label"].upper()
    t = ws.cell(row=1, column=1, value=f"{stage}  ›  {table.upper()}")
    t.font = f(14, accent, bold=True)
    t.alignment = Alignment(vertical="center")
    ws.cell(row=1, column=width, value="← Dashboard").font = f(9, MUTED, bold=True)
    ws.cell(row=1, column=width).hyperlink = link("Dashboard")
    ws.cell(row=1, column=width).alignment = Alignment(horizontal="right", vertical="center")
    ws.row_dimensions[1].height = 26
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=width)
    nx = ws.cell(row=2, column=1, value=nxt)
    nx.font = f(10, INK, bold=True)
    nx.alignment = Alignment(vertical="center", indent=1)
    for c in range(1, width + 1):
        ws.cell(row=2, column=c).fill = fill(tint)
    ws.row_dimensions[2].height = 26
    ws.row_dimensions[3].height = 6
    for i, (label, formula, fmt, state) in enumerate(kpis):
        a, b = ws.cell(row=4, column=1 + i, value=label), ws.cell(row=5, column=1 + i, value=formula)
        if state.startswith("kind:"):
            bg, fg, _ = KIND[state[5:]]
            # an empty category is a breakdown question: amber
            ws.conditional_formatting.add(f"{L(1 + i)}5", CellIsRule(operator="equal", formula=["0"], fill=fill(STATE["warn"][0]), font=Font(name=FONT, color=STATE["warn"][1], bold=True, size=18)))
        else:
            bg, fg = STATE[state]
        a.font, b.font = f(7, fg, bold=True), f(18, fg, bold=True)
        b.number_format = fmt
        for cell in (a, b):
            cell.fill = fill(bg)
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[4].height = 22
    ws.row_dimensions[5].height = 30
    hint = ws.cell(row=6, column=1, value=f"How to use it: {GUIDE[table][2]}   Coloured headers: type here.  Dark headers: formulas, leave alone.")
    hint.font = f(8, MUTED, italic=True)
    hint.alignment = Alignment(vertical="center")
    ws.row_dimensions[6].height = 20


def kind_chips(ws, rng):
    for k, (bg, fg, _) in KIND.items():
        ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{k}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))


def finish(ws, ncols, last_row, header_row=HR, first_row=FIRST):
    ws.freeze_panes = f"B{first_row}"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = f"{header_row}:{header_row}"
    ws.print_area = f"A1:{L(ncols)}{last_row}"
    ws.oddFooter.right.text = "Page &P of &N"


def data_tab(wb, table, data, calc):
    spec = TABLES[table]
    accent, tint = STAGE_COLOR[STAGE_OF[table]]
    cols = spec["columns"]
    ws = wb.create_sheet(table)
    ws.sheet_properties.tabColor = accent
    ws.sheet_view.showGridLines = False
    for i, c in enumerate(cols, 1):
        ws.column_dimensions[L(i)].width = WIDTH.get(c["name"], max(13, len(c["name"]) + 5))
    status_band(ws, table, accent, tint, len(cols))
    for i, c in enumerate(cols, 1):
        h = ws.cell(row=HR, column=i, value=c["name"])
        computed = c.get("computed")
        h.fill = fill(INK if computed else accent)
        h.font = f(10, WHITE, bold=True)
        h.alignment = Alignment(vertical="center", indent=1)
        tip = c.get("what") or (f"One of: {', '.join(c['values'])}" if c["type"] == "enum" else "")
        h.comment = Comment((("FORMULA: do not type here. " if computed else "TYPE HERE. ") + tip).strip(), "Binder")
    ws.row_dimensions[HR].height = 28
    for r_i, row in enumerate(data, FIRST):
        for c_i, c in enumerate(cols, 1):
            v = row.get(c["name"], "")
            if c["type"] == "integer" and str(v).strip().lstrip("-").isdigit():
                v = int(v)
            ws.cell(row=r_i, column=c_i, value=None if v == "" else v)
    last = FIRST + len(data) + SPARE_ROWS - 1
    for c_i, c in enumerate(cols, 1):
        letter = L(c_i)
        wrap = c["name"] in ("description", "notes", "setting", "title")
        centre = c["type"] in ("integer", "enum") and not wrap
        for r in range(FIRST, last + 1):
            cell = ws.cell(row=r, column=c_i)
            cell.border = HAIRLINE
            cell.alignment = Alignment(vertical="top", wrap_text=wrap, horizontal="center" if centre else None, indent=0 if centre else 1)
            if c.get("computed"):
                cell.value = calc[(table, c["name"])].format(r=r)
                cell.fill = fill(CANVAS)
                cell.font = f(10, MUTED, italic=True)
                if c["name"] == "priority":
                    cell.number_format = "0"
            else:
                cell.font = f(10, INK, bold=c_i == 1)
            if c["type"] == "date":
                cell.number_format = "mmm d, yyyy"
        rng = f"{letter}{FIRST}:{letter}{last}"
        if c["type"] == "enum" and not c.get("computed"):
            dv = DataValidation(type="list", formula1='"' + ",".join(c["values"]) + '"', allow_blank=True)
            dv.error, dv.errorTitle = f"Choose one of: {', '.join(c['values'])}", "Not a listed choice"
            dv.prompt, dv.promptTitle = c.get("what", f"Choose: {', '.join(c['values'])}")[:250], c["name"][:32]
            ws.add_data_validation(dv)
            dv.add(rng)
        if c["name"] == "kind":
            kind_chips(ws, rng)
        if table == "documents" and c["name"] == "status":
            for value, state in DOC_STATUS.items():
                bg, fg = STATE[state]
                ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{value}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
        if c["name"] == "category":
            for value, (bg, fg) in CATEGORY.items():
                ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{value}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
        for value, state in ({} if table == "documents" and c["name"] == "status" else STATE_OF_VALUE.get(c["name"], {})).items():
            bg, fg = STATE[state]
            ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{value}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
        if c["name"] in ("frequency", "panels"):
            ws.conditional_formatting.add(rng, DataBarRule(start_type="num", start_value=0, end_type="max", color=accent))
        if c["name"] == "words":
            bg, fg = STATE["bad"]
            ws.conditional_formatting.add(rng, CellIsRule(operator="greaterThan", formula=["35"], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
        if c["name"] in ("blocking", "priority"):
            ws.conditional_formatting.add(rng, CellIsRule(operator="greaterThan", formula=["0"], font=Font(name=FONT, color=STATE["bad"][1], bold=True)))
    if table == "pages":
        ws.conditional_formatting.add(f"A{FIRST}:{L(len(cols))}{last}", FormulaRule(formula=[f'${col("pages","ready")}{FIRST}="Blocked"'], fill=fill("FFF7F7")))
    ws.auto_filter.ref = f"A{HR}:{L(len(cols))}{last}"
    finish(ws, len(cols), FIRST + max(len(data), 1) - 1)


# ---- Page Out of Pages: elements down the side, comic pages across ----
def page_out_of_pages(wb, npages=12, nelements=10):
    accent, tint = STAGE_COLOR["breakdown"]
    ws = wb.create_sheet(REPORT)
    ws.sheet_properties.tabColor = accent
    ws.sheet_view.showGridLines = False
    H, F0 = 7, 8                       # header row, first element row
    KEY, ID = 1, 2                     # hidden helper columns: sort key per source row, element id per sorted row
    NAME, KIN, STAT, BY, LASTP, PANELS, GRID0 = 3, 4, 5, 6, 7, 8, 9
    ncols = GRID0 + REPORT_PAGES - 1
    ws.column_dimensions[L(KEY)].hidden = ws.column_dimensions[L(ID)].hidden = True
    for c, w in ((NAME, 22), (KIN, 14), (STAT, 12), (BY, 9), (LASTP, 9), (PANELS, 9)):
        ws.column_dimensions[L(c)].width = w
    for c in range(GRID0, ncols + 1):
        ws.column_dimensions[L(c)].width = 4.6

    t = ws.cell(row=1, column=NAME, value=f"BREAKDOWN  ›  PAGE OUT OF PAGES")
    t.font = f(14, accent, bold=True)
    ws.cell(row=1, column=GRID0 + 8, value="← Dashboard").font = f(9, MUTED, bold=True)
    ws.cell(row=1, column=GRID0 + 8).hyperlink = link("Dashboard")
    ws.merge_cells(start_row=2, start_column=NAME, end_row=2, end_column=ncols)
    first_need = f'IFERROR(INDEX({R("elements","name")},MATCH(SMALL(${L(KEY)}${F0}:${L(KEY)}${F0 + REPORT_ELEMENTS - 1},1),${L(KEY)}${F0}:${L(KEY)}${F0 + REPORT_ELEMENTS - 1},0)),"")'
    nx = ws.cell(row=2, column=NAME, value=f'=IF({N("elements")}=0,"Next: read a script in.","Read top to bottom: the design schedule, in the order the pages need it. First up: "&{first_need}&".")')
    nx.font = f(10, INK, bold=True)
    nx.alignment = Alignment(vertical="center", indent=1)
    for c in range(NAME, ncols + 1):
        ws.cell(row=2, column=c).fill = fill(tint)
    ws.row_dimensions[2].height = 26
    key = [("Number", "Panels the element is drawn in on that page", None, None),
           ("Green / red cell", "Its first page: the design must be approved before this page is drawn", STATE["good"][0], STATE["bad"][0]),
           ("Kind chip", "Same colours as the elements tab", KIND["character"][0], None)]
    for i, (a, b, c1, c2) in enumerate(key):
        r = 3 + i
        ws.cell(row=r, column=NAME, value=a).font = f(8, INK, bold=True)
        ws.merge_cells(start_row=r, start_column=KIN, end_row=r, end_column=GRID0 + 14)
        ws.cell(row=r, column=KIN, value=b).font = f(8, MUTED)
        if c1:
            ws.cell(row=r, column=NAME).fill = fill(c1)

    pages_row = H - 1                 # hidden helper: page number per grid column
    ws.row_dimensions[pages_row].hidden = True
    heads = {NAME: "element", KIN: "kind", STAT: "design", BY: "design by", LASTP: "last page", PANELS: "panels"}
    for c, text in heads.items():
        h = ws.cell(row=H, column=c, value=text)
        h.fill, h.font = fill(INK), f(9, WHITE, bold=True)
        h.alignment = Alignment(horizontal="center" if c != NAME else None, vertical="center", indent=1 if c == NAME else 0, wrap_text=True)
    for k in range(1, REPORT_PAGES + 1):
        c = GRID0 + k - 1
        ws.cell(row=pages_row, column=c, value=f'=IFERROR(IF(INDEX({R("pages","page")},{k})="","",INDEX({R("pages","page")},{k})),"")')
        spread = f'IFERROR(INDEX({R("pages","spread_to")},{k}),"")'
        h = ws.cell(row=H, column=c, value=f'=IF({L(c)}${pages_row}="","",{L(c)}${pages_row}&IF({spread}="","","–"&{spread}))')
        h.fill, h.font = fill(accent), f(8, WHITE, bold=True)
        h.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[H].height = 30

    keys = f"${L(KEY)}${F0}:${L(KEY)}${F0 + REPORT_ELEMENTS - 1}"
    for j in range(1, REPORT_ELEMENTS + 1):
        r = F0 + j - 1
        # Source row j: sort by design-by page; elements never seen go last; ties keep ID order.
        ws.cell(row=r, column=KEY, value=f'=IFERROR(IF(INDEX({R("elements","element_id")},{j})="","",IF(INDEX({R("elements","design_by")},{j})="",9999,INDEX({R("elements","design_by")},{j}))+{j}/100000),"")')
        ws.cell(row=r, column=ID, value=f'=IFERROR(INDEX({R("elements","element_id")},MATCH(SMALL({keys},{j}),{keys},0)),"")')
        el = lambda field: f'IFERROR(INDEX({R("elements", field)},MATCH(${L(ID)}{r},{R("elements","element_id")},0)),"")'
        for c, field in ((NAME, "name"), (KIN, "kind"), (STAT, "design_status"), (BY, "design_by"), (LASTP, "last_page"), (PANELS, "frequency")):
            cell = ws.cell(row=r, column=c, value=f'=IF(${L(ID)}{r}="","",{el(field)})')
            cell.font = f(9, INK, bold=c == NAME)
            cell.alignment = Alignment(horizontal="center" if c != NAME else None, vertical="center", indent=1 if c == NAME else 0)
            cell.border = HAIRLINE
        for k in range(REPORT_PAGES):
            c = GRID0 + k
            cell = ws.cell(row=r, column=c, value=f'=IF(OR(${L(ID)}{r}="",{L(c)}${pages_row}=""),"",IF(COUNTIFS({R("appearances","element_id")},${L(ID)}{r},{R("appearances","page")},{L(c)}${pages_row})=0,"",COUNTIFS({R("appearances","element_id")},${L(ID)}{r},{R("appearances","page")},{L(c)}${pages_row})))')
            cell.font = f(9, INK)
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.border = Border(bottom=Side(style="thin", color=RULE), left=Side(style="thin", color=RULE))
    last = F0 + REPORT_ELEMENTS - 1
    grid = f"{L(GRID0)}{F0}:{L(ncols)}{last}"
    by = f"${L(BY)}{F0}"
    stat = f"${L(STAT)}{F0}"
    first_cell = f'AND({L(GRID0)}${pages_row}<>"",{L(GRID0)}${pages_row}={by})'
    ws.conditional_formatting.add(grid, FormulaRule(formula=[f'AND({first_cell},{stat}="approved")'], fill=fill(STATE["good"][0]), font=Font(name=FONT, color=STATE["good"][1], bold=True), stopIfTrue=True))
    ws.conditional_formatting.add(grid, FormulaRule(formula=[first_cell], fill=fill(STATE["bad"][0]), font=Font(name=FONT, color=STATE["bad"][1], bold=True), stopIfTrue=True))
    ws.conditional_formatting.add(grid, FormulaRule(formula=[f'ISNUMBER({L(GRID0)}{F0})'], fill=fill(tint)))
    kind_chips(ws, f"{L(KIN)}{F0}:{L(KIN)}{last}")
    for value, state in STATE_OF_VALUE["design_status"].items():
        bg, fg = STATE[state]
        ws.conditional_formatting.add(f"{L(STAT)}{F0}:{L(STAT)}{last}", CellIsRule(operator="equal", formula=[f'"{value}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
    ws.freeze_panes = f"{L(GRID0)}{F0}"
    # Print only the pages and elements this issue has (the sheet keeps room for more).
    finish(ws, GRID0 + max(npages, 8) - 1, F0 + max(nelements, 5) + 2, header_row=H, first_row=F0)
    ws.freeze_panes = f"{L(GRID0)}{F0}"


# ---- Dashboard: launcher, status, strip, schedule, checklist ----
GRID = 24


def dashboard(ws):
    ws.title = "Dashboard"
    ws.sheet_view.showGridLines = False
    ws.sheet_properties.tabColor = INK
    ws.column_dimensions["A"].width = 2
    for c in range(2, GRID + 2):
        ws.column_dimensions[L(c)].width = 5.2

    def block(r, c1, c2, value=None, font=None, bg=None, align=None, height=None):
        if c2 > c1:
            ws.merge_cells(start_row=r, start_column=c1, end_row=r, end_column=c2)
        cell = ws.cell(row=r, column=c1, value=value)
        if font:
            cell.font = font
        if bg:
            for c in range(c1, c2 + 1):
                ws.cell(row=r, column=c).fill = fill(bg)
        cell.alignment = align or Alignment(vertical="center", wrap_text=True)
        if height:
            ws.row_dimensions[r].height = height
        return cell

    def section(r, title):
        block(r, 2, GRID + 1, title, f(9, MUTED, bold=True))
        for c in range(2, GRID + 2):
            ws.cell(row=r, column=c).border = HAIRLINE
        ws.row_dimensions[r].height = 22

    pr, ds, pages = R("pages", "ready"), R("elements", "design_status"), N("pages")
    block(2, 2, GRID + 1, "Series Binder", f(22, INK, bold=True), height=34)
    block(3, 2, GRID + 1, f'=IFERROR(INDEX({R("series","title")},1)&"  ·  ","")&"Know what you have to draw before you have to draw it."', f(10, MUTED, italic=True))

    steps = [
        (f"{pages}>0", "Read the script in", "pages"),
        (f"{N('people')}>0", "Add the team and who signs off", "people"),
        (f'COUNTIF({R("elements","kind")},"location")>0', "Add the locations, props and vehicles the script needs", "elements"),
        (f"{N('prep')}>0", "Plan prep for what is needed first", "prep"),
        (f'COUNTIF({ds},"approved")>0', "Approve the first model sheet", "elements"),
        (f'AND({pages}>0,COUNTIF({pr},"Blocked")=0)', "Get every scripted page ready to draw", "pages"),
    ]
    nxt = "=" + "".join(f'IF(NOT({t}),"NEXT STEP:  {s}   →  {tab} tab",' for t, s, tab in steps) + '"Every page is ready. Draw."' + ")" * len(steps)
    block(5, 2, GRID + 1, nxt, f(12, WHITE, bold=True), bg=INK, align=Alignment(vertical="center", indent=1), height=32)

    # Launcher: the five stages of making a comic, in order
    section(6, "MAKING THE COMIC   ·   six stages, in order   ·   click a tab to open it")
    for i, (key, st) in enumerate(STAGES.items()):
        r = 7 + i
        accent, tint = STAGE_COLOR[key]
        block(r, 2, 5, st["label"], f(11, WHITE, bold=True), accent, Alignment(vertical="center", indent=1), 30)
        block(r, 6, 12, st["purpose"], f(8, MUTED), tint, Alignment(vertical="center", wrap_text=True, indent=1))
        c = 13
        for tab in st["tabs"]:
            span = 4 if len(tab) > 11 else 3
            cell = block(r, c, c + span - 1, tab, f(9, accent, bold=True), tint, Alignment(horizontal="center", vertical="center", wrap_text=True))
            cell.hyperlink = link(tab)
            c += span
        if st.get("coming"):
            block(r, c, GRID + 1, "coming " + st["coming"], f(8, FUTURE, italic=True), tint, Alignment(vertical="center", wrap_text=True, indent=1))
        elif c <= GRID + 1:
            block(r, c, GRID + 1, None, None, tint)

    sc, tg = scripted(), target()
    cards = [
        ("SCRIPTED", f'=IF({tg}=0,0,{sc}/{tg})', "0%", "info", f'={sc}&" of "&{tg}&" pages written"'),
        ("READY TO DRAW", f'=COUNTIF({pr},"Ready")', "0", "good", f'="of "&{sc}&" scripted pages"'),
        ("PAGES BLOCKED", f'=COUNTIF({pr},"Blocked")', "0", "bad", '="need a model sheet first"'),
        ("DESIGNS APPROVED", f'=COUNTIF({ds},"approved")', "0", "info", f'="of "&{N("elements")}&" elements"'),
    ]
    for i, (label, formula, fmt, state, sub) in enumerate(cards):
        c1 = 2 + i * 6
        bg, fg = STATE[state]
        block(14, c1, c1 + 4, label, f(8, fg, bold=True), bg, Alignment(horizontal="center", vertical="center"), 18)
        v = block(15, c1, c1 + 4, formula, f(26, fg, bold=True), bg, Alignment(horizontal="center", vertical="center"), 44)
        v.number_format = fmt
        block(16, c1, c1 + 4, sub, f(8, fg), bg, Alignment(horizontal="center", vertical="center"), 18)

    section(18, "PAGE STRIP   ·   every page of the issue   ·   green: ready to draw   ·   red: blocked   ·   grey: not scripted yet   ·   details on the pages tab")
    pg, sp, rd = R("pages", "page"), R("pages", "spread_to"), R("pages", "ready")
    HELP = GRID + 3                                  # hidden helper columns hold each tile's status
    for c in range(HELP, HELP + GRID):
        ws.column_dimensions[L(c)].hidden = True
    for k in range(1, 49):
        r, c = 19 + (k - 1) // GRID, 2 + (k - 1) % GRID
        start = f'_xlfn.MAXIFS({pg},{pg},"<="&{k})'
        helper = ws.cell(row=r, column=HELP + (k - 1) % GRID,
                         value=f'=IF({k}>{tg},"",IF({start}=0,"Unscripted",IF(OR({start}={k},N(INDEX({sp},MATCH({start},{pg},0)))>={k}),INDEX({rd},MATCH({start},{pg},0)),"Unscripted")))')
        cell = ws.cell(row=r, column=c, value=f'=IF({k}>{tg},"",{k})')
        cell.font = f(9, INK, bold=True)
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = Border(left=Side(style="thin", color=WHITE), right=Side(style="thin", color=WHITE))
        ref = f"${L(helper.column)}${r}"
        for value, state in (("Ready", "good"), ("Blocked", "bad"), ("Unscripted", "idle")):
            bg, fg = STATE[state]
            ws.conditional_formatting.add(f"{L(c)}{r}", FormulaRule(formula=[f'{ref}="{value}"'], fill=fill(bg), font=Font(name=FONT, color=fg if state != "idle" else FUTURE, bold=True)))
    ws.row_dimensions[19].height = ws.row_dimensions[20].height = 26

    section(22, "DESIGN THESE FIRST   ·   no approved model sheet yet   ·   drawn most first, story-critical on top")
    heads = [("#", 2, 2), ("ELEMENT", 3, 9), ("KIND", 10, 13), ("PANELS", 14, 15), ("NEEDED BY", 16, 18), ("STATUS", 19, 22), ("CRITICAL", 23, 25)]
    for h, c1, c2 in heads:
        block(23, c1, c2, h, f(8, MUTED, bold=True), align=Alignment(horizontal="center" if h not in ("ELEMENT",) else "left", vertical="center"))
    for k in range(1, 6):
        r = 23 + k
        vals = [f'=IF({top(k, "name")}="","",{k})', f"={top(k, 'name')}", f"={top(k, 'kind')}", f"={top(k, 'frequency')}",
                f'=IF({top(k, "design_by")}="","","page "&{top(k, "design_by")})', f"={top(k, 'design_status')}", f"={top(k, 'story_critical')}"]
        for (h, c1, c2), v in zip(heads, vals):
            block(r, c1, c2, v, f(10, INK, bold=h == "ELEMENT"), align=Alignment(vertical="center", horizontal="left" if h == "ELEMENT" else "center"))
            for c in range(c1, c2 + 1):
                ws.cell(row=r, column=c).border = HAIRLINE
        ws.row_dimensions[r].height = 20
        kind_chips(ws, f"J{r}")
        for c1, value, state in ((19, "none", "idle"), (19, "researching", "warn"), (19, "designing", "info"), (23, "yes", "bad")):
            bg, fg = STATE[state]
            ws.conditional_formatting.add(f"{L(c1)}{r}", CellIsRule(operator="equal", formula=[f'"{value}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
    block(29, 2, GRID + 1, "The full schedule, every element against every page: Page Out of Pages  →", f(9, STAGE_COLOR["breakdown"][0], bold=True)).hyperlink = link(REPORT)

    section(31, "GETTING STARTED   ·   ticks itself as you go")
    for i, (test, text, tab) in enumerate(steps):
        r = 32 + i
        mark = ws.cell(row=r, column=2, value=f'=IF({test},"✓","○")')
        mark.alignment = Alignment(horizontal="center", vertical="center")
        mark.font = f(12, MUTED, bold=True)
        ws.conditional_formatting.add(f"B{r}", CellIsRule(operator="equal", formula=['"✓"'], fill=fill(STATE["good"][0]), font=Font(name=FONT, color=STATE["good"][1], bold=True)))
        block(r, 3, 18, f"{i + 1}.  {text}", f(10, INK), align=Alignment(vertical="center", indent=1))
        block(r, 19, 25, f"open {tab} →", f(9, STAGE_COLOR[STAGE_OF[tab]][0], bold=True)).hyperlink = link(tab)
        ws.conditional_formatting.add(f"C{r}", FormulaRule(formula=[f'$B${r}="✓"'], font=Font(name=FONT, color=MUTED, strike=True)))
        ws.row_dimensions[r].height = 20

    section(39, "HOW TO READ THIS BINDER")
    legend = [(INK, WHITE, "Dark headers", "Formulas. Never type in these columns"),
              (STATE["good"][0], STATE["good"][1], "Green", "Ready, approved, done"),
              (STATE["bad"][0], STATE["bad"][1], "Red", "Blocked, not approved, crowded, overdue"),
              (STATE["idle"][0], STATE["idle"][1], "Grey", "Not scripted yet, or not started"),
              (STATE["warn"][0], STATE["warn"][1], "Amber", "In progress, needs confirming, or an empty category")]
    for i, (bg, fg, name, meaning) in enumerate(legend):
        r = 40 + i
        block(r, 2, 6, name, f(9, fg, bold=True), bg, Alignment(vertical="center", indent=1))
        block(r, 8, GRID + 1, meaning, f(9, INK))
    r = 45
    block(r, 2, 6, "Element kinds", f(9, MUTED, bold=True))
    for i, (k, (bg, fg, label)) in enumerate(KIND.items()):
        rr, cc = 46 + i // 3, 2 + (i % 3) * 8
        block(rr, cc, cc + 6, label, f(9, fg, bold=True), bg, Alignment(vertical="center", indent=1))
    block(50, 2, GRID + 1, "Google Sheets: File > Import > Upload > Replace spreadsheet.   IDs are permanent: rename things freely, never change an ID.   Every tab has its own status line at the top.", f(8, MUTED, italic=True), height=24)

    section(52, "THE TABS")
    tabs = [t for st in STAGES.values() for t in st["tabs"]]
    for i, table in enumerate(tabs):
        what, why, how = GUIDE[table]
        r = 53 + i
        accent = STAGE_COLOR[STAGE_OF[table]][0]
        block(r, 2, 5, table, f(10, accent, bold=True), align=Alignment(vertical="top", indent=1, wrap_text=True)).hyperlink = link(table)
        block(r, 6, 11, what, f(9), align=Alignment(vertical="top", wrap_text=True))
        block(r, 12, 18, why, f(9), align=Alignment(vertical="top", wrap_text=True))
        block(r, 19, GRID + 1, how, f(9, MUTED), align=Alignment(vertical="top", wrap_text=True))
        for c in range(2, GRID + 2):
            ws.cell(row=r, column=c).border = HAIRLINE
        ws.row_dimensions[r].height = 50
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = f"A1:{L(GRID + 1)}{52 + len(tabs)}"


def build(rows_by_table, out, example=False):
    wb = Workbook()
    dashboard(wb.active)
    calc = formulas()
    for stage in STAGES.values():                 # tabs in the order the comic is made
        for tab in stage["tabs"]:
            if tab == REPORT:
                page_out_of_pages(wb, len(rows_by_table.get("pages", [])) or 12, len(rows_by_table.get("elements", [])) or 10)
                continue
            data = rows_by_table.get(tab, [])
            if example and not data:
                data = [{c["name"]: c.get("example", "") for c in TABLES[tab]["columns"]}]
            data_tab(wb, tab, data, calc)
    wb.save(out)


def read_csvs(folder):
    out = {}
    for table in TABLES:
        p = Path(folder) / f"{table}.csv"
        if p.exists():
            with p.open(newline="", encoding="utf-8") as fh:
                out[table] = list(csv.DictReader(fh))
    return out


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--empty":
        build({}, sys.argv[2], example=True)
    elif len(sys.argv) == 3:
        build(read_csvs(sys.argv[1]), sys.argv[2])
    else:
        sys.exit(__doc__)
    print(f"Wrote {sys.argv[-1]}")
