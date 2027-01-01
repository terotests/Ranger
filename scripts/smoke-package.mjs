// The package npm users get, tried once before it is published: pack it,
// install the tarball in an empty project, compile one program to three
// targets and run the JavaScript one. The compiler's own suites run in CI
// (.github/workflows/publish-suite.yml), not here.
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dir = mkdtempSync(join(tmpdir(), "ranger-pack-"));
const text = (name) => readFileSync(join(root, name), "utf8");
const version = JSON.parse(text("package.json")).version;

// npm shows the README that was in the package, for good: it names no version
// of its own (the badge reads npm), and the changelog has this release.
if (/^\W*version\W+\d+\.\d+/im.test(text("README.md").slice(0, 2000))) {
  throw new Error("README.md states a version number; leave it to the npm badge");
}
if (!text("CHANGELOG.md").includes(`\n## [${version}]`)) {
  throw new Error(`CHANGELOG.md has no "## [${version}]" heading`);
}
if (!text("compiler/cli/CLIConsole.rgr").includes(`compilerVersion:string "${version}"`)) {
  throw new Error(`compiler/cli/CLIConsole.rgr does not say ${version}`);
}

const run = (cmd, cwd) => execSync(cmd, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
try {
  run(`npm pack --pack-destination "${dir}"`, root);
  const tarball = readdirSync(dir).find((f) => f.endsWith(".tgz"));
  writeFileSync(join(dir, "package.json"), '{"private":true}');
  run(`npm install --omit=optional --no-audit --no-fund "./${tarball}"`, dir);
  const installed = JSON.parse(readFileSync(join(dir, "node_modules/ranger-compiler/package.json"), "utf8")).version;
  if (installed !== version) throw new Error(`packed ${installed}, expected ${version}`);
  run(`node -e "require('ranger-compiler')"`, dir);
  writeFileSync(
    join(dir, "hello.rgr"),
    'class Hello {\n  static fn main@(main):void () {\n    def xs:[string] ([] "one" "two")\n    print ("hello " + (join xs " "))\n  }\n}\n',
  );
  for (const [target, file] of [["es6", "hello.js"], ["go", "hello.go"], ["rust", "hello.rs"]]) {
    run(`npx --no-install rgrc -l=${target} ./hello.rgr -d=./out -o=${file} -nodecli`, dir);
    if (readFileSync(join(dir, "out", file), "utf8").length < 50) throw new Error(`${target}: no output`);
  }
  const said = run("node out/hello.js", dir).trim();
  if (said !== "hello one two") throw new Error(`the compiled program printed ${JSON.stringify(said)}`);
  console.log(`ok: ranger-compiler ${installed} packs, installs, compiles and runs`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
