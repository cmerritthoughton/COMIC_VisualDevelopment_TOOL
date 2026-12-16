#!/usr/bin/env node
// Vendors Panel Foundry's script reader into this repo (ADR-003).
//
//   node packages/script-reader/sync.mjs <path to a COMIC_FOUNDRY checkout> [git ref, default HEAD]
//   node packages/script-reader/sync.mjs --check <path> [ref]   report drift only; exit 1 if the vendored
//                                                               copy differs from that ref
//
// 1. Copies app/scriptReader.ts and app/script.ts at that ref, byte for byte, into src/.
// 2. Runs that reader against every fixture. If any fixture fails, nothing is vendored.
// 3. Bundles src/ into dist/script-reader.js: one plain ES module, types stripped, that any
//    single-file HTML tool can inline.
// 4. Records the source commit and file hashes in VENDOR.json.
//
// Panel Foundry is private; the checkout is read locally with git, never over the network.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { runFixtures } from "./test/fixtures.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2), check = argv[0] === "--check";
const [repo, ref = "HEAD"] = check ? argv.slice(1) : argv;
if (!repo) { console.error("Usage: node sync.mjs <path to COMIC_FOUNDRY> [ref]"); process.exit(2); }

const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" });
const commit = git("rev-parse", ref).trim();
const FILES = ["app/scriptReader.ts", "app/script.ts"];

// 1. Read the files at the ref into a scratch folder first.
const scratch = mkdtempSync(join(tmpdir(), "script-reader-"));
const copies = FILES.map(path => {
  let text;
  try { text = execFileSync("git", ["-C", repo, "show", `${commit}:${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); }
  catch { console.error(`COMIC_FOUNDRY ${commit.slice(0, 7)} has no ${path}. The reader was extracted in COMIC_FOUNDRY #302; use a commit that includes it.`); rmSync(scratch, { recursive: true }); process.exit(2); }
  const name = path.split("/").pop();
  writeFileSync(join(scratch, name), text);
  return { path, name, text, sha256: createHash("sha256").update(text).digest("hex") };
});
if (check) {
  const vendored = JSON.parse(readFileSync(join(here, "VENDOR.json"), "utf8"));
  const drift = copies.filter(c => vendored.files.find(f => f.path === c.path)?.sha256 !== c.sha256);
  rmSync(scratch, { recursive: true });
  if (!drift.length) { console.log(`In step: vendored copy matches COMIC_FOUNDRY ${commit.slice(0, 7)}.`); process.exit(0); }
  console.log(`Drift: ${drift.map(c => c.path).join(", ")} changed since ${vendored.commit.slice(0, 7)}. Run sync.mjs to re-vendor.`);
  process.exit(1);
}
const reader = copies.find(c => c.name === "scriptReader.ts").text;
const imports = [...reader.matchAll(/^import .* from "(.+)";$/gm)].map(m => m[1]);
if (imports.some(i => i !== "./script.ts")) throw new Error(`scriptReader.ts imports more than script.ts: ${imports.join(", ")}`);

// 2. Bundle the scratch copy and test it before touching src/.
const bundle = async outfile => build({ entryPoints: [join(scratch, "scriptReader.ts")], bundle: true, format: "esm", platform: "neutral", outfile, logLevel: "silent", legalComments: "none" });
const trial = join(scratch, "trial.js");
await bundle(trial);
const result = await runFixtures(await import(pathToFileURL(trial).href));
if (result.failed.length) {
  console.error(`Panel Foundry ${commit.slice(0, 7)} fails ${result.failed.length} fixture(s); nothing vendored:`);
  for (const f of result.failed) console.error(`  ${f.name}: ${f.why}`);
  rmSync(scratch, { recursive: true }); process.exit(1);
}

// 3. Vendor.
for (const c of copies) writeFileSync(join(here, "src", c.name), c.text);
await bundle(join(here, "dist", "script-reader.js"));
const header = `// VENDORED from COMIC_FOUNDRY ${commit} by packages/script-reader/sync.mjs. Do not edit: change Panel Foundry, then re-sync.\n`;
const dist = join(here, "dist", "script-reader.js");
// Drop esbuild's source-path comments: they name a scratch folder that changes on every sync.
writeFileSync(dist, header + readFileSync(dist, "utf8").replace(/^\/\/ .*\.ts\n/gm, ""));
writeFileSync(join(here, "VENDOR.json"), JSON.stringify({
  source: "cmerritthoughton/COMIC_FOUNDRY", commit, synced: new Date().toISOString().slice(0, 10),
  files: copies.map(({ path, sha256 }) => ({ path, sha256 })), fixtures: result.passed.length,
}, null, 2) + "\n");
rmSync(scratch, { recursive: true });
console.log(`Vendored COMIC_FOUNDRY ${commit.slice(0, 7)}; ${result.passed.length} fixtures pass.`);
