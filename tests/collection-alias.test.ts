// ============================================================================
// collection-alias.test.ts — ISSUES.md #107: `def out:int_buffer c.samples`
// names the buffer, it does not copy it.
// ============================================================================
//
// On Rust (and C++ for buffers) the local was a copy and every write through
// it was lost without a word. JavaScript is the reference; the other targets
// have to print the same. Go is left out of `push` through a local, which its
// slices do not show to the field.

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { execSync, spawnSync } from "child_process";

const ROOT = path.resolve(__dirname, "..");
const SRC = "tests/fixtures/collection_alias";
const OUT = path.join(ROOT, "tests", ".output", "collection-alias");

function has(cmd: string): boolean {
  try {
    execSync(cmd, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function run(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", timeout: 180000 });
  return { status: r.status, out: (r.stdout ?? "") + (r.stderr ?? ""), stdout: r.stdout ?? "" };
}

const EXT: Record<string, string> = { es6: "js", rust: "rs", cpp: "cpp" };

function compile(name: string, lang: string): { file: string; log: string } {
  const dir = path.join(OUT, name, lang);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const file = `app.${EXT[lang]}`;
  const c = run("node", [
    "dist/rgrc.js",
    `-l=${lang}`,
    `${SRC}/${name}.rgr`,
    `-d=${path.relative(ROOT, dir)}`,
    `-o=${file}`,
    "-nodecli",
  ]);
  expect(c.status === 0 && !c.out.includes("[FAIL]"), c.out).toBe(true);
  return { file: path.join(dir, file), log: c.out };
}

function output(name: string, lang: string): string {
  const { file } = compile(name, lang);
  const bin = file.replace(/\.\w+$/, "");
  if (lang === "es6") return run("node", [file]).stdout;
  const b =
    lang === "rust"
      ? run("rustc", ["--edition", "2021", "-A", "warnings", "-o", bin, file])
      : run("g++", ["-std=c++17", "-w", "-o", bin, file]);
  expect(b.status, b.out).toBe(0);
  const r = run(bin, []);
  expect(r.status, r.out).toBe(0);
  return r.stdout;
}

const EXPECTED: Record<string, string[]> = {
  basics: ["field int 7", "field arr 1", "field map 1", "own 5 8", "grow 2", "local 7", "elem 77"],
  edges: ["nested 0023", "call 40", "chain 30", "source 21", "twice a,b", "maps 2"],
  borrows: ["buf 0 0 8 0 0 0 0 0", "other 1 1 9 1 0 0 0 0", "list 4;2;2;"],
  guarded: ["5 0 1 2 0 0 15 70 1"],
  kept: ["old 7 new 0", "own 8 src 0"],
};

describe("a local that names a collection is that collection", () => {
  for (const name of Object.keys(EXPECTED)) {
    const check = (lang: string) => {
      const lines = output(name, lang).split("\n").map((l) => l.trim());
      for (const line of EXPECTED[name]) expect(lines, `${lang}: ${name}`).toContain(line);
    };
    it(`${name}: es6`, () => check("es6"), 180000);
    it.skipIf(!has("rustc --version"))(`${name}: rust`, () => check("rust"), 180000);
    it.skipIf(!has("g++ --version"))(`${name}: cpp`, () => check("cpp"), 180000);
  }

  it("warns where the copy is kept, and only there", () => {
    expect(compile("kept", "rust").log).toContain("`o` is a copy of `b.samples`");
    expect(compile("kept", "rust").log).toContain("`c` is a copy of `b.samples`");
    expect(compile("basics", "rust").log).not.toContain("is a copy of");
    expect(compile("kept", "es6").log).not.toContain("is a copy of");
  }, 180000);

  it("moves a passed field buffer out for the call unless the callee can see the field", () => {
    const rs = fs.readFileSync(compile("guarded", "rust").file, "utf8");
    expect(rs).toContain("std::mem::take(&mut c.borrow_mut().samples)");
    expect(rs).toContain("= c.borrow().samples.clone()");
  }, 180000);
});
