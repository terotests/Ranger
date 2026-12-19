import { describe, it, expect } from "vitest";
import { execFileSync } from "child_process";
import * as path from "path";
import * as fs from "fs";
import { fileURLToPath } from "url";
import { compileRangerWithFlags } from "./helpers/compiler";

// A double printed as text must read the same on every target. Each language's
// own formatter disagrees (Python and Rust write inf, Go +Inf, PHP INF; Java,
// Kotlin, Dart, Swift and Scala write 3.0), so to_string, double2str and
// string `+` go through one helper per target that writes what JavaScript
// writes. Targets whose toolchain is not installed are skipped.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, ".output-double-text");
const FIXTURE = "tests/fixtures/double_text.rgr";
const EXPECTED = [
  "Infinity",
  "-Infinity",
  "NaN",
  "-Infinity",
  "3",
  "2.5",
  "3",
  "a Infinity",
  "-Infinity b",
  "c NaN 3 2.5",
].join("\n") + "\n";

function has(cmd: string, args: string[] = ["--version"]): boolean {
  try {
    execFileSync(cmd, args, { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function build(lang: string): string {
  const dir = path.join(OUT, lang);
  const r = compileRangerWithFlags(FIXTURE, lang, dir);
  expect(r.success, r.error || r.output).toBe(true);
  return dir;
}

const run = (cmd: string, args: string[], cwd: string) =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

describe("double to text agrees with JavaScript", () => {
  it("es6", () => {
    const d = build("es6");
    expect(run(process.execPath, ["double_text.js"], d)).toBe(EXPECTED);
  });

  it.skipIf(!has("python3"))("python", () => {
    const d = build("python");
    expect(run("python3", ["double_text.py"], d)).toBe(EXPECTED);
  });

  it.skipIf(!has("php"))("php", () => {
    const d = build("php");
    expect(run("php", ["double_text.php"], d)).toBe(EXPECTED);
  });

  it.skipIf(!has("go", ["version"]))("go", () => {
    const d = build("go");
    expect(run("go", ["run", "double_text.go"], d)).toBe(EXPECTED);
  }, 120_000);

  it.skipIf(!has("g++"))("cpp", () => {
    const d = build("cpp");
    run("g++", ["-std=c++17", "-o", "double_text", "double_text.cpp"], d);
    expect(run("./double_text", [], d)).toBe(EXPECTED);
  }, 120_000);

  it.skipIf(!has("rustc"))("rust", () => {
    const d = build("rust");
    run("rustc", ["-o", "double_text", "double_text.rs"], d);
    expect(run("./double_text", [], d)).toBe(EXPECTED);
  }, 120_000);

  it.skipIf(!has("javac", ["-version"]))("java", () => {
    const d = build("java7");
    const files = fs.readdirSync(d).filter((f) => f.endsWith(".java"));
    run("javac", files, d);
    expect(run("java", ["-cp", ".", "double_text"], d)).toBe(EXPECTED);
  }, 120_000);

  it.skipIf(!has("kotlinc", ["-version"]))("kotlin", () => {
    const d = build("kotlin");
    run("kotlinc", ["double_text.kt", "-include-runtime", "-d", "double_text.jar"], d);
    expect(run("java", ["-jar", "double_text.jar"], d)).toBe(EXPECTED);
  }, 300_000);

  it.skipIf(!has("dart"))("dart", () => {
    const d = build("dart");
    expect(run("dart", ["run", "double_text.dart"], d)).toBe(EXPECTED);
  }, 120_000);

  it.skipIf(!has("swiftc", ["-version"]))("swift", () => {
    const d = build("swift6");
    run("swiftc", ["-o", "double_text", "double_text.swift"], d);
    expect(run("./double_text", [], d)).toBe(EXPECTED);
  }, 300_000);

  it.skipIf(!has("scalac", ["-version"]))("scala", () => {
    const d = build("scala");
    run("scalac", ["-d", ".", "double_text.scala"], d);
    const obj = /^object (\w+) extends App/m.exec(fs.readFileSync(path.join(d, "double_text.scala"), "utf8"));
    expect(obj).not.toBeNull();
    expect(run("scala", ["-cp", ".", obj![1]], d)).toBe(EXPECTED);
  }, 300_000);
});
