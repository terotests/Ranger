// ============================================================================
// rust-proofs.test.ts — proof annotations in a .rs file go through Ranger.
// ============================================================================
//
// A .rs file carries Verus specs (`#[cfg_attr(verus_keep_ghost,
// verus_spec(...))]`), a `verus! { proof fn ... }` block and Kani harnesses
// under `#[cfg(kani)]`. rustc builds it as plain Rust (those cfgs are off);
// RustLower drops `#[cfg(verus_keep_ghost)]`, `#[cfg(kani)]`, ... items like
// `#[cfg(test)]` (RustLower.verifierCfg), so every target compiles the same
// program, and the Rust target keeps the specs for the verifier. With
// `verus` on PATH the specs are proved too.

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { execSync, spawnSync } from "child_process";

const ROOT = path.resolve(__dirname, "..");
const SRC = "tests/fixtures/rust_proofs/main.rs";
const OUT = path.join(ROOT, "tests", ".output", "rust-proofs");
const EXPECTED = "9 10 45\n";

function has(cmd: string): boolean {
  try {
    execSync(cmd, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function run(cmd: string, args: string[], cwd = ROOT) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 180000 });
  return { status: r.status, out: (r.stdout ?? "") + (r.stderr ?? ""), stdout: r.stdout ?? "" };
}

function compile(lang: string, file: string): string {
  const dir = path.join(OUT, lang);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const c = run("node", ["dist/rgrc.js", `-l=${lang}`, SRC, "-nodecli", `-d=${path.relative(ROOT, dir)}`, `-o=${file}`]);
  expect(c.status === 0 && !c.out.includes("[FAIL]"), c.out).toBe(true);
  return path.join(dir, file);
}

describe("Rust proof annotations", () => {
  it.skipIf(!has("rustc --version"))("rustc builds it as plain Rust", () => {
    const bin = path.join(OUT, "rust_bin");
    fs.mkdirSync(OUT, { recursive: true });
    const c = run("rustc", ["--edition", "2021", SRC, "-o", bin]);
    expect(c.status, c.out).toBe(0);
    expect(run(bin, []).stdout).toBe(EXPECTED);
  }, 180000);

  it("es6: verifier-only items are left out", () => {
    const f = compile("es6", "main.js");
    const js = fs.readFileSync(f, "utf8");
    expect(js).not.toMatch(/kani|max_spec|max_is_symmetric/);
    expect(run("node", [f]).stdout).toBe(EXPECTED);
  }, 180000);

  it.skipIf(!has("go version"))("go", () => {
    const f = compile("go", "main.go");
    expect(fs.readFileSync(f, "utf8")).not.toMatch(/kani|max_spec/);
    expect(run("go", ["run", f]).stdout).toBe(EXPECTED);
  }, 180000);

  it.skipIf(!has("python3 --version"))("python", () => {
    const f = compile("python", "main.py");
    expect(run("python3", [f]).stdout).toBe(EXPECTED);
  }, 180000);

  it("rust: the specs stay in the source for the verifier", () => {
    const f = compile("rust", "main.rs");
    const rs = fs.readFileSync(f, "utf8");
    expect(rs).toContain("verus_spec(r =>");
    expect(rs).toContain("#[kani::proof]");
  }, 180000);

  it.skipIf(!has("verus --version"))("verus proves the specs", () => {
    const c = run("verus", [SRC]);
    expect(c.status, c.out).toBe(0);
    expect(c.out).toMatch(/verified, 0 errors/);
  }, 600000);
});
