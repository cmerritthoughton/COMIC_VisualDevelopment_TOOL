// Conformance fixtures (ADR-003): every script reader must turn each fixture into its expected JSON.
//
//   node test/fixtures.mjs                      check the vendored reader against fixtures/
//   node test/fixtures.mjs --private <folder>    also check scripts kept out of git (e.g. Nuns); expected
//                                                JSON sits next to each script as <name>.expected.json
//   node test/fixtures.mjs --update              rewrite expected JSON from the vendored reader. Only when
//                                                a reading change is intended, and review the diff.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(here, "..", "fixtures");
const SCRIPT = /\.(fdx|fountain|txt)$/i;

/** What every reader must agree on: pages, panels, notes, and each line's kind, speaker, words, and modifiers. */
export function normalize(script) {
  return {
    format: script.format,
    pages: script.pages.map(p => ({
      page: p.page, notes: p.notes, ...(p.chapter !== undefined ? { chapter: p.chapter } : {}), ...(p.setting ? { setting: p.setting } : {}),
      panels: p.panels.map(pn => ({ panel: pn.panel, notes: pn.notes, lines: pn.lines.map(l => Object.fromEntries(Object.entries(l).sort(([a], [b]) => a.localeCompare(b)))) })),
    })),
    warnings: script.warnings,
  };
}

const cases = (folder, expectedFor) => readdirSync(folder).filter(f => SCRIPT.test(f)).sort().map(name => ({ name, path: join(folder, name), expected: expectedFor(name) }));
const publicCases = () => cases(FIXTURES, name => join(FIXTURES, "expected", `${name}.json`));
const privateCases = folder => cases(folder, name => join(folder, `${basename(name)}.expected.json`));

/** Runs a reader module (with readScriptFile) against fixtures. Returns { passed, failed }. */
export async function runFixtures(reader, list = publicCases(), { update = false } = {}) {
  const passed = [], failed = [];
  for (const c of list) {
    let got;
    try { got = normalize(reader.readScriptFile(c.name, readFileSync(c.path, "utf8"))); }
    catch (e) { failed.push({ name: c.name, why: `threw: ${e.message}` }); continue; }
    const text = JSON.stringify(got, null, 2) + "\n";
    if (update) { writeFileSync(c.expected, text); passed.push(c.name); continue; }
    if (!existsSync(c.expected)) { failed.push({ name: c.name, why: "no expected JSON" }); continue; }
    if (readFileSync(c.expected, "utf8") === text) passed.push(c.name);
    else failed.push({ name: c.name, why: firstDifference(JSON.parse(readFileSync(c.expected, "utf8")), got) });
  }
  return { passed, failed };
}

function firstDifference(a, b, path = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = firstDifference(a[k], b[k], `${path}.${k}`); if (d) return d; }
  }
  return `${path || "(root)"}: expected ${JSON.stringify(a)?.slice(0, 80)}, got ${JSON.stringify(b)?.slice(0, 80)}`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), update = args.includes("--update");
  const reader = await import(pathToFileURL(join(here, "..", "dist", "script-reader.js")).href);
  let list = publicCases();
  const p = args.indexOf("--private");
  if (p >= 0) list = list.concat(privateCases(args[p + 1]));
  const { passed, failed } = await runFixtures(reader, list, { update });
  for (const f of failed) console.error(`FAIL ${f.name}: ${f.why}`);
  console.log(`${update ? "updated" : "passed"} ${passed.length}, failed ${failed.length}`);
  process.exit(failed.length ? 1 : 0);
}
