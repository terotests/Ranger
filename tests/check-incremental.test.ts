import { describe, it, expect } from "vitest";
import { spawnSync } from "child_process";
import * as path from "path";
import * as os from "os";
import * as fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.resolve(path.dirname(__filename), "..");
const COMPILER = path.join(ROOT_DIR, "dist", "rgrc.js");

// -check -incremental (compiler/check/CheckCache.rgr): the bodies of
// unchanged, clean files are left out of the flow pass while no file's
// declarations changed. Each case below is one way the cache must NOT hide
// an error.
const LIB = `class Lib {
  fn twice:int (x:int) {
    return (x * 2)
  }
}
`;
const MAIN = `Import "lib.rgr"
class Main {
  sfn main:void () {
    def l (new Lib)
    print (to_string (l.twice(3)))
  }
}
`;

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rgrc-inc-"));
  fs.writeFileSync(path.join(dir, "lib.rgr"), LIB);
  fs.writeFileSync(path.join(dir, "main.rgr"), MAIN);
  return dir;
}

function check(dir: string, extra: string[] = []) {
  const res = spawnSync(
    "node",
    [COMPILER, "main.rgr", `-d=${path.join(dir, "out")}`, "-o=m.js", "-check", "-incremental", ...extra],
    { cwd: dir, encoding: "utf-8", timeout: 60000 }
  );
  return { status: res.status, output: (res.stdout || "") + (res.stderr || "") };
}

describe("rgrc -check -incremental", () => {
  it("walks everything first, then skips the unchanged files", () => {
    const dir = setup();
    const a = check(dir);
    expect(a.status, a.output).toBe(0);
    expect(a.output).toContain("every body walked (no cache yet)");
    const b = check(dir);
    expect(b.status, b.output).toBe(0);
    expect(b.output).toMatch(/the bodies of \d+ unchanged files were not walked, 0 were/);
    expect(fs.existsSync(path.join(dir, "out", "m.js"))).toBe(false);
  });

  it("finds an error put into a body of an unchanged-interface file", () => {
    const dir = setup();
    check(dir);
    fs.writeFileSync(path.join(dir, "lib.rgr"), LIB.replace("return (x * 2)", 'def s:int "x"\n    return (x * 2)'));
    const r = check(dir);
    expect(r.status, r.output).not.toBe(0);
    expect(r.output).toContain("incompatible type");
    // still there on the next run: the file is not clean
    const again = check(dir);
    expect(again.status, again.output).not.toBe(0);
  });

  it("walks everything when a declaration changes", () => {
    const dir = setup();
    check(dir);
    fs.writeFileSync(path.join(dir, "lib.rgr"), LIB.replace("class Lib {", "class Lib {\n  fn thrice:int (x:int) {\n    return (x * 3)\n  }"));
    const r = check(dir);
    expect(r.status, r.output).toBe(0);
    expect(r.output).toContain("every body walked (declarations changed in lib.rgr)");
  });

  it("finds a caller broken by a changed signature", () => {
    const dir = setup();
    check(dir);
    // twice now takes a string: the unchanged caller in main.rgr is wrong
    fs.writeFileSync(path.join(dir, "lib.rgr"), LIB.replace("(x:int)", "(x:string)").replace("(x * 2)", "2"));
    const r = check(dir);
    expect(r.status, r.output).not.toBe(0);
    expect(r.output).toContain("invalid argument type for method twice");
  });

  it("walks everything when the flags change", () => {
    const dir = setup();
    check(dir);
    const r = check(dir, ["-strict"]);
    expect(r.output).toContain("every body walked (the entry, target, flags or Lang.rgr changed)");
  });

  it("walks everything for a target whose analyses read every body", () => {
    const dir = setup();
    check(dir, ["-l=cpp"]);
    const r = check(dir, ["-l=cpp"]);
    expect(r.output).toContain("every body is walked for cpp");
  });
});
