---
title: Check without an output file
description: How the flags -check and -incremental find the errors of a program quickly, without the generation of an output file.
---

The flag `-check` parses the program, checks the types and runs the analyses
of the selected target language. Then the compiler stops. It does not generate
code and it does not write an output file.

```sh
rgrc app.rgr -check
rgrc app.rgr -l=rust -check
```

The exit status is 0 when the program has no errors, and 1 when it has errors.
The errors are the same errors that a full compilation gives for the same
target language, because the compiler does the same steps up to the writers.

Use `-check` while you edit a program. It is faster than a full compilation:
the source file `compiler/Compiler.rgr` checks in 5.8 seconds, and the full
es6 compilation takes 7.2 seconds.

## Check only the changes

The flag `-incremental` adds a cache to `-check`. The compiler writes the cache
to the output directory as `.<name>.check`. The flag `-d` sets the directory and
the flag `-o` sets the name.

```sh
rgrc app.rgr -check -incremental -d=build -o=app.js
```

For each source file, the cache keeps:

- a hash of the text of the file
- a hash of the declarations of the file: the text without the function bodies
- the result of the last check of the file

On the next check, the compiler does not walk the function bodies of a source
file that did not change and had no errors. The compiler still parses all
source files and checks all declarations.

The compiler walks all function bodies when one of these items changed:

- the declarations of a source file, for example the type of a parameter
- the list of source files
- the flags, the target language or the compiler
- a source file that declares a generic class

The compiler always walks the bodies of the generic classes. For C++, Rust,
Swift and Go, the compiler always walks all bodies, because the analyses of
these target languages read all functions.

The compiler writes a line that tells the result:

```text
incremental: the bodies of 132 unchanged files were not walked, 1 were
Check passed (es6 analyses, no output written)
```

When the compiler walks all bodies, the line gives the reason:

```text
incremental: every body walked (declarations changed in src/Shapes.rgr)
```

The compiler writes the cache only when the check has no errors. After an
edit of one function body in `compiler/Compiler.rgr`, the check takes 2.0
seconds, and 5.8 seconds without the cache.
