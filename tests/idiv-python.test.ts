import { describe, it, expect } from "vitest";
import { execFileSync } from "child_process";
import * as path from "path";
import * as fs from "fs";
import { fileURLToPath } from "url";
import { compileRangerWithFlags } from "./helpers/compiler";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, ".output-idiv");
const FIXTURE = "tests/fixtures/idiv_signs.rgr";
const EXPECTED = "-3\n-3\n3\n3\n-3\n";

function hasPython(): boolean {
  try {
    execFileSync("python3", ["--version"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

describe("idiv truncates toward zero", () => {
  it("es6", () => {
    const r = compileRangerWithFlags(FIXTURE, "es6", OUT);
    expect(r.success, r.error || r.output).toBe(true);
    const out = execFileSync(process.execPath, [path.join(OUT, "idiv_signs.js")], { encoding: "utf8" });
    expect(out).toBe(EXPECTED);
  });

  it.skipIf(!hasPython())("python agrees with es6", () => {
    const r = compileRangerWithFlags(FIXTURE, "python", OUT);
    expect(r.success, r.error || r.output).toBe(true);
    const file = path.join(OUT, "idiv_signs.py");
    expect(fs.readFileSync(file, "utf8")).not.toMatch(/\/\/ \(/);
    const out = execFileSync("python3", [file], { encoding: "utf8" });
    expect(out).toBe(EXPECTED);
  });
});
