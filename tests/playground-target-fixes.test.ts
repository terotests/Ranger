import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { compileRangerWithFlags } from "./helpers/compiler";

// Playground examples that compiled but could not build or printed nothing on
// one target (checked 2026-12-19 against every toolchain). Each case reads the
// written code, so no toolchain is needed here; tests/double-text-targets
// runs the double formatting on the toolchains that are installed.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, ".output-playground-fixes");

function written(fixture: string, lang: string, file: string): string {
  const dir = path.join(OUT, lang, path.basename(fixture, ".rgr"));
  const r = compileRangerWithFlags(fixture, lang, dir);
  expect(r.success, r.error || r.output).toBe(true);
  return fs.readFileSync(path.join(dir, file), "utf8");
}

describe("playground examples on every target", () => {
  it("Go: str2int imports strconv", () => {
    const go = written("tests/fixtures/infix_method_call.rgr", "go", "infix_method_call.go");
    expect(go).toContain("strconv.ParseInt");
    expect(go).toMatch(/import \([^)]*"strconv"/);
  });

  it("Scala: `sfn m@(main)` writes the application object", () => {
    const scala = written("tests/fixtures/hello.rgr", "scala", "hello.scala");
    expect(scala).toMatch(/object AppHelloWorld extends App \{[\s\S]*println\( "Hello World" \)/);
  });

  it("C#: a class called Main keeps its entry point in a nested class", () => {
    const cs = written("tests/fixtures/shape_methods.rgr", "csharp", "shape_methods.cs");
    expect(cs).not.toMatch(/class Main\s*\{\s*static void Main\(/);
    expect(cs).toContain("static class __RangerEntry { static void Main( string [] args ) { __RangerMain(args); } }");
  });

  it("Swift: find_process passes the path label", () => {
    const sw = written("tests/fixtures/process_named_paths.rgr", "swift6", "process_named_paths.swift");
    expect(sw).toContain('findByPath(path: "app.alpha")');
  });
});
