#!/usr/bin/env node
// npm run test:changed — run the vitest files that a change can affect, not
// the whole suite.
//
// The changed files are the branch's diff from its merge base with
// origin/master, plus what is staged, unstaged and untracked. Each one picks
// tests by the rules below; a file no rule knows runs the whole suite, which
// is the safe answer to "I do not know what this touches".
//
//   tests/<name>.test.ts                 that file
//   tests/<anything else>, scripts/      the test files that name its path or file name
//                                        (a script no test names reaches none)
//   compiler/<a target's writer>         the test files that compile for that target
//   compiler/<anything else>, lib/       the whole suite
//   dist/rgrc.js, dist/*.rgr             built from compiler/: decided by the
//                                        compiler/ files beside it, else the whole suite
//   docs/, gallery/, *.md, plugins/ …    nothing here (gallery has its own runners)
//
// Flags:
//   --base=<ref>   compare with another ref than origin/master
//   --dry          print the selection and why, run nothing
//   --all          run the whole suite (same as npm test)
//
// The tests run the committed dist/rgrc.js, so a compiler/*.rgr newer than it
// is reported: run `npm run compile` first or the tests check the old build.

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const base = (args.find((a) => a.startsWith("--base=")) || "--base=origin/master").slice(7);

function git(...a) {
  try {
    return execFileSync("git", a, { cwd: ROOT, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

function changedFiles() {
  const out = new Set();
  const committed = git("diff", "--name-only", `${base}...HEAD`);
  if (committed === null) return null; // no such base: we do not know
  const parts = [
    committed,
    git("diff", "--name-only") || "",
    git("diff", "--name-only", "--cached") || "",
    git("ls-files", "--others", "--exclude-standard") || "",
  ];
  for (const p of parts) for (const f of p.split("\n")) if (f.trim()) out.add(f.trim());
  return [...out].sort();
}

// A target's writer and passes → the word its tests use for it (-l=<word>,
// "<word>" in a target list, or the word in the test file's name).
const TARGETS = [
  [/^compiler\/(RangerRustClassWriter|Rust[A-Z]\w*)\.rgr$|^compiler\/frontend\/rust\/|^compiler\/modules\/RustExtern\.rgr$/, "rust"],
  [/^compiler\/(RangerCppClassWriter|CppValueAnalysis)\.rgr$/, "cpp"],
  [/^compiler\/RangerGolangClassWriter\.rgr$/, "go"],
  [/^compiler\/RangerPythonClassWriter\.rgr$/, "python"],
  [/^compiler\/RangerDartClassWriter\.rgr$/, "dart"],
  [/^compiler\/RangerKotlinClassWriter\.rgr$/, "kotlin"],
  [/^compiler\/RangerSwift(3|6)ClassWriter\.rgr$/, "swift"],
  [/^compiler\/RangerCSharpClassWriter\.rgr$/, "csharp"],
  [/^compiler\/RangerPHPClassWriter\.rgr$/, "php"],
  [/^compiler\/RangerJava7ClassWriter\.rgr$/, "java"],
  [/^compiler\/RangerScalaClassWriter\.rgr$/, "scala"],
  [/^compiler\/(LLVMIRWriter|RangerLLVMPipeline|LowIR\w*)\.rgr$/, "llvm"],
  [/^compiler\/WATWriter\.rgr$/, "wasm"],
  [/^compiler\/verify\//, "verify"],
  [/^compiler\/(apidoc\/|RangerDocBlock\.rgr$|RangerDocGenerator\.rgr$)/, "apidoc"],
  [/^compiler\/RangerProcess\w*\.rgr$/, "process"],
];

// Changes that cannot touch a vitest file.
const QUIET = [/^docs\//, /^gallery\//, /^plugins\//, /^playground\//, /^landing\//, /^examples\//, /^ai\//, /^ranger-vscode-extension\//, /\.md$/, /^LICENSE/, /^\.github\//];

const testFiles = fs
  .readdirSync(path.join(ROOT, "tests"))
  .filter((f) => f.endsWith(".test.ts"))
  .sort();
const testText = new Map(testFiles.map((f) => [f, fs.readFileSync(path.join(ROOT, "tests", f), "utf-8")]));

function testsForTarget(word) {
  // -l=rust, "rust" / '-rust' in a target list; not every prose mention
  const flag = new RegExp("-l=" + word + "\\b|[\"'`]-?" + word + "[\"'`]", "i");
  return testFiles.filter((f) => f.toLowerCase().includes(word) || flag.test(testText.get(f)));
}

function testsNaming(file) {
  const rel = file.replace(/^tests\//, "");
  const name = path.basename(file);
  const stem = name.replace(/\.[^.]+$/, "");
  return testFiles.filter((f) => {
    const t = testText.get(f);
    return t.includes(rel) || t.includes(name) || (stem.length > 3 && t.includes(stem));
  });
}

function select(files) {
  const sourcesChanged = files.some((f) => f.startsWith("compiler/"));
  const picked = new Map(); // test file -> reasons
  const add = (t, why) => {
    if (!picked.has(t)) picked.set(t, []);
    picked.get(t).push(why);
  };
  for (const f of files) {
    if (QUIET.some((r) => r.test(f))) continue;
    if (/^tests\/[^/]+\.test\.ts$/.test(f)) {
      if (fs.existsSync(path.join(ROOT, f))) add(path.basename(f), f);
      continue;
    }
    if (f.startsWith("tests/")) {
      const hits = testsNaming(f);
      if (hits.length === 0) return { all: `${f} is named by no test file` };
      for (const t of hits) add(t, f);
      continue;
    }
    if (f.startsWith("scripts/")) {
      for (const t of testsNaming(f)) add(t, f);
      continue;
    }
    if (f.startsWith("dist/") && sourcesChanged) continue;
    const target = TARGETS.find(([re]) => re.test(f));
    if (target) {
      const hits = testsForTarget(target[1]);
      if (hits.length === 0) return { all: `no test file mentions ${target[1]} (${f})` };
      for (const t of hits) add(t, `${f} (${target[1]})`);
      continue;
    }
    return { all: f };
  }
  return { picked };
}

function staleCompiler(files) {
  const dist = path.join(ROOT, "dist", "rgrc.js");
  if (!fs.existsSync(dist) || !files) return [];
  const built = fs.statSync(dist).mtimeMs;
  return files.filter((f) => /^compiler\/.*\.rgr$/.test(f) && fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).mtimeMs > built);
}

function vitest(files) {
  const a = ["vitest", "run", "--config", "tests/vitest.config.ts", ...files];
  const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --max-old-space-size=8192`.trim() };
  const r = spawnSync("npx", a, { cwd: ROOT, stdio: "inherit", env, shell: process.platform === "win32" });
  return r.status ?? 1;
}

const files = args.includes("--all") ? null : changedFiles();
const stale = staleCompiler(files);
if (stale.length) {
  console.log(`note: ${stale.length} compiler file(s) are newer than dist/rgrc.js (${stale.slice(0, 3).join(", ")}${stale.length > 3 ? ", …" : ""}).`);
  console.log("      The tests run dist/rgrc.js: run `npm run compile` first to test the change.");
}

let sel;
if (args.includes("--all")) sel = { all: "--all" };
else {
  if (files === null) sel = { all: `cannot diff against ${base}` };
  else if (files.length === 0) sel = { picked: new Map() };
  else sel = select(files);
}

if (sel.all) {
  console.log(`test:changed: the whole suite (${sel.all})`);
  if (dry) process.exit(0);
  process.exit(vitest([]));
}
const picked = [...sel.picked.keys()];
if (picked.length === 0) {
  console.log("test:changed: nothing in this change reaches a vitest file");
  process.exit(0);
}
console.log(`test:changed: ${picked.length} of ${testFiles.length} test files`);
for (const t of picked) console.log(`  ${t}  <- ${sel.picked.get(t).slice(0, 2).join(", ")}${sel.picked.get(t).length > 2 ? ", …" : ""}`);
if (dry) process.exit(0);
process.exit(vitest(picked));
