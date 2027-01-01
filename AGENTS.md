# Agent guidelines

Notes for AI agents (Claude Code, Cursor, …) working in this repository.

## Language docs (start here)

Prefer the published docs over the old `ai/` guides:

| Resource | Use for |
| --- | --- |
| [Questions and answers (FAQ)](https://terotests.github.io/Ranger/docs/faq/) | Arrays, `!`, singletons, JSON/`@serialize`, memory annotations, **why a call does not compile**, operator lookup |
| [Documentation site](https://terotests.github.io/Ranger/docs/) | Install, types, optionals, ownership, generated operator reference |
| [`ai/QUICKREF.md`](ai/QUICKREF.md) | Offline syntax card |
| [`ai/README.md`](ai/README.md) | Index of the remaining local AI notes |

Source files use the **`.rgr`** extension (not `.clj`). Entry point: `sfn main:void ()`.

## Licenses

- Ranger-authored code outside `gallery/`: **MIT** unless a file says otherwise (`LICENSE-MIT`). That includes `lib/evg` (the EVG layout engine) and `lib/image` (JPEG / PNG codecs); both moved out of `gallery/` and to MIT in September 2026.
- Ranger-authored code under `gallery/`: **AGPL-3.0-or-later** unless a file says otherwise (`gallery/LICENSE`, `LICENSE-AGPL-3.0`).
- Third-party files keep their own licenses. Do not treat a path as a relicensing of vendor code.
- Generated output follows the source license, not the compiler. Compiled gallery programs stay AGPL. Runtime helpers the compiler writes are MIT.
- Root [`LICENSE`](LICENSE) is the mixed-license overview, not a single license text.
- Gallery may import `lib/` and `compiler/`. **Never** import `gallery/` from `lib/` or `compiler/`. `lib/evg` imports `pkg:image`, nothing from the gallery; the pieces that need the gallery's rasteriser and fonts (`EVGWindow`, `EVGTextFit`, `EVGContextMeasurer`, the ruler and toolbar views) are the AGPL package `gallery/evg_window`.
- Gallery code imports EVG as a package: `Import "pkg:evg/EVGElement.rgr"` with `"evg": { "path": "../../lib/evg" }` in that package's `ranger.json` (same for `pkg:image/…` and `pkg:evg_window/…`). Do not write `../../lib/evg/…`.
- `lib/evg` and `lib/image` are **not in this repository**: they come from [terotests/evg](https://github.com/terotests/evg) (`storm/`, `image/`) at the commit the root `ranger.json` pins, and `npm run deps` (run by `npm ci`) puts them there. Do not edit them here — the next `npm run deps` overwrites the change and git never sees it. Change EVG in terotests/evg, then put the new commit in the root `ranger.json` (`"rev"`), `npm run deps`, and commit `ranger.json` and `ranger.lock`. To try an evg working tree against the gallery first: `npm run deps -- --from=../evg`.
- `gallery/vela` is the same: it comes from [terotests/VelaCharts](https://github.com/terotests/VelaCharts) (`vela/`). Change Vela there (its `npm test` runs the suite against a Ranger checkout beside it); `npm run deps -- --from=../VelaCharts` tries a working tree here.
- Details: [`LICENSING.md`](LICENSING.md).

## Git & pull-request workflow

These rules exist because work has been lost or landed in the wrong place before —
follow them exactly.

1. **Never push again to a PR that is already closed or merged.** A merged/closed
   PR is finished; it cannot track new work and must not be reused. For any
   follow-up, cut a **new branch** and open a new PR. If you have unmerged commits
   on a branch whose PR was already merged, move them onto a fresh branch based on
   the latest `master` rather than pushing more onto the old one.

2. **Open pull requests against `master`.** In this repo the integration branch is
   `master`. Do **not** target another feature branch as the PR base — a PR merged
   into a side branch does not reach `master` (this has happened). When you (or a
   UI) create the PR, confirm the base is `master` before merging.

3. **Always rebase onto the latest `master` before starting a new PR.** Fetch and
   rebase (or branch fresh) from `origin/master` so the branch is up to date and
   the PR diff contains only your changes:

   ```bash
   git fetch origin master
   git checkout -B <your-branch> origin/master   # fresh branch on latest master
   # …or, to update an existing branch: git rebase origin/master
   ```

### Quick checklist before opening a PR

- [ ] Branch is freshly based on / rebased onto `origin/master`.
- [ ] The PR base is `master` (not a feature branch).
- [ ] It is a **new** branch/PR, not a push to an already-merged one.
- [ ] `git log origin/master..HEAD` shows only the commits you intend to land.

## Releasing to npm

- In one PR: raise `version` in `package.json`, `package-lock.json` and
  `compiler/cli/CLIConsole.rgr` (then rebuild `dist/rgrc.js`), and
  rename `## [Unreleased]` in `CHANGELOG.md` to `## [x.y.z]` with a new empty
  `## [Unreleased]` above it.
- Never write a version number at the top of `README.md`. npm shows the
  README that was in the published package and it cannot be changed
  afterwards; the badge there reads the version from npm.
- Publishing a GitHub release (or running `publish.yml` by hand) publishes
  through npm trusted publishing, no token. `scripts/smoke-package.mjs` stops
  it when one of the rules above is broken. New features raise the minor
  version; fixes and faster output only the patch version.

## Building and running the compiler

- The compiler is **`dist/rgrc.js`**, and it is committed. `npm run compile`
  builds it from `compiler/*.rgr` with the current `dist/rgrc.js` and copies
  `Lang.rgr` / `stdops.rgr` next to it. Nothing is written to `bin/output.js`
  any more. `git checkout dist/rgrc.js` restores the last good build.
- `RANGER_LIB` is not needed. `dist/rgrc.js` finds `Lang.rgr`, `stdops.rgr`
  and `lib/` beside itself and in `../compiler/` and `../lib/`. The native
  self-host builds (`npm run selfhost:build:*`) copy the library beside the
  binary. Just run `node dist/rgrc.js -l=<target> file.rgr -d=<dir> -o=<name>`.
- A user program compiled without `-d` is written to `bin/<name>.js` under the
  current directory. That is program output, not the compiler; `bin/output.js`
  is ignored and must not be committed.
- New compiler code goes into a category folder with subcategories, not the
  flat `compiler/` directory (as `compiler/apidoc/` and `compiler/ast/`
  already are). Example: the Rust frontend is `compiler/frontend/rust/` with
  `lexer/`, `ast/`, `parser/`, `lower/` and `cli/` below it.
- `.rs` files are strict Rust modules (docs/plans/PLAN_RUST_SYNTAX.md):
  `rgrc` lowers them to Ranger, and `tests/rust-strict.test.ts` checks each
  target's output against rustc's. After changing a `rust` template in
  `Lang.rgr`, run `node scripts/gen-rust-prelude-ops.js` to regenerate the
  prelude crate's `runtime/rust/ranger/src/ops.rs`.
- A `.rs` entry file is lowered with every `mod x;` it reaches, as one
  crate; `ranger::import_rgr!("legacy")` inside `mod legacy { … }` imports
  `legacy.rgr`. `rgrc -l=rust -rust-module x.rgr` writes a `.rgr` file as a
  Rust module for that macro (every class an `Rc<RefCell<T>>`, no inner
  attributes). Fixtures: `tests/fixtures/rust_strict/crates/`,
  `tests/fixtures/rust_mixed/` (a cargo crate with `build.rs`).
- Ranger-only information in a `.rs` file (R7): `#[ranger::weak]` /
  `#[ranger::late]` on fields (the struct needs `#[ranger::fields]`: rustc
  runs no attribute macro on a field), `#[ranger::target(es6, go)]` on items,
  `ranger::native!(rust: expr, es6: "code {x}")`, `ranger::tree! { … }` and
  `#[ranger::serialize]` (`to_json` / `from_json`, JSON in
  `lib/rust/RsJson.rgr` and the prelude crate's `json.rs`, kept alike).
- `rgrc x.rgr -check -incremental` is the fast loop while editing: it
  writes nothing but a cache (`.<name>.check` in `-d`) and walks only the
  bodies of changed files while no declaration changed
  (`compiler/check/CheckCache.rgr`).
- `npm run test:changed` runs only the vitest files a change can reach
  (the branch's diff from `origin/master` plus uncommitted files): a changed
  test file, the tests that name a changed fixture or script, the tests of a
  target whose writer changed (`RangerRustClassWriter.rgr` → the files that
  compile `-l=rust`). Any other compiler or `lib/` change runs the whole
  suite. `--dry` prints the choice, `--base=<ref>` compares with another
  ref. It warns when a changed `compiler/*.rgr` is newer than
  `dist/rgrc.js`. Run the whole `npm test` before merging.
- Property tests: `Import "prop/RgProp.rgr"`, then
  `Prop.check(name gen cases seed (fn:boolean (v:PropValue) {…}))` and
  `Prop.report(r)`. A failure is shrunk to its smallest value; a seed gives
  the same report on every target (`tests/native/prop_demo.rgr`).
- Model checking: `Import "prop/RgModel.rgr"`, then `Model.check(name
  init maxStates deadlocks next invariant)`; `next` returns the steps
  (`Model.step(name state)`) a state can take, states are `PropValue`s
  (`PropValue.ofNums(3 ns)` for a tuple). The report is the shortest trace
  to a failure (`tests/native/model_demo.rgr`).
- `npm run selfhost:check:<target>` compiles the compiler for a target and
  runs that target's compiler or syntax check over it (`cpp`, `go`, `java`,
  `python`, `rust`, `llvm`, …).

## Optionals

- `if (!null? x) { … }` narrows `x` in the then block: `x.field` and
  `x.method()` need no `unwrap` there, also under `-strict`. `&&` of `!null?`
  checks narrows each one, and a path (`a.friend`) is narrowed as a whole.
  `if x { … }` on an optional object is the same test.
- Inside a narrowed block `def y:T x` takes the value: the compiler writes it
  as `def y:T (unwrap x)`, so `y` is not optional and every target gets one
  unwrap in its own spelling (`.value()`, `!`, `!!`, …). Writing
  `(unwrap x)` yourself gives the same code; the unwrap is never doubled.
- A class field declared without a value (`def output:Buffer`) is optional,
  but `-strict` treats it as present when the constructor assigns it at its
  top level (`output = …` or `this.output = …`, not inside an `if` or loop).
  Inside the constructor that holds after the assigning statement. A local
  copied from such a field (`def u:EVGUnit box.width`) counts as present too.
- `def model@(late):T` is a field set by an attach / bind / init method before
  it is read, like Kotlin's `lateinit`. `-strict` accepts reading it; the type
  and the generated code stay optional. Use it only when the program really
  sets it first; a field that may stay empty is `@(optional)` with checks.
- The flow narrows too: the else branch of `if (null? x)`, the rest of the
  block after `if (null? x) { return … }` (or `throw` / `break` / `continue`,
  or an if/else that exits both ways), the rest after
  `if (!null? x) { … } { return … }`, and after `x = <a value>`.
  `(null? a) || (null? b)` narrows both. `x = <an optional>` ends it. This
  narrowing is read by `-strict` and `def y:T x` only; generated code above
  the check is unchanged. After `x = <a value>` only `-strict` relies on it:
  `def y:T x` there keeps `y` optional, so an existing `(unwrap y)` still
  compiles.
- Paths narrow inside loops too: `if (null? p.friend) { continue }`.
- Not narrowed: reads above the check, the code after a then block that exits
  on some paths only, `||` of `!null?` tests, `&&` of `null?` tests, the else
  branch of `!null?`, and optional `int` / `double` values (`(unwrap n)` is
  still needed for arithmetic).
- A function whose body ends in an if/else that returns on both branches no
  longer reports "Function does not return any values!".
- Without `-strict` the compiler unwraps optionals automatically wherever
  they are read, so a missing check is not reported. Use `-strict` to find
  them. Every gallery entry point that compiles also compiles under `-strict`.
- On C++ every `@(optional)` is a `std::optional<T>` (objects are
  `std::optional<std::shared_ptr<T>>`, JSON objects and arrays
  `std::optional<rg_json_obj>` / `std::optional<rg_json_arr>`); an optional
  `boolean` and `charbuffer` stay bare. There is no `r_optional_primitive` any
  more. Tests and docs that expect `NULL` checks or `r_optional_primitive`
  describe the old output.

## Generic classes

- `class History @params(Op)` is type checked once per argument list
  (`History@(int)` is the class `History_int` to the checker). On C++, Java,
  C#, Kotlin, Scala, Dart, Go, TypeScript/JS, Python, PHP and Rust a template
  whose body only stores, moves and returns its parameter values is written
  ONCE as a generic class of the target (`template <class Op> class History`,
  `History<int>`, `struct History<Op>` + `impl<Op: Clone> History<Op>`).
  Other templates, and every template on Swift and LLVM, are written as one
  class per argument list.
- Rust: `StaticAnalyzer.settleRustNativeGenerics` runs after the ownership
  passes. A parameter typed by the type parameter is taken by value (`op: Op`)
  in the form and in every copy, so the call sites agree with the one
  signature. A template that extends, is extended, `does` a trait, has a
  method needing `__self_rc`, or is named like a prelude type (`Box`, `Vec`,
  …) keeps its copies.
- `-generics-report` prints the decision per template; `-no-native-generics`
  forces the copies. The check is `RangerFlowParser.checkNativeGenerics`; a
  writer asks `ctx.isNativeGenericInstance(cl)` / `ctx.isWrittenClass(cl)`.

## Ranger language gotchas

Ranger is **LISP / S-expression based**. Full answers with compiled output are in
the [FAQ](https://terotests.github.io/Ranger/docs/faq/#why-does-my-call-not-compile).
Short form:

- **A call on a dotted receiver may be written bare.** `return this.helper()`,
  `return P.staticHelper()`, `return a.b().c()` and `def v:int (this.helper() + 1)`
  all parse: the parser folds a `(` that touches a dotted name onto that name.
  `return (this.helper())` still works and is what older code says. A callee
  that is **not** dotted — a lambda held in a local — still needs its own
  parentheses: `return (fn1(3))`. See ISSUES.md #63.
- **Top-level functions.** A `fn` at the top level of `geometry.rgr` is the
  static method `geometry.fn`; `area(r)` without a receiver finds it from any
  file unless a local, parameter or method of the caller has that name, or two
  modules define it (ISSUES.md #104). A top-level `fn main:void ()` is the
  entry point.
- **One statement per line.** `{ def c:int 5 return c }` is a parse error.
- **Never start a statement with a parenthesised receiver.** Bind first:
  `def recv:T (expr)` then `recv.method()`. Inside an expression it is fine,
  including as an operand of an infix operator: `((unwrap x).v == 1)` and
  `(1 + (f()).v)` work (ISSUES.md #87). A method CALL on a parenthesised
  receiver inside an infix expression -- `((unwrap x).m() + 1)` -- still
  needs the receiver bound first, and so does one in a loop condition, which
  the compiler refuses with a message. See ISSUES.md #65.
- **Import each file via one consistent path form.** Mixed bare vs path imports
  of the same file used to break inherited-method resolution (ISSUES.md #64).
- **Typed array literals need a parenthesised group:** `([] _:T ( a b c ))`,
  not `([] _:T a b c)` (ISSUES.md #67). Untyped: `([] a b c)`.
- **Integer division is `idiv`**, not `/` (real division).
- **Elvis is prefix:** `(?? value fallback)`, not `(value ?? fallback)`.
- **Method names are not reserved any more.** `contains`, `startsWith`, `endsWith`, `trim`, `first`, `last`, `remove`, `insert`, `write`, `read`, `normalize`, `toString`, `has` and `sqrt` used to
  compile on a class and then fail at every call site with
  `Class X does not have method …`. They work now, with or without
  arguments and through `this.` (checked on es6, C++, Go, Python and Rust).
- **Arithmetic on a call result works** when the receiver is dotted:
  `(w - (Foo.bar() + 8))` parses. `(obj.method()).field` still does not — bind
  the object, then read the field.
- No `abs` builtin; inline the absolute value. Prefer flattening over relying on
  the TSX interpreter's limited `extends` / `super`.

## Designing a screen, an app, or reading a Figma file

`gallery/rave` is an application you can check rather than a picture of one:
routes, layouts, pages and a stylesheet with real breakpoints, written as
HTML-shaped markup. When the task is "design a dashboard / a settings page / a
screen" — or "what is in this .fig" — use it rather than hand-written HTML.

    npm run rave -- spec                       the format, once
    npm run rave -- new app.rave --start crud
    npm run rave -- check app.rave             THE LOOP: never finish on RAVE FAIL
    npm run rave -- shot app.rave --width 390  paint a route; includes MEASURE
    npm run rave -- measure app.rave --width 390   overflow, overlap, off the page
    npm run rave -- outline app.rave --width 390   the laid-out tree
    npm run rave -- serve app.rave             the editor, bound to the file
    npm run figma -- check app.fig             a .fig, read the whole way

The same behind MCP as `ranger-design` (`.mcp.json`, `.cursor/mcp.json`), and
written down for an agent in `.claude/skills/rave/SKILL.md` and
`.cursor/rules/rave.mdc`.
