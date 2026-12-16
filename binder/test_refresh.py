#!/usr/bin/env python3
"""Refresh must keep what people typed (spec/REFRESH.md). Runs on a public fixture; used in CI.

    python3 binder/test_refresh.py
"""
import subprocess, sys, tempfile
from pathlib import Path
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "binder"))
from build_binder import FIRST  # noqa: E402

FIXTURE = ROOT / "packages/script-reader/fixtures/fd-comic-template.fdx"
tmp = Path(tempfile.mkdtemp())
run = lambda *a: subprocess.run(a, check=True, capture_output=True, text=True).stdout

# 1. The script so far: pages 1 and 2-3 (cut before PAGE 4).
full = FIXTURE.read_text()
cut = full.index('<Paragraph Type="Page"><Text>PAGE 4:')
(tmp / "partial.fdx").write_text(full[:cut] + full[full.index("</Content>"):])
tool = str(ROOT / "tools/script-to-binder/script-to-binder.mjs")
run("node", tool, str(tmp / "partial.fdx"), "--issue", "1", "--series", "SER-TEST", "--page-target", "12", "--out", str(tmp / "csv1"))
run(sys.executable, str(ROOT / "binder/build_binder.py"), str(tmp / "csv1"), str(tmp / "v1.xlsx"))

# 2. People work in the Binder.
wb = load_workbook(tmp / "v1.xlsx")
e, a = wb["elements"], wb["appearances"]
ids = {e.cell(row=r, column=2).value: r for r in range(FIRST, FIRST + 10) if e.cell(row=r, column=1).value and not str(e.cell(row=r, column=1).value).startswith("=")}
assert set(ids) == {"Ida", "Walt"}, ids
e.cell(row=ids["Ida"], column=5, value="approved")
free = max(ids.values()) + 1
for c, v in enumerate(["ENV-001", "Lighthouse gallery", "location", "gallery", "designing", "yes"], 1):
    e.cell(row=free, column=c, value=v)
r = FIRST
while a.cell(row=r, column=1).value and not str(a.cell(row=r, column=1).value).startswith("="):
    r += 1
for c, v in enumerate(["ISS-001-P02-02", "ENV-001", "manual", "yes"], 1):
    a.cell(row=r, column=c, value=v)
wb["pages"].cell(row=FIRST, column=5, value="Lighthouse rock, dusk")
docs = wb["documents"]
for r in range(FIRST, FIRST + 40):
    if docs.cell(row=r, column=3).value == "TREATMENT":
        docs.cell(row=r, column=7, value=3)                      # version 3
        docs.cell(row=r, column=9, value="sent")                 # status
        docs.cell(row=r, column=12, value="Drive/Pitch/")        # location
wb.save(tmp / "v1-edited.xlsx")

# 3. More pages scripted; refresh.
run("node", tool, str(FIXTURE), "--issue", "1", "--series", "SER-TEST", "--out", str(tmp / "csv2"))
report = run(sys.executable, str(ROOT / "binder/refresh_binder.py"), "--binder", str(tmp / "v1-edited.xlsx"), "--csv", str(tmp / "csv2"), "--out", str(tmp / "v2.xlsx"))

wb = load_workbook(tmp / "v2.xlsx")
rows = lambda t: [[c.value for c in row] for row in wb[t].iter_rows(min_row=FIRST) if row[0].value and not str(row[0].value).startswith("=")]
els = {r[1]: r for r in rows("elements")}
assert els["Ida"][0] == "CHR-001" and els["Ida"][4] == "approved", "approved element keeps its ID and status"
assert els["Lighthouse gallery"][0] == "ENV-001" and els["Lighthouse gallery"][5] == "yes", "hand-added element survives"
assert ["ISS-001-P02-02", "ENV-001", "manual", "yes"] == rows("appearances")[-1][:4], "hand-placed appearance survives"
assert [r[0] for r in rows("pages")] == ["ISS-001-P01", "ISS-001-P02", "ISS-001-P04"], "new page arrives"
assert rows("pages")[0][4] == "Lighthouse rock, dusk", "typed setting survives"
assert rows("issues")[0][4] == 12, "page target survives"
assert "New page ISS-001-P04." in report, report
t = next(r for r in rows("documents") if r[2] == "TREATMENT")
assert (t[6], t[8], t[11]) == (3, "sent", "Drive/Pitch/"), "document version, status and location survive"
assert len(rows("documents")) == 30, "no duplicate documents"
print("refresh test: all pass")
