// ============================================================================
// verify.test.ts — `-verify`: spec tails proved with Z3 before lowering.
// ============================================================================
//
// compiler/verify/FlowVerify.rgr, docs/plans/PLAN_REFINEMENT_TYPES.md.
// proved.rgr: every contract, loop invariant, `decreases`, `assert`, idiv
// and int range obligation holds, so -verify compiles it. refuted.rgr: each
// function breaks its spec in a different way, and -verify must name each
// one with a counterexample. Without -verify the specs are only taken off:
// every target compiles and runs the same program.
// arrays.rgr / arrays-refuted.rgr: array bounds, for loops with break and
// continue, forall invariants, `refine` types, @(where) parameters and a
// recursive @(spec) function, proved and refuted. spec.rs: the same specs in
// Rust (`#[ranger::spec]`, `ranger::invariant!`), which rustc builds with the
// prelude crate's no-op macros.

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { cargoDepFlags } from "./helpers/cargo-deps";
import { execSync, spawnSync } from "child_process";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "tests", ".output", "verify");
const PROVED = "tests/fixtures/verify/proved.rgr";
const REFUTED = "tests/fixtures/verify/refuted.rgr";
const EXPECTED = "10 9 45 4 3\n";
const ARRAYS = "tests/fixtures/verify/arrays.rgr";
const ARRAYS_BAD = "tests/fixtures/verify/arrays-refuted.rgr";
const ARRAYS_EXPECTED = "9 2 9 3 5 10\n";
const SPEC_RS = "tests/fixtures/verify/spec.rs";
const SPEC_RS_EXPECTED = "10 45 9\n";

function has(cmd: string): boolean {
  try {
    execSync(cmd, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const Z3 = process.env.RANGER_Z3 ? has(`${process.env.RANGER_Z3} --version`) : has("z3 --version");

function run(cmd: string, args: string[], cwd = ROOT) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 180000 });
  return { status: r.status, out: (r.stdout ?? "") + (r.stderr ?? ""), stdout: r.stdout ?? "" };
}

function compile(src: string, lang: string, file: string, extra: string[] = []) {
  const dir = path.join(OUT, lang + (extra.length ? "-v" : ""));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const c = run("node", ["dist/rgrc.js", `-l=${lang}`, src, ...extra, "-nodecli", `-d=${path.relative(ROOT, dir)}`, `-o=${file}`]);
  return { ...c, file: path.join(dir, file), ok: c.status === 0 && !c.out.includes("[FAIL]") };
}

