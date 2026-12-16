#!/usr/bin/env python3
"""Builds the Series Binder workbook from schema-v0.1 CSVs (ADR-001).

    python binder/build_binder.py <csv folder> <out.xlsx>
    python binder/build_binder.py --empty <out.xlsx>      a blank Binder with one example row per tab

Import the .xlsx into Google Sheets (File > Import > Upload > Replace spreadsheet).

Layout: the Dashboard tab first; every data tab has a status band (rows 1-6), its column headers in
row 7 and data from row 8. Coloured headers are columns people fill in; dark slate headers are
formulas, never typed in.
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
HR = SCHEMA["binder"]["header_row"]   # 7: header row on data tabs
FIRST = HR + 1                         # 8: first data row
LAST = 5000                            # lookups run to here
SPARE_ROWS = 100                       # formula rows ready for new entries

# ---- Design system ----
# A quiet canvas so colour carries meaning: slate ink, white rows with hairline rules, one accent
# per tab group, and colour reserved for state.
FONT = "Arial"
INK, MUTED, RULE, CANVAS, WHITE = "1E293B", "64748B", "E2E8F0", "F8FAFC", "FFFFFF"
GROUPS = {"story": ("2563EB", "EFF6FF"), "elements": ("7C3AED", "F5F3FF"), "team": ("0D9488", "F0FDFA")}
GROUP_OF = {"series": "story", "issues": "story", "pages": "story", "panels": "story",
            "elements": "elements", "appearances": "elements", "prep": "elements", "people": "team"}
STATE = {"good": ("DCFCE7", "166534"), "bad": ("FEE2E2", "991B1B"), "warn": ("FEF3C7", "92400E"),
         "info": ("DBEAFE", "1E40AF"), "idle": ("F1F5F9", "475569")}
STATE_OF_VALUE = {
    "ready": {"Ready": "good", "Blocked": "bad"},
    "design_status": {"approved": "good", "designing": "info", "researching": "warn", "none": "idle"},
    "status": {"done": "good", "doing": "info", "to do": "idle", "shipped": "good", "lettering": "info",
               "production": "info", "preproduction": "warn", "breakdown": "warn", "writing": "idle"},
    "confirmed": {"yes": "good", "no": "warn"},
    "approved": {"yes": "good", "no": "bad"},
    "story_critical": {"yes": "bad"},
    "source": {"proposed": "warn"},
}
WIDTH = {"description": 64, "notes": 48, "name": 22, "title": 28, "setting": 26, "aliases": 22, "signs_off": 26,
         "script_file": 34, "contact": 28, "panel_id": 17, "page_id": 14, "element_id": 13, "issue_id": 12, "series_id": 12}
fill = lambda hex_: PatternFill("solid", fgColor=hex_)
HAIRLINE = Border(bottom=Side(style="thin", color=RULE))
f = lambda size=10, color=INK, bold=False, italic=False: Font(name=FONT, size=size, color=color, bold=bold, italic=italic)


def col(table, name):
    return get_column_letter([c["name"] for c in TABLES[table]["columns"]].index(name) + 1)


def R(table, name):
    """A data column, below its header: never counts the header (COUNTIF ignores case)."""
    c = col(table, name)
    return f"{table}!${c}${FIRST}:${c}${LAST}"


def N(table):
    return f"COUNTA({R(table, TABLES[table]['columns'][0]['name'])})"


# ---- Per-row formulas for computed columns; {r} is the row ----
def formulas():
    e = lambda name: f"${col('elements', name)}{{r}}"
    return {
        ("issues", "pages"): f'=IF($A{{r}}="","",COUNTIF({R("pages","issue_id")},$A{{r}}))',
        ("issues", "pages_ready"): f'=IF($A{{r}}="","",COUNTIFS({R("pages","issue_id")},$A{{r}},{R("pages","ready")},"Ready"))',
        ("pages", "panels"): f'=IF($A{{r}}="","",COUNTIF({R("panels","page_id")},$A{{r}}))',
        ("pages", "blocking"): f'=IF($A{{r}}="","",COUNTIFS({R("appearances","page_id")},$A{{r}},{R("appearances","approved")},"no"))',
        ("pages", "ready"): f'=IF($A{{r}}="","",IF(${col("pages","blocking")}{{r}}=0,"Ready","Blocked"))',
        ("elements", "frequency"): f'=IF($A{{r}}="","",COUNTIF({R("appearances","element_id")},$A{{r}}))',
        # Unapproved elements rank by how often they appear; story-critical first; earlier rows break ties.
        ("elements", "priority"): f'=IF($A{{r}}="","",IF({e("design_status")}="approved",0,{e("frequency")}+IF({e("story_critical")}="yes",1000,0)+1-ROW()/100000))',
        ("appearances", "page_id"): '=IF($A{r}="","",LEFT($A{r},LEN($A{r})-3))',
        ("appearances", "approved"): f'=IF($A{{r}}="","",IF(IFERROR(INDEX({R("elements","design_status")},MATCH(${col("appearances","element_id")}{{r}},{R("elements","element_id")},0)),"none")="approved","yes","no"))',
    }


# Top unapproved element, k-th by priority (blank when none)
def top(k, field):
    pr = R("elements", "priority")
    return f'IFERROR(IF(LARGE({pr},{k})<=0,"",INDEX({R("elements", field)},MATCH(LARGE({pr},{k}),{pr},0))),"")'


GUIDE = {
    "series": ("The series.", "Everything else hangs off it.", "One row. Add trim and colour now; they decide rendering cost later."),
    "issues": ("One row per issue.", "How many pages of each issue are ready to draw.", "Filled when a script is read in. Move the status along as the issue progresses."),
    "pages": ("Every page, from the script.", "Ready: every element on it has an approved design. Blocked: the artist will stall.", "Filled from the script. Fix setting and notes here; never type in ready or blocking."),
    "panels": ("Every panel. Same panel_id as Panel Foundry.", "Over 35 words of lettering crowds a panel.", "Filled from the script. Re-read the script after edits rather than typing here."),
    "elements": ("Everything drawn more than once.", "Priority decides what to design and rehearse first.", "Characters arrive from the script. Add places, props and vehicles. Set design_status to approved only when signed off."),
    "appearances": ("Which elements appear in which panel.", "This is what makes pages ready or blocked.", "Speakers arrive from the script. Add other elements per panel and mark them confirmed."),
    "prep": ("What each element needs before it is drawn.", "Research: don't know what it looks like. Design: haven't decided. Construction: don't know how it fits. Practice: can't draw it reliably yet.", "One row per element per kind of preparation still needed."),
    "people": ("The team.", "Every approval has one owner.", "One row per person, with the gates they sign off."),
}


# ---- Status bands: (label, formula, number format, state), and a 'Next' line ----
def bands():
    pr, ds = R("pages", "ready"), R("elements", "design_status")
    roles = R("people", "role")
    missing = "&".join(f'IF(COUNTIF({roles},"{x}")=0,"{x} · ","")' for x in ("writer", "artist", "colorist", "letterer"))
    return {
        "series": ([("ISSUES", f"={N('issues')}", "0", "info"), ("PAGES", f"={N('pages')}", "0", "info"),
                    ("ELEMENTS", f"={N('elements')}", "0", "info")],
                   f'=IF({N("series")}=0,"Next: add the series name, trim and colour.","Next: check trim and colour; they set how much rendering each page can afford.")'),
        "issues": ([("ISSUES", f"={N('issues')}", "0", "info"),
                    ("PAGES READY", f'=IF({N("pages")}=0,0,COUNTIF({pr},"Ready")/{N("pages")})', "0%", "good"),
                    ("PAGES BLOCKED", f'=COUNTIF({pr},"Blocked")', "0", "bad")],
                   f'=IF({N("issues")}=0,"Next: read a script in to create the issue.","Next: move each issue\'s status along as it progresses.")'),
        "pages": ([("PAGES", f"={N('pages')}", "0", "info"), ("READY", f'=COUNTIF({pr},"Ready")', "0", "good"),
                   ("BLOCKED", f'=COUNTIF({pr},"Blocked")', "0", "bad"),
                   ("READY %", f'=IF({N("pages")}=0,0,COUNTIF({pr},"Ready")/{N("pages")})', "0%", "good")],
                  f'=IF(COUNTIF({pr},"Blocked")=0,IF({N("pages")}=0,"Next: read a script in.","Every page is ready to draw."),"Next: approve "&{top(1,"name")}&" first. It appears in "&{top(1,"frequency")}&" panels.")'),
        "panels": ([("PANELS", f"={N('panels')}", "0", "info"),
                    ("AVG WORDS", f'=IFERROR(ROUND(AVERAGE({R("panels","words")}),0),0)', "0", "idle"),
                    ("CROWDED", f'=COUNTIF({R("panels","words")},">35")', "0", "warn")],
                   f'=IF(COUNTIF({R("panels","words")},">35")=0,"Lettering fits: no panel is over 35 words.","Next: trim lettering on the red panels, or give them more room.")'),
        "elements": ([("ELEMENTS", f"={N('elements')}", "0", "info"), ("APPROVED", f'=COUNTIF({ds},"approved")', "0", "good"),
                      ("IN PROGRESS", f'=COUNTIF({ds},"designing")+COUNTIF({ds},"researching")', "0", "warn"),
                      ("NOT STARTED", f'=COUNTIF({ds},"none")', "0", "bad")],
                     f'=IF({top(1,"name")}="",IF({N("elements")}=0,"Next: read a script in.","Every element is approved."),"Next: design "&{top(1,"name")}&" first ("&{top(1,"frequency")}&" panels). Then add the places, props and vehicles the script needs.")'),
        "appearances": ([("APPEARANCES", f"={N('appearances')}", "0", "info"),
                         ("NOT APPROVED", f'=COUNTIF({R("appearances","approved")},"no")', "0", "bad"),
                         ("TO CONFIRM", f'=COUNTIF({R("appearances","confirmed")},"no")', "0", "warn")],
                        f'=IF(COUNTIF({R("appearances","confirmed")},"no")>0,"Next: confirm the amber rows, or delete them.","Next: add the places, props and vehicles each panel shows.")'),
        "prep": ([("TO DO", f'=COUNTIF({R("prep","status")},"to do")', "0", "idle"), ("DOING", f'=COUNTIF({R("prep","status")},"doing")', "0", "info"),
                  ("DONE", f'=COUNTIF({R("prep","status")},"done")', "0", "good"),
                  ("OVERDUE", f'=COUNTIFS({R("prep","due")},"<"&TODAY(),{R("prep","status")},"<>done")', "0", "bad")],
                 f'=IF({N("prep")}=0,"Next: add prep for the top elements on the Dashboard (research, design, construction, practice).","Next: finish overdue prep first, then what is due soonest.")'),
        "people": ([("PEOPLE", f"={N('people')}", "0", "info")],
                   f'=IF({missing}="","Next: list the gates each person signs off.","Next: add "&{missing})'),
    }


def status_band(ws, table, accent, tint, ncols):
    """Rows 1-6 on every data tab: title, Next line, KPI tiles, how-to hint. Frozen with the header row."""
    kpis, nxt = bands()[table]
    width = max(ncols, len(kpis))
    title = ws.cell(row=1, column=1, value=table.upper())
    title.font = f(15, accent, bold=True)
    title.alignment = Alignment(vertical="center")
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
        bg, fg = STATE[state]
        a = ws.cell(row=4, column=1 + i, value=label)
        b = ws.cell(row=5, column=1 + i, value=formula)
        a.font, b.font = f(7, fg, bold=True), f(18, fg, bold=True)
        b.number_format = fmt
        for cell in (a, b):
            cell.fill = fill(bg)
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[4].height = 16
    ws.row_dimensions[5].height = 30
    hint = ws.cell(row=6, column=1, value=f"How to use it: {GUIDE[table][2]}   Coloured headers: type here.  Dark headers: formulas, leave alone.")
    hint.font = f(8, MUTED, italic=True)
    hint.alignment = Alignment(vertical="center")
    ws.row_dimensions[6].height = 20


def data_tab(wb, table, data, calc):
    spec, (accent, tint) = TABLES[table], GROUPS[GROUP_OF[table]]
    cols = spec["columns"]
    ws = wb.create_sheet(table)
    ws.sheet_properties.tabColor = accent
    ws.sheet_view.showGridLines = False
    for i, c in enumerate(cols, 1):
        ws.column_dimensions[get_column_letter(i)].width = WIDTH.get(c["name"], max(13, len(c["name"]) + 5))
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
        letter = get_column_letter(c_i)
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
        for value, state in STATE_OF_VALUE.get(c["name"], {}).items():
            bg, fg = STATE[state]
            ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{value}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
        if c["name"] in ("frequency", "panels"):
            ws.conditional_formatting.add(rng, DataBarRule(start_type="num", start_value=0, end_type="max", color=accent))
        if c["name"] == "words":
            bg, fg = STATE["bad"]
            ws.conditional_formatting.add(rng, CellIsRule(operator="greaterThan", formula=["35"], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
        if c["name"] in ("blocking", "priority"):
            ws.conditional_formatting.add(rng, CellIsRule(operator="greaterThan", formula=["0"], font=Font(name=FONT, color=STATE["bad"][1], bold=True)))
    if table == "pages":  # tint the whole row of a blocked page
        ws.conditional_formatting.add(f"A{FIRST}:{get_column_letter(len(cols))}{last}",
                                      FormulaRule(formula=[f'${col("pages","ready")}{FIRST}="Blocked"'], fill=fill("FFF7F7")))
    ws.freeze_panes = f"B{FIRST}"
    ws.auto_filter.ref = f"A{HR}:{get_column_letter(len(cols))}{last}"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = f"{HR}:{HR}"
    ws.print_area = f"A1:{get_column_letter(len(cols))}{FIRST + max(len(data), 1) - 1}"
    ws.oddFooter.right.text = "Page &P of &N"


# ---- Dashboard: a 24-column grid ----
GRID = 24


def dashboard(ws):
    ws.title = "Dashboard"
    ws.sheet_view.showGridLines = False
    ws.sheet_properties.tabColor = INK
    ws.column_dimensions["A"].width = 2
    for c in range(2, GRID + 2):
        ws.column_dimensions[get_column_letter(c)].width = 5.2
    L = get_column_letter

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

    steps = [  # (done when, step, tab): the checklist, and the source of the Next step line
        (f"{pages}>0", "Read the script in", "pages"),
        (f"{N('people')}>0", "Add the team and who signs off", "people"),
        (f'COUNTA({R("elements","element_id")})-COUNTIF({R("elements","kind")},"character")>0', "Add the places, props and vehicles the script needs", "elements"),
        (f"{N('prep')}>0", "Plan prep for the top priorities", "prep"),
        (f'COUNTIF({ds},"approved")>0', "Approve the first design", "elements"),
        (f'AND({pages}>0,COUNTIF({pr},"Blocked")=0)', "Get every page ready to draw", "pages"),
    ]
    nxt = "=" + "".join(f'IF(NOT({t}),"NEXT STEP:  {s}   →  {tab} tab",' for t, s, tab in steps) + '"Every page is ready. Draw."' + ")" * len(steps)
    block(5, 2, GRID + 1, nxt, f(12, WHITE, bold=True), bg=INK, align=Alignment(vertical="center", indent=1), height=32)

    cards = [
        ("PAGES READY", f'=IF({pages}=0,0,COUNTIF({pr},"Ready")/{pages})', "0%", "good", f'=COUNTIF({pr},"Ready")&" of "&{pages}&" pages"'),
        ("PAGES BLOCKED", f'=COUNTIF({pr},"Blocked")', "0", "bad", '="need a design before drawing"'),
        ("DESIGNS APPROVED", f'=COUNTIF({ds},"approved")', "0", "info", f'="of "&{N("elements")}&" elements"'),
        ("CROWDED PANELS", f'=COUNTIF({R("panels","words")},">35")', "0", "warn", '="over 35 words of lettering"'),
    ]
    for i, (label, formula, fmt, state, sub) in enumerate(cards):
        c1 = 2 + i * 6
        bg, fg = STATE[state]
        block(7, c1, c1 + 4, label, f(8, fg, bold=True), bg, Alignment(horizontal="center", vertical="center"), 18)
        v = block(8, c1, c1 + 4, formula, f(26, fg, bold=True), bg, Alignment(horizontal="center", vertical="center"), 44)
        v.number_format = fmt
        block(9, c1, c1 + 4, sub, f(8, fg), bg, Alignment(horizontal="center", vertical="center"), 18)

    section(11, "PAGE STRIP   ·   green: ready to draw   ·   red: blocked   ·   the pages tab shows what blocks each one")
    for k in range(48):
        r, c = 12 + k // GRID, 2 + k % GRID
        cell = ws.cell(row=r, column=c, value=f'=IFERROR(IF(INDEX({R("pages","page")},{k + 1})="","",INDEX({R("pages","page")},{k + 1})),"")')
        cell.font = f(9, INK, bold=True)
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = Border(left=Side(style="thin", color=WHITE), right=Side(style="thin", color=WHITE))
        for value, state in (("Ready", "good"), ("Blocked", "bad")):
            bg, fg = STATE[state]
            ws.conditional_formatting.add(f"{L(c)}{r}", FormulaRule(formula=[f'IFERROR(INDEX({R("pages","ready")},{k + 1}),"")="{value}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))
    ws.row_dimensions[12].height = ws.row_dimensions[13].height = 26

    section(15, "DESIGN THESE FIRST   ·   not yet approved, most panels first, story-critical on top")
    heads = [("#", 2, 2), ("ELEMENT", 3, 10), ("KIND", 11, 14), ("PANELS", 15, 17), ("STATUS", 18, 21), ("CRITICAL", 22, 25)]
    for h, c1, c2 in heads:
        block(16, c1, c2, h, f(8, MUTED, bold=True))
    for k in range(1, 6):
        r = 16 + k
        vals = [f'=IF({top(k, "name")}="","",{k})', f"={top(k, 'name')}", f"={top(k, 'kind')}", f"={top(k, 'frequency')}",
                f"={top(k, 'design_status')}", f"={top(k, 'story_critical')}"]
        for (h, c1, c2), v in zip(heads, vals):
            block(r, c1, c2, v, f(10, INK, bold=h == "ELEMENT"), align=Alignment(vertical="center", horizontal="left" if h in ("ELEMENT", "KIND") else "center"))
            for c in range(c1, c2 + 1):
                ws.cell(row=r, column=c).border = HAIRLINE
        ws.row_dimensions[r].height = 20
        for c1, value, state in ((18, "none", "idle"), (18, "researching", "warn"), (18, "designing", "info"), (22, "yes", "bad")):
            bg, fg = STATE[state]
            ws.conditional_formatting.add(f"{L(c1)}{r}", CellIsRule(operator="equal", formula=[f'"{value}"'], fill=fill(bg), font=Font(name=FONT, color=fg, bold=True)))

    section(23, "GETTING STARTED   ·   ticks itself as you go")
    for i, (test, text, tab) in enumerate(steps):
        r = 24 + i
        mark = ws.cell(row=r, column=2, value=f'=IF({test},"✓","○")')
        mark.alignment = Alignment(horizontal="center", vertical="center")
        mark.font = f(12, MUTED, bold=True)
        ws.conditional_formatting.add(f"B{r}", CellIsRule(operator="equal", formula=['"✓"'], fill=fill(STATE["good"][0]), font=Font(name=FONT, color=STATE["good"][1], bold=True)))
        block(r, 3, 18, f"{i + 1}.  {text}", f(10, INK), align=Alignment(vertical="center", indent=1))
        link = block(r, 19, 25, f"open {tab} →", f(9, GROUPS[GROUP_OF[tab]][0], bold=True))
        link.hyperlink = f"#'{tab}'!A1"
        ws.conditional_formatting.add(f"C{r}", FormulaRule(formula=[f'$B${r}="✓"'], font=Font(name=FONT, color=MUTED, strike=True)))
        ws.row_dimensions[r].height = 20

    section(31, "HOW TO READ THIS BINDER")
    legend = [(GROUPS["story"][0], WHITE, "Blue tabs", "The script: series, issues, pages, panels"),
              (GROUPS["elements"][0], WHITE, "Violet tabs", "What must be drawn, and what it needs"),
              (GROUPS["team"][0], WHITE, "Teal tab", "The team and who signs off"),
              (INK, WHITE, "Dark headers", "Formulas. Never type in these columns"),
              (STATE["good"][0], STATE["good"][1], "Green", "Ready, approved, done"),
              (STATE["bad"][0], STATE["bad"][1], "Red", "Blocked, not approved, crowded, overdue"),
              (STATE["warn"][0], STATE["warn"][1], "Amber", "In progress, or needs confirming")]
    for i, (bg, fg, name, meaning) in enumerate(legend):
        r = 32 + i
        block(r, 2, 6, name, f(9, fg, bold=True), bg, Alignment(vertical="center", indent=1))
        block(r, 8, GRID + 1, meaning, f(9, INK))
    block(40, 2, GRID + 1, "Google Sheets: File > Import > Upload > Replace spreadsheet.   IDs are permanent: rename things freely, never change an ID.   Every tab has its own status line at the top.", f(8, MUTED, italic=True), height=24)

    section(42, "THE TABS   ·   click a name to open it")
    for i, (table, (what, why, how)) in enumerate(GUIDE.items()):
        r = 43 + i
        accent = GROUPS[GROUP_OF[table]][0]
        name = block(r, 2, 5, table, f(10, accent, bold=True), align=Alignment(vertical="top", indent=1))
        name.hyperlink = f"#'{table}'!A1"
        block(r, 6, 11, what, f(9), align=Alignment(vertical="top", wrap_text=True))
        block(r, 12, 18, why, f(9), align=Alignment(vertical="top", wrap_text=True))
        block(r, 19, GRID + 1, how, f(9, MUTED), align=Alignment(vertical="top", wrap_text=True))
        for c in range(2, GRID + 2):
            ws.cell(row=r, column=c).border = HAIRLINE
        ws.row_dimensions[r].height = 46
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = f"A1:{L(GRID + 1)}{42 + len(GUIDE)}"


def build(rows_by_table, out, example=False):
    wb = Workbook()
    dashboard(wb.active)
    calc = formulas()
    for table, spec in TABLES.items():
        data = rows_by_table.get(table, [])
        if example and not data:
            data = [{c["name"]: c.get("example", "") for c in spec["columns"]}]
        data_tab(wb, table, data, calc)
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
