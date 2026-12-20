# Checking code with Z3: `-verify` and `-verify-all`

Ranger can prove, before it writes any target, that code cannot index out of
bounds, divide by zero, overflow the exact `int` range, allocate a negative
size, or break a contract you wrote. One proof covers every target, because
the check runs on Ranger's own tree. The technique is SMT-based deductive
verification: symbolic execution turns each risky operation into a formula,
and Z3 proves it or gives a counterexample (as Dafny, SPARK and Frama-C do).

You need `z3` on `PATH` (or `RANGER_Z3=/path/to/z3`), for example
`pip install z3-solver` or your package manager's `z3`.

## Two modes

| Flag | What is checked | A failure is |
|---|---|---|
| `-verify` | functions with a spec (`} spec { … }` or `#[ranger::spec]`) | an error, the build fails |
| `-verify-all` | every function of the file or crate you compile, with or without a spec | a warning; functions with a spec still fail the build |

```bash
# your contracts, as a gate
rgrc -l=es6 app.rgr -verify

# bug hunting in code nobody annotated
rgrc -l=es6 src/main.rs -verify-all
rgrc -l=es6 src/main.rs -verify-all -verify-only=pdf_filters,decode_png
```

`-verify-only=a,b` keeps the functions whose `Class.name` contains one of the
words (case and `_` ignored; a Rust module `pdf_filters` is the class
`PdfFilters`). Imported libraries are never checked by `-verify-all`.

`-verify-files=a,b` checks the functions of every file whose path contains
one of the parts, instead of only the entry file. The compiler checks itself
this way: `rgrc -es6 compiler/Compiler.rgr -verify-all -verify-files=/FlowVerify.rgr`.

## What `-verify-all` checks without any spec

- every `itemAt`, `buffer_get`, `set_at`, `buffer_set` index is in bounds
  (`xs[i]`, `v[i] = x` in Rust)
- `idiv` / Rust `/` and `%` of ints: the divisor is not zero
- `*` stays within ±(2^53 − 1), where `int` is exact on every target
  (JavaScript included); add `-verify-overflow` to check `+` and `-` too
- `vec![0; n]`, `buffer_alloc n`: `n >= 0`
- `removeLast` on a non-empty array
- loops: simple invariants (`i >= 0`, `i <= len(xs)`, a value only growing or
  only shrinking) are found automatically (Houdini), so plain index loops
  need nothing written
- Rust: an unsigned parameter (`usize`, `u8` … `u64`) is known to be `>= 0`
  (and `<= 255` for `u8`, …)

The output lists each warning with its line, then a summary:

```
warning: src/main.rs:11317: -verify: predict: buffer size >= 0 may not hold: (RsBytes.filled(0 row))
-verify-all: 10 functions (10 without a spec), 116 checks, 96 proved, 20 warnings in 4 functions
```

### Reading the warnings

A warning means "Z3 could not show this is safe for every input this function
might get". Three kinds:

1. **A real bug**: the counterexample is an input that can actually arrive
   (a value read from a file, a parameter from a public API). Fix the code.
2. **A missing assumption**: the callers never pass that input (for example
   `emit(code)` is only called with a valid table code). Write it down as a
   `requires` and the warning moves to the callers, who must prove it.
3. **`(z3: unknown)`**: Z3 gave up within its time limit (3 s per check in
   this mode). Long functions with many array updates do this; split them or
   add an `invariant`.

The code is not changed by any of this: the output is the same with or without
the flags.

## Writing specs

In `.rgr`:

```ranger
sfn clamp:int (v:int lo:int hi:int) {
  …
} spec {
  requires (lo <= hi)
  ensures (lo <= result) (result <= hi)
}

while (i < n) {
  invariant (0 <= i) (i <= n) (s == (Arr.sumTo(i)))
  decreases (n - i)
  …
}

refine Index (xs:[int]) :int where (0 <= it) (it < (array_length xs))
sfn get:int (xs:[int] i:Index@(xs)) { return (itemAt xs i) }
```

Also: `assert p`, `assume p`, `(implies p q)`, `(old x)`, bounded
`(forall k (0 <= k) (k < n) body)` / `exists`, `@(where p)` on a parameter or
local, and pure recursive `@(spec)` functions usable in specs
(`sfn sumTo@(spec):int (n:int) { … } spec { decreases n }`).

In `.rs` (the prelude crate defines these as no-op macros, so rustc builds the
same file):

```rust
#[ranger::spec(requires(lo <= hi), ensures(|r| lo <= r && r <= hi))]
fn clamp(v: i64, lo: i64, hi: i64) -> i64 { … }

while i < n {
    ranger::invariant!(0 <= i, i <= n);
    ranger::decreases!(n - i);
    …
}
```

`ranger::spec_assert!(p)` and `ranger::spec_assume!(p)` are the statement
forms.

## Limits

- Modelled: `int`, `boolean`, arrays of them and `buffer` / `Vec<u8>`.
  Strings, maps, objects and doubles are values the checker knows nothing
  about (never assumed to be anything, so it stays sound). A function using
  something it cannot model (`switch`, an array alias) is listed as "partly
  checked".
- A call to a function without a spec tells the checker nothing about the
  result, except a parameterless function whose body is one constant
  `return` (`fn base() -> i64 { 1 << 26 }`), which is folded to its value.
- Speed: Z3's sequence theory is slow on long functions full of array
  updates; RangerPDF's 10 filter functions take about 4 minutes.

Design and history: [plans/PLAN_REFINEMENT_TYPES.md](plans/PLAN_REFINEMENT_TYPES.md).
Tests: `tests/verify.test.ts`, fixtures in `tests/fixtures/verify/`.
