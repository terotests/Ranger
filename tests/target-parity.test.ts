// ============================================================================
// target-parity.test.ts — faults found by writing one SQL engine in Ranger and
// building it for every target (ISSUES.md #108), each against what es6 prints.
// ============================================================================
import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { execSync, spawnSync } from "child_process";

const ROOT = path.resolve(__dirname, "..");
const FIX = "tests/fixtures/target_parity";
const OUT = path.join(ROOT, "tests", ".output", "target-parity");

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

const EXT: Record<string, string> = { es6: "js", rust: "rs", go: "go", cpp: "cpp", python: "py", php: "php", dart: "dart", scala: "scala" };
const TOOL: Record<string, string> = {
  rust: "rustc --version",
  go: "go version",
  cpp: "g++ --version",
  python: "python3 --version",
  php: "php --version",
};

function write(src: string, lang: string, flags: string[] = []): string {
  const name = path.basename(src).replace(/\W/g, "_");
  const dir = path.join(OUT, name, lang + flags.join(""));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const file = `main.${EXT[lang]}`;
  const c = run("node", ["dist/rgrc.js", `-l=${lang}`, `${FIX}/${src}`, "-nodecli", ...flags, `-d=${path.relative(ROOT, dir)}`, `-o=${file}`]);
  expect(c.status === 0 && !c.out.includes("[FAIL]"), c.out).toBe(true);
  return path.join(dir, file);
}

function printed(src: string, lang: string, flags: string[] = []): string {
  const file = write(src, lang, flags);
  const bin = path.join(path.dirname(file), "main.bin");
  if (lang === "es6") return run("node", [file]).stdout;
  if (lang === "python") return run("python3", [file]).stdout;
  if (lang === "php") return run("php", ["-d", "xdebug.mode=off", file]).stdout;
  const b =
    lang === "rust"
      ? run("rustc", ["--edition", "2021", "-A", "warnings", "-o", bin, file])
      : lang === "go"
        ? run("go", ["build", "-o", bin, file])
        : run("g++", ["-std=c++17", "-w", "-o", bin, file]);
  expect(b.status, b.out).toBe(0);
  return run(bin, []).stdout;
}

const CASES: [string, string[], string][] = [
  // a write to a map, list or set that is an element of a Vec lands there
  ["place.rs", ["go", "cpp", "php", "python"], "3 4 9\n7\ntrue\n2\n26\n1 4\n"],
  ["tables.rs", ["go", "cpp", "php", "python"], "true false\n2\n2\nfalse\n"],
  // `go_import:` / `cpp_import:` arms of ranger::native!
  ["native_import.rs", ["go", "cpp"], "one\ntwo\n"],
  ["names.rgr", ["rust", "go", "cpp", "php", "python"], "2\n3\n5\nx\nz\n3\n-1\n-3\n3\n-3\n"],
  ["copies.rgr", ["rust", "go", "cpp", "php", "python"], "20\ns1s2\ntwo:3 two:3\n2\nn10\n"],
  ["loops.rgr", ["rust", "go", "cpp", "php", "python"], "23988\n35982\n35982\n71964\na4000b4000x40003\n"],
  // PHP's loose `==`: '1e1' is '10', a key "12" is the int 12, objects by fields
  ["equal.rgr", ["rust", "go", "cpp", "php", "python"], "ne\nne\n0\n1\n1\nkey\nkey2\n0\nother\ntwo\nhas\ngood\n"],
  // small objects that never change after they are made are C++ values
  ["frozen.rgr", ["rust", "go", "cpp", "php", "python"], [
    "sa text longer than the small string buffer",
    "sa text longer than the small string buffer",
    "replace sa text longer than the small string buffer",
    "head sa text longer than the small string buffer",
    "grown i7",
    "two i7",
    "i99",
    "field 99",
    "same",
    "no best",
    "best i8 was i7",
    "5seen",
    "two keys",
    "one key",
    "abc",
    "sa value that does not fit in place 0 / a value that does not fit in place 0",
    "sa value that does not fit in place 1 / a value that does not fit in place 1",
    "sa value that does not fit in place 2 / a value that does not fit in place 2",
    "3",
  ].join("\n") + "\n"],
  // objects held in place by other small objects, and values moved on
  ["taken.rgr", ["rust", "go", "cpp", "php", "python"], [
    "6",
    "first second",
    "number",
    "a name that needs its own memory|a name that needs its own memory",
    "another name that is long enough|another name that is long enough|another name that is long enough",
    "1 2",
    "kept over every turn of the loop",
    "ring",
  ].join("\n") + "\n"],
  // a small unchanging class with an i64 field; keys that differ at the end
  ["wide_cell.rgr", ["rust", "go", "cpp", "php", "python"], [
    "9000000000 9000000001",
    "a text longer than the small string buffer",
    "4568493 3000",
  ].join("\n") + "\n"],
  // `Result`, enums and `?`: C++ hands the values on without copying them
  ["results.rs", ["go", "cpp", "php", "python"], [
    "ok -",
    "ok 42",
    "error not a number: 4x2",
    "ok (a text longer than the small string buffer 7)",
    "error not a number: z",
    "ok one;2;-;",
    "ok (x one)",
    "error not a number: ?",
    "1;more;",
  ].join("\n") + "\n"],
  // a long if/else chain on one number: C++ jumps to the arm
  ["int_chain.rgr", ["rust", "go", "cpp", "php", "python"], [
    "-2 other",
    "-1 minus one",
    "0 other",
    "1 one",
    "2 two",
    "3 three or four",
    "4 three or four",
    "5 five",
    "6 other",
    "7 seven to nine",
    "8 seven to nine",
    "9 seven to nine",
    "10 other",
    "run 1085",
    "2,3,5,5,6,7,99,",
  ].join("\n") + "\n"],
  // shared, weak, inherited and replaced objects
  ["pointers.rgr", ["rust", "go", "cpp", "php", "python"], [
    "a 2",
    "up oak",
    "elm",
    "a",
    "left 0 a",
    "area 25",
    "sum 499500",
    "tags green,small,seen",
    "none []",
  ].join("\n") + "\n"],
];

