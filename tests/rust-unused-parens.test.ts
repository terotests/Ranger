// ============================================================================
// rust-unused-parens.test.ts — no rustc unused_parens in generated Rust.
// ============================================================================
//
// Operator templates put one pair of parentheses around their whole result.
// Where the position already delimits the expression — a call or `push`
// argument, a `return` value, a tail expression, the right side of `|=` —
// that pair is rustc's unused_parens warning. The writer now drops it there,
// and keeps a pair whose inside has a top-level comma (a tuple).

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { execSync, spawnSync } from "child_process";

const ROOT = path.resolve(__dirname, "..");
const SRC = "tests/fixtures/rust_unused_parens/app.rgr";
const OUT = path.join(ROOT, "tests", ".output", "rust-unused-parens");
const EXPECTED = "len=2\nsum=-3\n50\n53\n18\n15\n17\n";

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

describe("rust: no unnecessary parentheses", () => {
  it.skipIf(!has("rustc --version"))("compiles without unused_parens and answers the same", () => {
    const dir = path.join(OUT, "rust");
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const c = run("node", ["dist/rgrc.js", "-l=rust", SRC, `-d=${path.relative(ROOT, dir)}`, "-o=app.rs"]);
    expect(c.status === 0 && !c.out.includes("[FAIL]"), c.out).toBe(true);
    const bin = path.join(dir, "app");
    const b = run("rustc", ["--edition", "2021", "-o", bin, path.join(dir, "app.rs")]);
    expect(b.status, b.out).toBe(0);
    expect(b.out).not.toContain("unnecessary parentheses");
    expect(run(bin, []).stdout).toBe(EXPECTED);
  }, 180000);
});
