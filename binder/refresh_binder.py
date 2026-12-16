#!/usr/bin/env python3
"""Refreshes a Series Binder from a re-exported script without losing what people typed (spec/REFRESH.md).

    python binder/refresh_binder.py --binder "Current Binder.xlsx" --csv new-csv --out "Refreshed Binder.xlsx"

--binder  the Binder as people last saved it (from Google Sheets: File > Download > Microsoft Excel)
--csv     the folder script-to-binder.mjs just wrote from the newly exported script
--out     the refreshed Binder; also writes <out>.refresh.txt, a short report of what changed
"""
import argparse, re, sys
from pathlib import Path
from openpyxl import load_workbook

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_binder import FIRST, HR, TABLES, build, read_csvs  # noqa: E402


def read_binder(path):
    """Typed values from every data tab: header row 7, data from row 8, stopping at the first empty ID."""
    wb = load_workbook(path)  # formulas stay strings; typed cells are values
    out = {}
    for table, spec in TABLES.items():
        if table not in wb.sheetnames:
            out[table] = []
            continue
        ws = wb[table]
        heads = [ws.cell(row=HR, column=c).value for c in range(1, ws.max_column + 1)]
        rows = []
        for r in range(FIRST, ws.max_row + 1):
            first = ws.cell(row=r, column=1).value
            if first in (None, "") or (isinstance(first, str) and first.startswith("=")):
                break
            row = {}
            for c, h in enumerate(heads, 1):
                v = ws.cell(row=r, column=c).value
                if h and not (isinstance(v, str) and v.startswith("=")):
                    row[h] = "" if v is None else v
            rows.append(row)
        out[table] = rows
    return out


norm = lambda s: re.sub(r"\s+", " ", str(s or "")).strip().upper()


def refresh(old, new):
    report = []
    merged = {t: [] for t in TABLES}

    # People-owned tables: keep as they are.
    for t in ("series", "prep", "people"):  # documents handled below
        merged[t] = old.get(t) or new.get(t, [])

    # Issues: keep what people typed; take the script file and read date from the new script.
    issues = {r["issue_id"]: dict(r) for r in old.get("issues", [])}
    for r in new.get("issues", []):
        if r["issue_id"] in issues:
            issues[r["issue_id"]].update({k: r[k] for k in ("script_file", "script_read") if r.get(k)})
        else:
            issues[r["issue_id"]] = r
            report.append(f"New issue {r['issue_id']}.")
    merged["issues"] = list(issues.values())

    # Documents: people-owned. Add any standard document type the Binder does not have yet.
    docs = [dict(r) for r in old.get("documents", [])]
    have = {(str(d.get("scope")), d.get("type")) for d in docs}
    top = max([int(str(d["doc_id"]).split("-")[1]) for d in docs if str(d.get("doc_id", "")).startswith("DOC-")], default=0)
    for d in new.get("documents", []):
        if (str(d.get("scope")), d.get("type")) not in have:
            top += 1
            docs.append({**d, "doc_id": f"DOC-{top:03d}"})
            report.append(f"New document to track: {d.get('title')} ({d.get('scope')}).")
    merged["documents"] = docs

    # Elements: never deleted, IDs never change. Match each new speaker by name or alias.
    elements = [dict(r) for r in old.get("elements", [])]
    index = {}
    for e in elements:
        for name in [e.get("name", "")] + str(e.get("aliases", "")).split(";"):
            if norm(name):
                index.setdefault(norm(name), e["element_id"])
    def next_id(prefix):
        nums = [int(e["element_id"].split("-")[1]) for e in elements if str(e["element_id"]).startswith(prefix + "-")]
        return f"{prefix}-{max(nums, default=0) + 1:03d}"
    remap = {}
    for e in new.get("elements", []):
        keys = [norm(e.get("name")), *(norm(a) for a in str(e.get("aliases", "")).split(";"))]
        found = next((index[k] for k in keys if k in index), None)
        if found:
            remap[e["element_id"]] = found
        else:
            nid = next_id(e["element_id"].split("-")[0])
            remap[e["element_id"]] = nid
            elements.append({**e, "element_id": nid})
            for k in keys:
                if k:
                    index[k] = nid
            report.append(f"New {e.get('kind', 'element')}: {e.get('name')} ({nid}).")
    first = {}
    for a in new.get("appearances", []):
        first.setdefault(remap.get(a["element_id"], a["element_id"]), a["panel_id"])
    for e in elements:
        if e["element_id"] in first:
            e["first_panel"] = first[e["element_id"]]
    merged["elements"] = elements

    # Pages and panels: from the script, keeping a setting someone typed.
    settings = {r["page_id"]: r.get("setting") for r in old.get("pages", []) if r.get("setting")}
    old_pages = {r["page_id"] for r in old.get("pages", [])}
    pages = []
    for r in new.get("pages", []):
        if r["page_id"] in settings and not r.get("setting"):
            r = {**r, "setting": settings[r["page_id"]]}
        if r["page_id"] not in old_pages:
            report.append(f"New page {r['page_id']}.")
        pages.append(r)
    merged["pages"] = pages
    merged["panels"] = new.get("panels", [])
    panels = {r["panel_id"] for r in merged["panels"]}
    old_panels = {r["panel_id"] for r in old.get("panels", [])}
    gone = sorted(old_panels - panels)
    if gone:
        report.append(f"Panels no longer in the script: {', '.join(gone)}.")

    # Appearances: speakers from the script; everything people added survives if its panel still exists.
    appearances = [{**a, "element_id": remap.get(a["element_id"], a["element_id"])} for a in new.get("appearances", [])]
    for a in old.get("appearances", []):
        if a.get("source") == "speaker":
            continue
        if a["panel_id"] in panels:
            appearances.append(a)
        else:
            report.append(f"Re-place by hand: {a['element_id']} was in {a['panel_id']}, which is no longer in the script.")
    merged["appearances"] = appearances
    return merged, report


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--binder", required=True)
    ap.add_argument("--csv", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    merged, report = refresh(read_binder(a.binder), read_csvs(a.csv))
    build(merged, a.out)
    Path(a.out + ".refresh.txt").write_text("\n".join(report or ["No changes beyond the script itself."]) + "\n")
    print(f"Wrote {a.out}")
    print("\n".join(report or ["No changes beyond the script itself."]))
