import { describe, it, expect } from "vitest";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename2 = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename2), "..");

/**
 * lib/prop — property tests with shrinking (RgProp.rgr) and model checking of
 * state machines (RgModel.rgr), the same on every target.
 *
 * tests/native/prop_demo.rgr runs five properties and prints one report line
 * each. Four of them fail on purpose, and each has exactly one smallest
 * counterexample, so the es6 lines below say what shrinking must reach. Every
 * other target whose toolchain is on PATH is compared with es6 byte for byte:
 * the generator is a Wichmann–Hill RNG whose products stay below 2^31, so a
 * seed gives the same cases, the same failure and the same shrink steps on
 * every target.
 *
 * tests/native/model_demo.rgr checks four state machines breadth first: the
 * Die Hard jugs, a lock that looks before it takes, Peterson's lock and two
 * locks taken in opposite order. The failing ones must report their SHORTEST
 * trace, which breadth-first order guarantees, and Peterson must hold.
 */

const OUT = path.join(ROOT, "tmp", "prop-targets");

const PROP_EXPECTED = [
  "reverse twice: ok, 100 cases",
  "all below seven: FAILED after 71 cases, smallest [7] (from [5, 7], 1 shrink steps, seed 1)",
  "max is in the list: FAILED after 5 cases, smallest [0] (from [0], 0 shrink steps, seed 3)",
  'no ab: FAILED after 63 cases, smallest "ab" (from "ab", 0 shrink steps, seed 5)',
  "one of two below five: FAILED after 128 cases, smallest (5, 5) (from (5, 5), 0 shrink steps, seed 11)",
];

const MODEL_EXPECTED = [
  "die hard: FAILED, invariant broken after 6 steps (15 states seen): fill big, big into small, empty small, big into small, fill big, big into small -> (3, 4)",
  "look then take: FAILED, invariant broken after 4 steps (9 states seen): A sees it free, B sees it free, A takes it, B takes it -> (2, 2, 1, 1)",
  "peterson: ok, 20 states, depth 6",
  "two locks: FAILED, deadlock after 2 steps (6 states seen): A takes lock 1, B takes lock 2 -> (1, 1, 1, 2)",
];

const DEMOS = [
  { name: "prop_demo", src: "tests/native/prop_demo.rgr", expected: PROP_EXPECTED, what: "finds each failure and shrinks it to the smallest counterexample" },
  { name: "model_demo", src: "tests/native/model_demo.rgr", expected: MODEL_EXPECTED, what: "reports the shortest trace to each failure, and Peterson holds" },
];

type Target = { name: string; flag: string; ext: string; tool: string; build?: (f: string) => string[]; run: (f: string) => string[] };

const TARGETS: Target[] = [
  { name: "python", flag: "-l=python", ext: "py", tool: "python3", run: (f) => ["python3", f] },
  { name: "go", flag: "-l=go", ext: "go", tool: "go", run: (f) => ["go", "run", f] },
  {
    name: "cpp",
    flag: "-l=cpp",
    ext: "cpp",
    tool: "g++",
    build: (f) => ["g++", "-std=c++17", "-O2", "-o", f.replace(/\.cpp$/, ".bin"), f],
    run: (f) => [f.replace(/\.cpp$/, ".bin")],
  },
  {
    name: "rust",
    flag: "-l=rust",
    ext: "rs",
    tool: "rustc",
    build: (f) => ["rustc", "-O", "-o", f.replace(/\.rs$/, ".bin"), f],
    run: (f) => [f.replace(/\.rs$/, ".bin")],
  },
];

function hasTool(name: string): boolean {
  try {
    execFileSync(process.platform === "win32" ? "where" : "which", [name], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function compile(demo: string, src: string, flag: string, ext: string): string {
  fs.mkdirSync(OUT, { recursive: true });
  const rel = path.relative(ROOT, OUT).replace(/\\/g, "/");
  const file = `${demo}.${ext}`;
  execFileSync(process.execPath, ["dist/rgrc.js", flag, src, `-d=${rel}`, `-o=${file}`, "-nodecli"], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, RANGER_LIB: "./compiler/Lang.rgr:./lib/stdops.rgr:./lib" },
    maxBuffer: 64 * 1024 * 1024,
  });
  return path.join(OUT, file);
}

function run(cmd: string[]): string {
  return execFileSync(cmd[0], cmd.slice(1), { cwd: OUT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

const lines = (s: string) => s.split("\n").filter((l) => l.length > 0);

for (const demo of DEMOS) {
  describe(`lib/prop: ${demo.name}`, () => {
    it(`es6 ${demo.what}`, () => {
      const f = compile(demo.name, demo.src, "-es6", "js");
      expect(lines(run([process.execPath, f]))).toEqual(demo.expected);
    }, 120000);

    for (const t of TARGETS) {
      it.skipIf(!hasTool(t.tool))(`${t.name} prints what es6 prints`, () => {
        const f = compile(demo.name, demo.src, t.flag, t.ext);
        if (t.build) {
          const b = t.build(f);
          execFileSync(b[0], b.slice(1), { cwd: OUT, stdio: "pipe" });
        }
        expect(lines(run(t.run(f)))).toEqual(demo.expected);
      }, 300000);
    }
  });
}
