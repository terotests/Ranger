// ============================================================================
// rust-csharp-speed.test.ts — forms of the Rust lowering that make C# fast.
// ============================================================================
//
// Found profiling CErXes on .NET (JSZip 20.5 s -> ~10 s):
// - A Clone struct whose fields nothing writes into (V) never changes after
//   it is made, so its rs_clone answers the same object: a copy of a Copy
//   struct allocated a new object on every read. P, whose field is
//   assigned, keeps a real copy.
// - A `let mut s = String::new()` that `&mut s` hands to functions is kept
//   in its RsBox_string from the start: boxing a copy per call and reading
//   it back made building a string by pushes quadratic.
// - A match on an integer with many literal arms is a C# `switch` (a jump
//   table) instead of an if / else chain; a `break` or labelled `continue`
//   in an arm still leaves the loop (through a flag, the switch being a
//   level of its own). Arms after a guard stay in order inside `default`.
// - A union case nothing extends is `sealed`, so `x is Case` is one type
//   handle compare.
// - `&s[a..b]` (byte positions) is RgU8.Slice: an encoding of the whole
//   text per slice made a split of a long string quadratic.

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { spawnSync } from "child_process";

const ROOT = path.resolve(__dirname, "..");
const SRC = "tests/fixtures/rust_csharp_speed/app.rgr";
const OUT = path.join(ROOT, "tests", ".output", "rust-csharp-speed");
const EXPECTED = "1.5 1 7 012345678901 one,three-four,three-four,eight,big,other,seven, 354 3 1010 h\u00e9llo";

function hasDotnet(): boolean {
  return spawnSync("dotnet", ["--version"], { encoding: "utf8" }).status === 0;
}

function compile(lang: string, file: string): string {
  const dir = path.join(OUT, lang);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const extra = lang === "es6" ? ["-nodecli"] : [];
  const r = spawnSync("node", ["dist/rgrc.js", `-l=${lang}`, SRC, ...extra, `-d=${path.relative(ROOT, dir)}`, `-o=${file}`], { cwd: ROOT, encoding: "utf8" });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  expect(r.status === 0 && !out.includes("[FAIL]"), out).toBe(true);
  return path.join(dir, file);
}

describe("Rust lowering on C#: speed forms", () => {
  it("es6 prints the expected line", () => {
    const js = compile("es6", "app.js");
    const r = spawnSync("node", [js], { encoding: "utf8" });
    expect(r.stdout.trim()).toBe(EXPECTED);
  });

  it("writes the C# forms", () => {
    const cs = fs.readFileSync(compile("csharp", "app.cs"), "utf8");
    expect(cs).toMatch(/internal V rs_clone\(\) \{\s*return this;/);
    expect(cs).toMatch(/internal P rs_clone\(\) \{\s*P c = new P\(\);/);
    expect(cs).toContain("RsBox_string s_box = new RsBox_string();");
    expect(cs).toContain("RsMod_speed.push_digit(s_box, (i % 10));");
    expect(cs).toContain("switch (code )");
    expect(cs).toContain("switch (op )");
    expect(cs).toContain("sealed class K_Num");
    expect(cs).toContain("RgU8.Slice(s, 0, i)");
  });

  // the dotnet SDK: the Rust prelude's C# uses ranges (C# 8), which Mono's
  // mcs does not read
  it.skipIf(!hasDotnet())("compiles and runs on .NET", () => {
    const cs = compile("csharp", "app.cs");
    const dir = path.dirname(cs);
    fs.writeFileSync(path.join(dir, "app.csproj"), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework>
  <Nullable>disable</Nullable><NoWarn>CS0162;CS0168;CS0219;CS8981;CS0414;CS0649;CS0169</NoWarn></PropertyGroup>
</Project>`);
    const r = spawnSync("dotnet", ["run", "-c", "Release"], { cwd: dir, encoding: "utf8", timeout: 280000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1" } });
    expect(r.status, (r.stdout ?? "") + (r.stderr ?? "")).toBe(0);
    expect(r.stdout.trim()).toBe(EXPECTED);
  }, 300000);
});