describe("-verify", () => {
  it.skipIf(!Z3)("proves proved.rgr", () => {
    const c = compile(PROVED, "es6", "proved.js", ["-verify"]);
    expect(c.ok, c.out).toBe(true);
    expect(c.out).toMatch(/-verify: \d+ obligations in 5 functions proved/);
    expect(run("node", [c.file]).stdout).toBe(EXPECTED);
  }, 180000);

  it.skipIf(!Z3)("refutes each broken spec in refuted.rgr", () => {
    const c = compile(REFUTED, "es6", "refuted.js", ["-verify"]);
    expect(c.ok).toBe(false);
    const fails = c.out.split("\n").filter((l) => l.includes("[FAIL] -verify:"));
    expect(fails.length, c.out).toBe(5);
    expect(c.out).toContain("badCall: precondition of clamp may not hold");
    expect(c.out).toContain("stepTwo: loop invariant after a turn may not hold: (i <= n)");
    expect(c.out).toContain("half: idiv by a non-zero value may not hold");
    expect(c.out).toContain("square: int result within +-(2^53-1) may not hold: (a * a)");
    expect(c.out).toContain("sumTo: postcondition of sumTo");
    for (const l of fails) expect(l).toContain("counterexample:");
  }, 180000);

  it.skipIf(!Z3)("proves arrays.rgr", () => {
    const c = compile(ARRAYS, "es6", "arrays.js", ["-verify"]);
    expect(c.ok, c.out).toBe(true);
    expect(c.out).toMatch(/-verify: \d+ obligations in 7 functions proved/);
    expect(run("node", [c.file]).stdout).toBe(ARRAYS_EXPECTED);
  }, 180000);

  it.skipIf(!Z3)("refutes each broken rule in arrays-refuted.rgr", () => {
    const c = compile(ARRAYS_BAD, "es6", "arrays-refuted.js", ["-verify"]);
    expect(c.ok).toBe(false);
    const fails = c.out.split("\n").filter((l) => l.includes("[FAIL] -verify:"));
    expect(fails.length, c.out).toBe(6);
    expect(c.out).toContain("last: index in bounds may not hold");
    expect(c.out).toContain("down: refinement of k may not hold");
    expect(c.out).toContain("callPick: refinement of a parameter of pick may not hold");
    expect(c.out).toContain("drop: removeLast of a non-empty array may not hold");
    expect(c.out).toContain("allPos: loop invariant after a turn may not hold");
    expect(c.out).toContain("loopy: decreases of loopy at its recursive call may not hold");
  }, 180000);

  it.skipIf(!Z3)("proves the #[ranger::spec] contracts of spec.rs", () => {
    const c = compile(SPEC_RS, "es6", "spec.js", ["-verify"]);
    expect(c.ok, c.out).toBe(true);
    expect(c.out).toMatch(/-verify: \d+ obligations in 3 functions proved/);
    expect(run("node", [c.file]).stdout).toBe(SPEC_RS_EXPECTED);
  }, 180000);

  it.skipIf(!Z3)("refutes a wrong ranger::invariant! in a .rs file", () => {
    fs.mkdirSync(OUT, { recursive: true });
    const src = path.join(OUT, "bad_spec.rs");
    const text = fs
      .readFileSync(path.join(ROOT, SPEC_RS), "utf8")
      .replace("2 * s == i * (i + 1)", "2 * s == i * (i - 1)");
    fs.writeFileSync(src, text);
    const c = compile(path.relative(ROOT, src), "es6", "bad_spec.js", ["-verify"]);
    expect(c.ok).toBe(false);
    expect(c.out).toContain("sum_to: loop invariant");
  }, 180000);

  it.skipIf(!has("cargo --version") || !has("rustc --version"))(
    "rustc builds spec.rs with the prelude's no-op spec macros",
    () => {
      const target = path.join(OUT, "cargo-target");
      const b = run("cargo", [
        "build",
        "--offline",
        "--quiet",
        "--manifest-path",
        "runtime/rust/ranger/Cargo.toml",
        "--target-dir",
        target,
      ]);
      expect(b.status, b.out).toBe(0);
      const dbg = path.join(target, "debug");
      const bin = path.join(OUT, "spec-native");
      const c = run("rustc", [
        "--edition",
        "2021",
        "--extern",
        `ranger=${path.join(dbg, "libranger.rlib")}`,
        ...cargoDepFlags(dbg),
        "-o",
        bin,
        SPEC_RS,
      ]);
      expect(c.status, c.out).toBe(0);
      expect(run(bin, []).stdout).toBe(SPEC_RS_EXPECTED);
    },
    300000,
  );

  it.skipIf(!Z3)("proves Vec<u8> indexes with inferred loop invariants (bytes.rs)", () => {
    const c = compile("tests/fixtures/verify/bytes.rs", "es6", "bytes.js", ["-verify"]);
    expect(c.ok, c.out).toBe(true);
    expect(c.out).toMatch(/-verify: \d+ obligations in 1 functions proved/);
    expect(run("node", [c.file]).stdout).toBe("6\n");
    // the same loop without its `i < src.len()` guard reads past the end
    fs.mkdirSync(OUT, { recursive: true });
    const bad = path.join(OUT, "bytes_bad.rs");
    fs.writeFileSync(
      bad,
      fs.readFileSync(path.join(ROOT, "tests/fixtures/verify/bytes.rs"), "utf8").replace("while k <= n && i < src.len()", "while k <= n"),
    );
    const b = compile(path.relative(ROOT, bad), "es6", "bytes_bad.js", ["-verify"]);
    expect(b.ok).toBe(false);
    expect(b.out).toContain("run_length: index in bounds may not hold: (buffer_get src i)");
  }, 180000);

  it.skipIf(!Z3)("-verify-all checks every function without specs and warns", () => {
    const c = compile("tests/fixtures/verify/nospec.rs", "es6", "nospec.js", ["-verify-all"]);
    expect(c.ok, c.out).toBe(true);
    const warns = c.out.split("\n").filter((l) => l.startsWith("warning:"));
    expect(warns.length, c.out).toBe(2);
    expect(c.out).toContain("last: index in bounds may not hold");
    expect(c.out).toContain("half: idiv by a non-zero value may not hold");
    // le16's reads are proved: its guard plus `p: usize` (p >= 0)
    expect(c.out).not.toContain("le16:");
    expect(c.out).toMatch(/-verify-all: 5 functions \(5 without a spec\), \d+ checks, \d+ proved, 2 warnings in 2 functions/);
    expect(run("node", [c.file]).stdout).toBe("513 6 4\n");
    // -verify-only narrows it to matching functions
    const o = compile("tests/fixtures/verify/nospec.rs", "es6", "nospec_only.js", ["-verify-all", "-verify-only=half"]);
    expect(o.ok, o.out).toBe(true);
    expect(o.out).not.toContain("last:");
    expect(o.out).toContain("half: idiv by a non-zero value may not hold");
  }, 180000);

  it("without -verify the specs are taken off (es6)", () => {
    const c = compile(PROVED, "es6", "proved.js");
    expect(c.ok, c.out).toBe(true);
    expect(fs.readFileSync(c.file, "utf8")).not.toMatch(/invariant|requires|ensures|decreases/);
    expect(run("node", [c.file]).stdout).toBe(EXPECTED);
  }, 180000);

  it.skipIf(!has("go version"))("go", () => {
    const c = compile(PROVED, "go", "proved.go");
    expect(c.ok, c.out).toBe(true);
    expect(run("go", ["run", c.file]).stdout).toBe(EXPECTED);
    const a = compile(ARRAYS, "go", "arrays.go");
    expect(a.ok, a.out).toBe(true);
    expect(run("go", ["run", a.file]).stdout).toBe(ARRAYS_EXPECTED);
  }, 180000);

  it.skipIf(!has("python3 --version"))("python", () => {
    const c = compile(PROVED, "python", "proved.py");
    expect(c.ok, c.out).toBe(true);
    expect(run("python3", [c.file]).stdout).toBe(EXPECTED);
    const a = compile(ARRAYS, "python", "arrays.py");
    expect(a.ok, a.out).toBe(true);
    expect(run("python3", [a.file]).stdout).toBe(ARRAYS_EXPECTED);
  }, 180000);

  it.skipIf(!has("rustc --version"))("rust", () => {
    const c = compile(PROVED, "rust", "proved.rs");
    expect(c.ok, c.out).toBe(true);
    const bin = path.join(OUT, "proved_rs");
    const b = run("rustc", ["--edition", "2021", c.file, "-o", bin]);
    expect(b.status, b.out).toBe(0);
    expect(run(bin, []).stdout).toBe(EXPECTED);
    const a = compile(ARRAYS, "rust", "arrays.rs");
    expect(a.ok, a.out).toBe(true);
    const abin = path.join(OUT, "arrays_rs");
    const ab = run("rustc", ["--edition", "2021", a.file, "-o", abin]);
    expect(ab.status, ab.out).toBe(0);
    expect(run(abin, []).stdout).toBe(ARRAYS_EXPECTED);
  }, 180000);

  it("a spec block outside a function is an error", () => {
    const src = path.join(OUT, "stray.rgr");
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(src, "class S {\n  sfn main:void () {\n    print \"x\"\n  }\n}\nspec {\n  requires true\n}\n");
    const c = compile(path.relative(ROOT, src), "es6", "stray.js");
    expect(c.ok).toBe(false);
    expect(c.out).toContain("spec block is not attached to a function");
  }, 180000);
});
