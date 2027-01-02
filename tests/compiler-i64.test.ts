import { describe, it, expect } from "vitest";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

// i64 (`.rgr`) and the prelude's `long` (`.rs`) are exact 64-bit integers on
// every target: int64_t in C++, long in Java, int64 in Go, i64 in Rust, and
// in JavaScript a number while the value is a safe integer and a BigInt past
// 2^53. Literals past 2^53 keep their digits. Each build prints the same lines.
// Targets whose toolchain is not installed are skipped.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const OUT = path.join(__dirname, ".output-i64");

const has = (cmd: string, args: string[] = ["--version"]) => {
  try {
    execFileSync(cmd, args, { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
};
const run = (cmd: string, args: string[], cwd: string) =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: 120_000 });

const RGR_EXPECTED = [
  "-9090908048587689137",
  "-9223372036854775808",
  "-922337203685477580 -7 1317624576693539401 -1",
  "14000000000",
  "none",
  "-9223372036854775807",
  "43",
  "78",
  "9007199254740993",
  "9007199254740992",
  "gt",
  "eq",
].join("\n");
const RS_EXPECTED = ["-9214364837600034815", "12345678901234567 1", "12345678901", "gt", "7 1 t"].join("\n");

type Target = { lang: string; ok: boolean; file: string; exec: (dir: string, main: string) => string };
const TARGETS: Target[] = [
  { lang: "es6", ok: true, file: "main.js", exec: (d) => run(process.execPath, ["main.js"], d) },
  { lang: "go", ok: has("go", ["version"]), file: "main.go", exec: (d) => run("go", ["run", "main.go"], d) },
  {
    lang: "cpp",
    ok: has("g++"),
    file: "main.cpp",
    exec: (d) => {
      run("g++", ["-std=c++17", "-w", "-o", "main", "main.cpp"], d);
      return run("./main", [], d);
    },
  },
  { lang: "python", ok: has("python3"), file: "main.py", exec: (d) => run("python3", ["main.py"], d) },
  { lang: "php", ok: has("php"), file: "main.php", exec: (d) => run("php", ["main.php"], d) },
  {
    lang: "java7",
    ok: has("javac", ["-version"]),
    file: "Main.java",
    exec: (d, main) => {
      run("javac", ["-nowarn", ...fs.readdirSync(d).filter((f) => f.endsWith(".java"))], d);
      return run("java", ["-cp", ".", main], d);
    },
  },
];

function build(src: string, t: Target, name: string): string {
  const dir = path.join(OUT, name, t.lang);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const log = run(process.execPath, ["dist/rgrc.js", `-l=${t.lang}`, src, `-d=${dir}`, `-o=${t.file}`, "-nodecli"], ROOT);
  expect(log).not.toContain("FAIL");
  return dir;
}

describe("i64: exact 64-bit integers", () => {
  for (const t of TARGETS) {
    (t.ok ? it : it.skip)(`.rgr i64 on ${t.lang}`, () => {
      const d = build("tests/fixtures/i64_exact.rgr", t, "rgr");
      expect(t.exec(d, "Main").trim()).toBe(RGR_EXPECTED);
    });
    (t.ok ? it : it.skip)(`.rs long on ${t.lang}`, () => {
      const d = build("tests/fixtures/i64_long.rs", t, "rs");
      expect(t.exec(d, "I64Long").trim()).toBe(RS_EXPECTED);
    });
  }

  it("keeps the digits of a literal past 2^53 and writes 64-bit literals", () => {
    const d = path.join(OUT, "lit");
    fs.mkdirSync(d, { recursive: true });
    const src = path.join(d, "lit.rgr");
    fs.writeFileSync(src, 'class Main {\n  static fn main () {\n    def a:i64 9007199254740993\n    def b:i64 -9223372036854775808\n    print ("" + a + " " + b)\n  }\n}\n');
    const lit = (lang: string, file: string) => {
      run(process.execPath, ["dist/rgrc.js", `-l=${lang}`, src, `-d=${d}`, `-o=${file}`, "-nodecli"], ROOT);
      return fs.readFileSync(path.join(d, file), "utf8");
    };
    expect(lit("es6", "lit.js")).toContain("9007199254740993n");
    expect(lit("cpp", "lit.cpp")).toContain("9007199254740993LL");
    expect(lit("cpp", "lit.cpp")).toContain("(-9223372036854775807LL - 1)");
    expect(lit("go", "lit.go")).toContain("int64(9007199254740993)");
    expect(lit("java7", "Main.java")).toContain("9007199254740993L");
  });
});
