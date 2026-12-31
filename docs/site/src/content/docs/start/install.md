---
title: Install the compiler
description: How to install the Ranger compiler from npm and how to read its command line options.
---

## Requirements

The compiler is a JavaScript program. Node.js 18 or a later version runs it.

## Installation

Install the compiler from npm:

```sh
npm install -g ranger-compiler
```

The command `rgrc` is then available.

The compiler uses the MIT license. See [Licenses](/Ranger/docs/start/licenses/).

## Command line

The compiler reads one source file and writes one output file:

```sh
rgrc program.rgr -l=go -d=./bin -o=program.go
```

| Option | Function |
| --- | --- |
| `-l=<target>` | The target language. One of `es6`, `go`, `scala`, `java7`, `swift3`, `swift6`, `kotlin`, `dart`, `cpp`, `php`, `csharp`, `python`, `rust`. |
| `-d=<directory>` | The output directory. The default is `bin/`. |
| `-o=<file>` | The output file. The default is the name of the source file with the extension of the target (`hello.rgr` gives `hello.go`). |
| `-typescript` | Write JavaScript with TypeScript annotations. |
| `-nodemodule` | Export the classes as CommonJS modules. |
| `-esm` | Export the classes as ES6 modules. |
| `-sourcemap` | Write a source map with the JavaScript or the TypeScript output. |
| `-strict` | Do not read an optional value automatically outside of a `try` block. |
| `-check` | Parse, type check and run the selected target's analyses, then stop: no code is generated and no file is written. The exit status is 1 when there are errors. |
| `-incremental` | With `-check`: keep a cache in the output directory (`.<name>.check`) and leave out the function bodies of files that did not change and had no errors, as long as no file's declarations changed. A changed declaration, file list, flag or target walks everything. C++, Rust, Swift and Go always walk everything. |
| `-strict-ownership` | Print the inferred ownership of each function parameter and the per-class sharing verdict. See [Ownership and lifetime](/Ranger/docs/language/ownership/). |
| `-rust-value-classes` | Rust only: emit every class as a plain value `struct`. By default a class the compiler proves shared becomes `Rc<RefCell<T>>` so that objects share on Rust the way they do on every other target; this flag restores the old all-value model. See [Memory management](/Ranger/docs/targets/memory/). |
| `-operatordoc=<file>` | Write the operator table into a Markdown file. |
| `-classdoc=<file>` | Write the class documentation into a Markdown file. |
| `-apidoc=<dir>` | Write the API artifacts (`api.json`, `api.md`) built from the `doc { … }` blocks into that subdirectory. |
| `-apiformat=<list>` | Which API artifacts to write: `json`, `markdown`, `report`. Default `json,markdown`. |
| `-apipackage` | Also write the packaging the target ecosystem expects: `package.json` for npm, `.csproj` and `docfx.json` for NuGet, `build.gradle.kts` for Gradle and Dokka, `Package.swift` and a `.docc` catalog for SwiftPM, `pyproject.toml` and `__all__` for pip, `pubspec.yaml` and a generated `export … show` library for pub. |
| `-csnamespace=<name>` | The C# namespace for the generated types. |
| `-ktpackage=<name>` | The Kotlin package for the generated types. |
| `-apistrict` | An undocumented public declaration or parameter is an error, not a warning. |
| `-keep-examples` | Emit the functions named by an `example` doc entry. They are type checked either way; by default they are left out of the output. |

To see the complete list, run `rgrc` with no arguments.

## Compile without an installation

The playground compiles Ranger in the browser. It needs no installation. Open
[the playground](/Ranger/playground/) and write the program in the editor.
