/**
 * C# literals the writer has to spell out.
 *
 * - U+2028, U+2029 and U+0085 are new-line characters to the C# lexer: a raw
 *   one inside a string literal ends it ("Newline in constant"). They are
 *   written as \u escapes.
 * - Ranger `int` is C# `int` (32 bits). A literal past that range is a C#
 *   `long`, so `int h = 2166136261` and `int m = x & 4294967295` were CS0266.
 *   The writer narrows such a value with `unchecked((int)(...))`, keeping the
 *   low 32 bits as C++ does.
 */
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { compileRangerToCSharp, compileAndRunCSharp, isCSharpAvailable } from "./helpers/compiler";

const FIXTURE = "tests/fixtures/csharp_literals.rgr";
const OUT = path.join(__dirname, ".output-csharp", "csharp_literals.cs");

describe("C# literals", () => {
  it("escapes line and paragraph separators and NEL in string literals", () => {
    const r = compileRangerToCSharp(FIXTURE);
    expect(r.success, r.error).toBe(true);
    const cs = fs.readFileSync(OUT, "utf8");
    expect(cs).toContain('"a\\u2028b\\u2029c\\u0085d"');
    for (const c of [0x2028, 0x2029, 0x85]) expect(cs.includes(String.fromCharCode(c))).toBe(false);
  });

  it("narrows integer literals past 32 bits to int", () => {
    const r = compileRangerToCSharp(FIXTURE);
    expect(r.success, r.error).toBe(true);
    const cs = fs.readFileSync(OUT, "utf8");
    expect(cs).toContain("int h = unchecked((int)2166136261);");
    expect(cs).toContain("int mask = unchecked((int)(((5) & (4294967295))));");
  });

  it.skipIf(!isCSharpAvailable())("compiles and runs", () => {
    const { compile, run } = compileAndRunCSharp(FIXTURE);
    expect(compile.success, compile.error).toBe(true);
    expect(run?.success, run?.error).toBe(true);
    expect(run?.output.trim().split(/\r?\n/)).toEqual(["7", "5", "-2128831035"]);
  });
});
