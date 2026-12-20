---
title: Check the code with Z3
description: How the flags -verify and -verify-all prove that a function has no index, division or range error, and how to write a contract.
---

The compiler can prove some properties of a program before it writes the
output file. It uses the solver Z3. One proof applies to all target languages,
because the check reads the Ranger tree and not the output.

The check finds these errors:

- an index that is not in the bounds of an array or a buffer
- an integer division or remainder with a divisor of zero
- a multiplication result outside of the range ±(2^53 − 1)
- a negative size for a new array or buffer
- `removeLast` on an empty array
- a contract (`requires`, `ensures`, `invariant`) that is not true

The name of the method is SMT-based deductive verification. The compiler
executes each function symbolically. Each operation that can fail becomes a
formula. Z3 proves the formula or gives a counterexample.

## Requirements

The program `z3` must be on the `PATH`. Set the variable `RANGER_Z3` to use a
different file. The command `pip install z3-solver` installs Z3.

## The flags

| Flag | Functions that the compiler checks | Result of a failure |
| --- | --- | --- |
| `-verify` | The functions that have a contract. | An error. The compilation stops. |
| `-verify-all` | All functions of the source file. A contract is not necessary. | A warning. A function with a contract still gives an error. |
| `-verify-only=a,b` | With `-verify-all`: only the functions with `a` or `b` in the name `Class.function`. The compiler ignores the case and the character `_`. | |
| `-verify-files=a,b` | With `-verify-all`: the functions of each source file that has `a` or `b` in its path. Without this flag, only the functions of the main source file. | |
| `-verify-overflow` | With `-verify-all`: also the range of each `+` and `-`. | A warning. |

The check does not change the output file. The output is the same with the
flags and without the flags.

```sh
rgrc app.rgr -l=es6 -verify
rgrc src/main.rs -l=es6 -verify-all
rgrc src/main.rs -l=es6 -verify-all -verify-only=decode_png
rgrc compiler/Compiler.rgr -l=es6 -verify-all -verify-files=/FlowVerify.rgr
```

The flag `-verify-all` does not check the libraries that the program imports.

## The output

The compiler writes one line for each warning, and a summary at the end:

```text
warning: src/main.rs:11317: -verify: predict: buffer size >= 0 may not hold: (RsBytes.filled(0 row))
-verify-all: 10 functions (10 without a spec), 116 checks, 96 proved, 20 warnings in 4 functions
```

A warning tells that Z3 cannot prove the operation for all inputs. There are
three possible causes:

1. The code has an error. The counterexample is an input that the program can
   get, for example a value from a file. Correct the code.
2. The callers never give that input. Write the condition as `requires`. The
   check then moves to the callers.
3. The text `(z3: unknown)` shows that Z3 stopped at its time limit. The limit
   is 3 seconds for each check. Divide the function, or write an `invariant`.

## What the check knows without a contract

- The compiler finds simple loop invariants automatically: `i >= 0`,
  `i <= (array_length xs)`, and a value that only increases or only decreases.
  A usual index loop does not need an `invariant`.
- A Rust parameter of an unsigned type (`usize`, `u8` to `u64`) is 0 or more.
  A `u8` is 255 or less.
- A function without parameters that only returns a constant expression gives
  that value. An example is `fn base() -> i64 { 1 << 26 }`.

## Write a contract

A contract is after the body of the function, in a `spec` block:

```lisp
sfn clamp:int (v:int lo:int hi:int) {
  if (v < lo) {
    return lo
  }
  if (v > hi) {
    return hi
  }
  return v
} spec {
  requires (lo <= hi)
  ensures (lo <= result) (result <= hi)
}
```

A loop can have an `invariant` and a `decreases` statement:

```lisp
while (i < n) {
  invariant (0 <= i) (i <= n)
  decreases (n - i)
  i = (i + 1)
}
```

These operators are also available: `assert p`, `assume p`,
`(implies p q)`, `(old x)`, `(forall k (0 <= k) (k < n) body)` and `exists`.
The annotation `@(where p)` puts a condition on a parameter or a variable. The
annotation `@(spec)` marks a function that a contract can call.

## Contracts in Rust source files

The Rust frontend reads the same contracts from attributes and macros. The
prelude crate defines them as empty macros, so `cargo` compiles the same file.

```rust
#[ranger::spec(requires(lo <= hi), ensures(|r| lo <= r && r <= hi))]
fn clamp(v: i64, lo: i64, hi: i64) -> i64 {
    if v < lo { lo } else if v > hi { hi } else { v }
}

while i < n {
    ranger::invariant!(0 <= i, i <= n);
    ranger::decreases!(n - i);
    i += 1;
}
```

The statement forms are `ranger::spec_assert!(p)` and
`ranger::spec_assume!(p)`.

## Limits

- The check knows the types `int` and `boolean`, arrays of them, and
  `buffer` (`Vec<u8>` in Rust). It does not know strings, hashes, objects or
  `double` values. It does not make an assumption about them.
- The check knows nothing about the result of a call to a function without a
  contract, except a constant function.
- A function that uses an operation that the check cannot read, for example
  `switch`, is in the list "partly checked".
- Z3 is slow on long functions with many array changes.

## Results on real programs

| Program | Functions | Errors that the check found |
| --- | --- | --- |
| RangerPDF filters | 116 checks | A negative `/Columns` value, a PNG header shorter than 13 bytes, an image size multiplication out of range. |
| ComponentEngine (CEr) | 516 | Three crashes when the engine reads a damaged snapshot text. |
| The Ranger compiler | 2989 | No error in the compiler. Two errors in the check itself: a path condition that doubled after each `if`, and a crash on a `static` word in data. |

The file `docs/VERIFY.md` in the repository has more detail. The tests are in
`tests/verify.test.ts`.
