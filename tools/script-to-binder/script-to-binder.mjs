#!/usr/bin/env node
// Reads a comic script (Final Draft, Fountain or plain text) with the shared reader and writes
// one schema-v0.1 CSV per Binder table.
//
//   node tools/script-to-binder/script-to-binder.mjs <script> --issue 1 --series SER-TBC \
//        --series-title "Two Black Cats" --issue-title "Nuns of Corregidor" [--page-target 22] --out <folder>
//
// What it fills: series, issues, pages, panels, and characters from who speaks in each panel
// (elements + appearances, source "speaker", confirmed). Other tables are written with headers
// only. Proposed elements from panel descriptions arrive in H1.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const { readScriptFile } = await import(pathToFileURL(join(root, "packages/script-reader/dist/script-reader.js")).href);
const schema = JSON.parse(readFileSync(join(root, "schema/schema-v0.1.json"), "utf8"));

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const scriptPath = args.find(a => !a.startsWith("--") && !args[args.indexOf(a) - 1]?.startsWith("--"));
if (!scriptPath) { console.error("Usage: script-to-binder.mjs <script> --issue N --series SER-XXX [--series-title T] [--issue-title T] --out <folder>"); process.exit(2); }
const issueNumber = Number(opt("issue", "1")), seriesId = opt("series", "SER-NEW"), out = opt("out", "binder-csv");

export const pad = (n, w) => String(n).padStart(w, "0");
export const issueId = n => `ISS-${pad(n, 3)}`;
export const pageId = (issue, page) => `${issueId(issue)}-P${pad(page, page > 99 ? 3 : 2)}`;
export const panelId = (issue, page, panel) => `${pageId(issue, page)}-${pad(panel, 2)}`;

const script = readScriptFile(basename(scriptPath), readFileSync(scriptPath, "utf8"));
const SPOKEN = new Set(["speech", "thought", "whisper"]);
// "WALT (OP)" → "WALT": notes in parentheses are for the letterer, not part of who it is.
const characterName = speaker => speaker.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
const titleCase = s => s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, b, l) => b + l.toUpperCase());
const words = text => (text.trim() ? text.trim().split(/\s+/).length : 0);

const rows = Object.fromEntries(Object.keys(schema.tables).map(t => [t, []]));
rows.series.push({ series_id: seriesId, title: opt("series-title", ""), scs_ref: "" });
rows.issues.push({ issue_id: issueId(issueNumber), series_id: seriesId, number: issueNumber, title: opt("issue-title", ""), page_target: opt("page-target", ""), status: "breakdown", script_file: basename(scriptPath), script_read: new Date().toISOString().slice(0, 10) });

const characters = new Map(); // name → { id, first }
for (const p of script.pages) {
  const spreadTo = script.warnings.map(w => new RegExp(`^Pages ${p.page}–(\\d+) are written as a spread`).exec(w)?.[1]).find(Boolean);
  rows.pages.push({ page_id: pageId(issueNumber, p.page), issue_id: issueId(issueNumber), page: p.page, spread_to: spreadTo ?? "", setting: p.setting ?? "", notes: p.notes });
  for (const pn of p.panels) {
    const id = panelId(issueNumber, p.page, Number(pn.panel));
    rows.panels.push({ panel_id: id, page_id: pageId(issueNumber, p.page), panel: Number(pn.panel), description: pn.notes, lines: pn.lines.length, words: pn.lines.reduce((n, l) => n + words(l.text), 0) });
    const here = new Set();
    for (const line of pn.lines) {
      if (!SPOKEN.has(line.kind) || !line.speaker) continue;
      const name = characterName(line.speaker);
      if (!characters.has(name)) characters.set(name, { id: `CHR-${pad(characters.size + 1, 3)}`, first: id });
      here.add(characters.get(name).id);
    }
    for (const el of here) rows.appearances.push({ panel_id: id, element_id: el, source: "speaker", confirmed: "yes" });
  }
}
for (const [name, c] of characters) rows.elements.push({ element_id: c.id, name: titleCase(name), kind: "character", aliases: name, design_status: "none", story_critical: "no", first_panel: c.first });

// The standard documents an agent, publisher, printer or the team will ask for, all "needed" to start.
schema.document_types.forEach((d, i) => rows.documents.push({
  doc_id: `DOC-${pad(i + 1, 3)}`, scope: d.scope === "issue" ? issueId(issueNumber) : seriesId, type: d.code, title: d.label,
  category: d.category, version: 1, ext: d.ext, status: "needed", requested_by: d.requested_by, confidential: d.confidential,
}));

// CSV, schema column order, computed columns left blank for the Binder's formulas.
const cell = v => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
mkdirSync(out, { recursive: true });
for (const [table, def] of Object.entries(schema.tables)) {
  const cols = def.columns.map(c => c.name);
  writeFileSync(join(out, `${table}.csv`), [cols.join(","), ...rows[table].map(r => cols.map(c => cell(r[c])).join(","))].join("\n") + "\n");
}
writeFileSync(join(out, "warnings.txt"), script.warnings.join("\n") + "\n");
console.log(`${script.format}: ${rows.pages.length} pages, ${rows.panels.length} panels, ${rows.elements.length} characters, ${rows.appearances.length} appearances → ${out}/ (${script.warnings.length} warnings)`);