describe("one program, the same answer on every target", () => {
  for (const [src, langs, expected] of CASES) {
    it(`${src}: es6`, () => expect(printed(src, "es6")).toBe(expected), 60000);
    for (const lang of langs) {
      it.skipIf(!has(TOOL[lang]))(`${src}: ${lang}`, () => expect(printed(src, lang)).toBe(expected), 180000);
    }
  }

  // rg_rc, the pointer of -cpp-single-thread; needs libstdc++
  const LIBSTDCXX = spawnSync("g++", ["-E", "-x", "c++", "-"], { input: "#include <memory>\n#ifndef __GLIBCXX__\n#error\n#endif\n" }).status === 0;
  for (const src of ["pointers.rgr", "frozen.rgr", "copies.rgr", "taken.rgr", "wide_cell.rgr", "results.rs"]) {
    it.skipIf(!LIBSTDCXX)(`${src}: cpp -cpp-single-thread -native-fast-alloc`, () => {
      const expected = CASES.find((c) => c[0] === src)![2];
      expect(printed(src, "cpp", ["-cpp-single-thread", "-native-fast-alloc"])).toBe(expected);
    }, 180000);
  }

  it("dart and scala: % and continue", () => {
    expect(fs.readFileSync(write("names.rgr", "dart"), "utf8")).toContain(".remainder(");
    expect(fs.readFileSync(write("names.rgr", "scala"), "utf8")).toContain("__continue__.breakable");
  });
});

describe("no copies the program did not ask for", () => {
  it("C++: a scope handed down is const&, a string case compares in place", () => {
    const code = fs.readFileSync(write("copies.rgr", "cpp"), "utf8");
    expect(code).toMatch(/Ev::eval\( int depth , const std::shared_ptr<Env>& env \)/);
    expect(code).toContain('std::string_view("a_rather_long_keyword_one", 25)');
  });

  it("C++: a class with an i64 field is a value too", () => {
    const code = fs.readFileSync(write("wide_cell.rgr", "cpp"), "utf8");
    expect(code).toContain("std::vector<Cell> row;");
  });

  it("C++: a program with a map includes <cstdint>, which its index needs", () => {
    const code = fs.readFileSync(write("equal.rgr", "cpp"), "utf8");
    expect(code).toContain("class rg_ordered_map");
    expect(code).toMatch(/#include\s+<cstdint>/);
  });

  it("C++: an unchanging small class is a value, read in place and moved", () => {
    const code = fs.readFileSync(write("frozen.rgr", "cpp"), "utf8");
    expect(code).toContain("std::vector<Val> vals;");
    expect(code).toContain("std::vector<std::shared_ptr<Mark>> marks;");
    expect(code).toContain("void put( const Val& v );");
    // the callee replaces the element it was handed: that call keeps a copy
    expect(code).toContain("b->replace(Val(b->vals.at(0)));");
    expect(code).toContain("all.push_back( std::move(t)  );");
    expect(code).toMatch(/static const std::string rg_str_\d+/);
  });

  it("C++: a long chain on one number gets a jump, a short one does not", () => {
    const code = fs.readFileSync(write("int_chain.rgr", "cpp"), "utf8");
    expect(code).toContain("switch (op) { case 1: goto rg_arm1; case 2: goto rg_arm2; case 3: goto rg_arm3; case 4: goto rg_arm3;");
    expect(code).toContain("if ( op == 3 || op == 4 ) { rg_arm3:;");
    // the second test of 2 is never reached: no case for it
    expect(code.match(/case 2: goto/g)?.length).toBe(2);
    expect(fs.readFileSync(write("frozen.rgr", "cpp"), "utf8")).not.toContain("goto rg_arm");
  });

  it("C++ from Rust: #[inline(always)] is passed on, #[inline] stays plain", () => {
    const code = fs.readFileSync(write("inline_always.rs", "cpp"), "utf8");
    expect(code).toContain("__attribute__((always_inline))");
    expect(code).toMatch(/RG_INLINE\b.*\btwice\(/);
    expect(code).toMatch(/RG_INLINE\b.*\bget\(/);
    expect(code).not.toMatch(/RG_INLINE\b.*\bother\(/);
  });

  it("Rust: a loop over objects held by value copies none of them", () => {
    const code = fs.readFileSync(write("loops.rgr", "rust"), "utf8");
    expect(code).toContain("for c in &self.cols {");
    expect(code).toContain("for (k, c) in (0i64..).zip(self.cols.iter()) {");
    expect(code).toContain("let __it_c = std::mem::take(&mut self.cols);");
    expect(code).toContain("self.cols = __it_c;");
    expect(code).not.toMatch(/cloned\(\)|cols\.clone\(\)|\bc\.clone\(\)/);
  });

  it("Rust: a value made in the function moves out", () => {
    const code = fs.readFileSync(write("copies.rgr", "rust"), "utf8");
    expect(code).not.toMatch(/\bout\.clone\(\)/);
    expect(code).not.toMatch(/\.clone\(\)\.clone\(\)/);
    expect(code).not.toMatch(/format!\([^\n]*\)\.clone\(\)/);
  });
});
