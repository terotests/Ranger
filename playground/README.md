# Ranger Playground

In-browser Ranger compiler, published at [https://terotests.github.io/Ranger/playground/](https://terotests.github.io/Ranger/playground/). The site root is the language's front page, built from [`landing/`](../landing/README.md).

Targets: **JavaScript** (optional TypeScript annotations), **Python**, **Go**, **Rust**,
**C++**, **C#**, **Java**, **Kotlin**, **Swift 6**, **Dart**, **PHP** and **Scala** — every
writer the `VirtualCompiler` bundle carries except LLVM (no lowering for shapes) and
Swift 3 (superseded by the Swift 6 writer). Same pipeline as `rgrc`, with examples from
`tests/fixtures/`.

The examples cover hello/infix/optionals, the `shape` / `case` / `group` closed variant
families, and the `@process` runtime. A target that genuinely cannot build an example is
disabled in the picker with the reason on hover, rather than dropping compiler errors in
the output pane. The `@process` examples run on JavaScript, TypeScript, Kotlin and Swift
only: the other writers have no process runtime yet.

The **Rust:** examples are strict Rust modules (`.rs`, see
[`docs/plans/PLAN_RUST_SYNTAX.md`](../docs/plans/PLAN_RUST_SYNTAX.md)): valid Rust that the
same compiler lowers to Ranger and writes for the other targets. They are the fixtures
`tests/fixtures/rust_strict/ex_*.rs`, whose output on JavaScript, Python, Go, C++, Java,
Kotlin, C#, Dart and PHP is checked against the rustc build by
`tests/rust-strict.test.ts`. The Rust target shows the module as written. Swift and Scala
are disabled for these examples: the Rust-syntax runtime (`lib/rust/RsPrelude.rgr`) has no
Swift templates, and no Scala templates for its buffer operations, yet.

The picker state is in the URL: `?example=shape-value&lang=rust`.

## Local development

From the repository root:

```bash
npm run compile
cd playground
npm install
npm run dev
```

Open [http://localhost:5173/Ranger/](http://localhost:5173/Ranger/) (Vite `base` matches GitHub Pages).

## Build

```bash
npm run build
```

Outputs static files to `playground/dist/`. The build:

1. Compiles `compiler/VirtualCompiler.rgr` to `public/ranger-compiler.js` (browser bundle; do not use `-client`)
2. Writes `public/compileEnv.json` (Lang + stdlib in memory)
3. Copies test fixtures into `public/examples/`

## GitHub Pages

`.github/workflows/deploy-pages.yml` builds the playground (plus `/games/` and
`/docs/`) and publishes the combined artifact.

In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

If Source is left on **Deploy from a branch**, GitHub's legacy Jekyll builder
(`pages-build-deployment`) also runs against `master` and fails on Astro
front matter under `docs/site/`. That job is not this workflow; flip Source to
**GitHub Actions** so only `deploy-pages.yml` publishes.
