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

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { execSync, spawnSync } from "child_process";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "tests", ".output", "verify");
const PROVED = "tests/fixtures/verify/proved.rgr";
const REFUTED = "tests/fixtures/verify/refuted.rgr";
const EXPECTED = "10 9 45 4 3\n";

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
  }, 180000);

  it.skipIf(!has("python3 --version"))("python", () => {
    const c = compile(PROVED, "python", "proved.py");
    expect(c.ok, c.out).toBe(true);
    expect(run("python3", [c.file]).stdout).toBe(EXPECTED);
  }, 180000);

  it.skipIf(!has("rustc --version"))("rust", () => {
    const c = compile(PROVED, "rust", "proved.rs");
    expect(c.ok, c.out).toBe(true);
    const bin = path.join(OUT, "proved_rs");
    const b = run("rustc", ["--edition", "2021", c.file, "-o", bin]);
    expect(b.status, b.out).toBe(0);
    expect(run(bin, []).stdout).toBe(EXPECTED);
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
