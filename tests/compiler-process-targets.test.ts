import { describe, it, expect } from "vitest";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { compileRangerWithFlags } from "./helpers/compiler";

// The @process runtime on the targets after JavaScript, Kotlin and Swift
// (tests/compiler-process-kotlin-swift.test.ts): each fixture prints the same
// lines as its JavaScript build. `new` of a process is written there as
// `(new X()).__rangerAdoptRoot()` / `.__rangerAdoptChild(this)`, and the
// proc_* operators expand to ProcessRuntime calls. Rust and Scala are not
// covered yet. Targets whose toolchain is not installed are skipped.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, ".output-process-targets");
const FIXTURES = [
  "process_page_lifecycle",
  "process_nesting",
  "process_named_paths",
  "process_proc_send",
];

function has(cmd: string, args: string[] = ["--version"]): boolean {
  try {
    execFileSync(cmd, args, { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

const run = (cmd: string, args: string[], cwd: string) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    timeout: 120_000,
  });

const ROOT = path.join(__dirname, "..");

function build(name: string, lang: string): string {
  const dir = path.join(OUT, lang, name);
  fs.rmSync(dir, { recursive: true, force: true });
  if (lang === "java7") {
    // one .java file per class, so no file carries the fixture's name
    fs.mkdirSync(dir, { recursive: true });
    run(process.execPath, ["dist/rgrc.js", "-l=java7", `tests/fixtures/${name}.rgr`, `-d=${dir}`, `-o=${name}.java`], ROOT);
    return dir;
  }
  const r = compileRangerWithFlags(`tests/fixtures/${name}.rgr`, lang, dir);
  expect(r.success, r.error || r.output).toBe(true);
  return dir;
}

const expected: Record<string, string> = {};
function js(name: string): string {
  if (!(name in expected)) {
    const d = build(name, "es6");
    expected[name] = run(process.execPath, [`${name}.js`], d);
  }
  return expected[name];
}

const TARGETS: { lang: string; ok: boolean; exec: (name: string, dir: string) => string }[] = [
  { lang: "python", ok: has("python3"), exec: (n, d) => run("python3", [`${n}.py`], d) },
  { lang: "php", ok: has("php"), exec: (n, d) => run("php", [`${n}.php`], d) },
  {
    lang: "go",
    ok: has("go", ["version"]),
    exec: (n, d) => run("go", ["run", `${n}.go`], d),
  },
  {
    lang: "cpp",
    ok: has("g++"),
    exec: (n, d) => {
      run("g++", ["-std=c++17", "-w", "-o", n, `${n}.cpp`], d);
      return run(`./${n}`, [], d);
    },
  },
  {
    lang: "java7",
    ok: has("javac", ["-version"]),
    exec: (n, d) => {
      const files = fs.readdirSync(d).filter((f) => f.endsWith(".java"));
      run("javac", ["-nowarn", "-d", ".", ...files], d);
      const main = files.find((f) => fs.readFileSync(path.join(d, f), "utf8").includes("static void main"));
      return run("java", ["-cp", ".", main!.replace(/\.java$/, "")], d);
    },
  },
  { lang: "dart", ok: has("dart"), exec: (n, d) => run("dart", ["run", `${n}.dart`], d) },
];

describe("@process runtime on more targets: output equals JavaScript's", () => {
  for (const t of TARGETS) {
    for (const name of FIXTURES) {
      it.skipIf(!t.ok)(`${name} on ${t.lang}`, () => {
        const want = js(name);
        const d = build(name, t.lang);
        expect(t.exec(name, d)).toBe(want);
      }, 300_000);
    }
  }
});
