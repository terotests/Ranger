import { describe, it, expect } from "vitest";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

// PHP arrays are values: an array or map parameter the function grows or
// changes is taken by reference (`&$out`), also through a call that hands it
// on, in a constructor and in an overriding method. An argument that is not a
// variable goes to it through `...[ ]`, so PHP neither refuses a literal nor
// warns. The PHP build prints what the JavaScript one does.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const OUT = path.join(__dirname, ".output-php-array-params");
const SRC = path.join(__dirname, "fixtures", "php_array_params.rgr");

const has = (cmd: string) => {
  try {
    execFileSync(cmd, ["--version"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
};
const run = (cmd: string, args: string[], cwd: string) =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: 120_000 });

function build(lang: string, file: string): string {
  const dir = path.join(OUT, lang);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const log = run(process.execPath, ["dist/rgrc.js", `-l=${lang}`, SRC, `-d=${dir}`, `-o=${file}`, "-nodecli"], ROOT);
  expect(log).not.toContain("FAIL");
  return dir;
}

const EXPECTED = ["5", "x,a,b,made,m,sub 1 1", "1 1"].join("\n");

describe("PHP: array parameters a function changes", () => {
  it("es6 gives the expected lines", () => {
    const d = build("es6", "main.js");
    expect(run(process.execPath, ["main.js"], d).trim()).toBe(EXPECTED);
  });
  it.skipIf(!has("php"))("php gives the same lines, with no warning", () => {
    const d = build("php", "main.php");
    const src = fs.readFileSync(path.join(d, "main.php"), "utf8");
    expect(src).toContain("function add( &$out , $x )");
    expect(src).toContain("...[Main::empty(), \"y\"]");
    const r = execFileSync("php", ["main.php"], { cwd: d, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
    expect(r.trim()).toBe(EXPECTED);
  });
});
