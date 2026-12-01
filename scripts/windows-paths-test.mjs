#!/usr/bin/env node
// Compiles tests/fixtures/winpaths with absolute and relative entry and -d
// paths, in the platform's own and in forward-slash spelling, and runs each
// output. On Windows this is where `-d=C:\x` used to land in `<cwd>/C:\x`
// and Node's backslash paths broke the library search
// (.github/workflows/windows-paths.yml runs it on windows-latest).
//
//   node scripts/windows-paths-test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rgrc = path.join(root, "dist", "rgrc.js");
const entryRel = "tests/fixtures/winpaths/Main.rgr";
const entryAbs = path.join(root, "tests", "fixtures", "winpaths", "Main.rgr");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rgr-winpaths-"));
const fwd = (p) => p.split(path.sep).join("/");
const want = ["hello Windows ✓ äö", "a/c", "a/b"].join("\n");

const cases = [
  { name: "relative entry, absolute -d (native)", cwd: root, entry: entryRel, d: path.join(tmp, "a"), out: path.join(tmp, "a") },
  { name: "relative entry, absolute -d (forward slashes)", cwd: root, entry: entryRel, d: fwd(path.join(tmp, "b")), out: path.join(tmp, "b") },
  { name: "absolute entry (native), relative -d", cwd: tmp, entry: entryAbs, d: "c", out: path.join(tmp, "c") },
  { name: "absolute entry (forward slashes), absolute -d", cwd: tmp, entry: fwd(entryAbs), d: path.join(tmp, "d"), out: path.join(tmp, "d") },
];

let failed = 0;
for (const c of cases) {
  const r = spawnSync(process.execPath, [rgrc, "-l=es6", c.entry, "-nodecli", `-d=${c.d}`, "-o=main.js"], { cwd: c.cwd, encoding: "utf8" });
  const js = path.join(c.out, "main.js");
  let got = "";
  if (fs.existsSync(js)) {
    got = spawnSync(process.execPath, [js], { encoding: "utf8" }).stdout.replace(/\r\n/g, "\n").trim();
  }
  // nothing may be written under the working directory by an absolute -d
  const stray = fs.readdirSync(c.cwd).filter((n) => /^[A-Za-z]:/.test(n) || n === "C");
  const ok = got === want && stray.length === 0;
  console.log(`${ok ? "PASS" : "FAIL"} ${c.name}`);
  if (!ok) {
    failed++;
    console.log(`  rgrc ${c.entry} -d=${c.d} (cwd ${c.cwd}), exit ${r.status}`);
    console.log(`  expected ${js}: ${fs.existsSync(js) ? "written" : "missing"}`);
    if (stray.length) console.log(`  stray entries under cwd: ${stray.join(", ")}`);
    if (got) console.log(`  output: ${JSON.stringify(got)}`);
    console.log((r.stdout + r.stderr).split(/\r?\n/).filter((l) => l.trim()).slice(-15).map((l) => "  | " + l).join("\n"));
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `${failed} of ${cases.length} failed` : `all ${cases.length} passed`);
process.exit(failed ? 1 : 0);
