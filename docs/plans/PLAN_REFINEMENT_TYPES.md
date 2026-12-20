# PLAN: Refinement types and proofs (Z3), checked before lowering

> **Status:** implemented (`-verify`, compiler/verify/FlowVerify.rgr,
> tests/verify.test.ts): spec tails, loop / `assert` / `assume`
> statements, arrays with bounds, `for` / `break` / `continue`, `forall` /
> `exists`, `@(where)`, `refine`, recursive `@(spec)` functions, and the
> `.rs` forms `#[ranger::spec]` / `ranger::invariant!` (§3). Not yet:
> `@(proof)` lemmas, integer `@params` / const generics, `[T; N]`, Verus
> emission on the Rust target, `-spec-runtime`. See §11 and §12.
>
> **Goal:** a Ranger program can state what must hold (`i < (len xs)`,
> `lo <= hi`, `result >= 0`) and the compiler proves it with an SMT solver
> (Z3) on the typed Ranger AST, **before any target is written**. One proof
> then covers every target: es6, Go, Kotlin, C++, Rust, WASM… Specs are
> erased from the output, except where a target can use them (Rust: Verus
> attributes; optional runtime checks).
>
> **Not the goal:** full dependent types (types computed by arbitrary
> programs, proofs as terms, a total sub-language with conversion checking).
> §9 says why. What this plan gives is the practical subset: types refined by
> decidable predicates over values, types indexed by integers (`N`), and
> types indexed by values (`Index(xs)`), all checked automatically.

---

## 1. Why in Ranger and not only in Rust

- Verus, Kani, Creusot and Aeneas check **the Rust source**. Ranger then
  writes Go, Kotlin, C++, es6… from its own lowering, and nothing proves
  that those programs keep the property. Checking the typed Ranger AST puts
  the proof above every writer.
- The Rust frontend already throws away `const N: usize`
  (`RustLower.genericNames` keeps only `type_param`). Keeping `N` is a
  type-system change in Ranger anyway.
- Proven facts can later remove run-time checks in the output (bounds checks
  in Rust/C++/WASM) — a speed lever on the WASM-first targets.

The light step that already exists: `#[cfg(verus_keep_ghost)]`,
`#[cfg(kani)]`, … items are dropped by `RustLower.verifierCfg`
(tests/rust-proofs.test.ts), so a `.rs` file can carry Verus specs and Kani
harnesses that the external tools check on the Rust source. This plan is the
in-compiler path that works for `.rgr` too.

## 2. Syntax in `.rgr`

Everything new is either a **tail block** (like `doc { … }`), a **name
annotation** (like `@(optional)`), or a **statement** at the start of a loop
body. All of it is erased before the writers run.

### 2.1 Contracts: the `spec { … }` tail

```ranger
fn clamp:int (v:int lo:int hi:int) {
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
  ensures (implies ((lo <= v) && (v <= hi)) (result == v))
}
```

- `requires p1 p2 …` — preconditions (a list is a conjunction).
- `ensures q1 q2 …` — postconditions; `result` is the return value,
  `(old x)` the value of a parameter or field on entry.
- `modifies this.items` — fields / array parameters the method may change
  (frame); everything else is unchanged for the caller.
- `decreases (n - i)` — termination measure for a recursive function.
- `pure` — no side effects; may be called from specs (§2.5).

It is detached the same way `FlowCollect.DetachDocBlocks` detaches
`doc { … }`; `} spec { … } doc { … }` in either order. Valid on `fn`, `sfn`,
`Constructor`, and (as `invariant`, §2.4) on `class` / `record`.

### 2.2 Refined names: `@(where …)`

```ranger
fn get:int (xs:[int] i@(where (0 <= i) (i < (array_length xs))):int) {
  return (itemAt xs i)
}

def n@(where (n > 0)):int (readCount)
```

The predicate may mention the name itself and anything in scope before it
(earlier parameters, fields, `this`). That is the "dependent" part: the type
of `i` depends on the value `xs`. Every assignment to `n` and every call
argument for `i` is a proof obligation; every read gets the fact for free.

### 2.3 Named refinement types: `refine`

```ranger
refine Nat :int where (it >= 0)
refine Index (xs:[T]) :int where (0 <= it) (it < (array_length xs))
refine NonEmpty @params(T) :[T] where ((array_length it) > 0)

fn first:T (xs:NonEmpty@(T)) {
  return (itemAt xs 0)                 ; proven in bounds
}

fn swap:void (xs:[int] a:Index(xs) b:Index(xs)) { … }
```

`it` is the refined value. A `refine` with value parameters (`Index(xs)`)
is a type indexed by a term; with `@params` it is generic as usual. To
every writer a refined type is its base type (`int`, `[T]`), so nothing in
the targets changes.

### 2.4 Loops and class invariants

```ranger
fn sumBelow:int (n:int) {
  def s:int 0
  def i:int 0
  while (i < n) {
    invariant (0 <= i) (i <= n) ((2 * s) == (i * (i - 1)))
    decreases (n - i)
    s = s + i
    i = i + 1
  }
  return s
} spec {
  requires (0 <= n) (n <= 1000000)
  ensures ((2 * result) == (n * (n - 1)))
}

class Ring {
  def items:[int]
  def head:int 0
  invariant (0 <= head) (head < (array_length items))
}
```

`invariant` / `decreases` are the first statements of a loop body.
`for xs x i { … }` gets `0 <= i < len xs` for free. A class `invariant` must
hold after the constructor and after every public method.

### 2.5 Spec and proof functions, asserts

```ranger
sfn sum@(spec):int (xs:[int] n:int) {        ; only in specs, erased
  if (n <= 0) {
    return 0
  }
  return ((sum xs (n - 1)) + (itemAt xs (n - 1)))
} spec {
  requires (n <= (array_length xs))
  decreases n
}

sfn sumAppend@(proof):void (xs:[int] n:int) { … }   ; a lemma, erased

assert (x > 0)        ; proven statically, erased
assume (x > 0)        ; trusted, erased (reported by -verify-report)
```

- `@(spec)`: total, pure, erased; may be recursive with `decreases`.
- `@(proof)`: a lemma — its `ensures` is the theorem, its body the proof
  (calls to other lemmas, `assert`s, case splits with `if`).
- `pure` functions (§2.1) are compiled normally *and* usable in specs.

### 2.6 Integer parameters: `N`

```ranger
class Matrix @params(R:int C:int) {
  def data:[double]
  invariant ((array_length data) == (R * C))

  fn at:double (r@(where (0 <= r) (r < R)):int c@(where (0 <= c) (c < C)):int) {
    return (itemAt data ((r * C) + c))
  }
}

def m (new Matrix@(3 4))
```

A typed entry in `@params` is a value parameter. Ranger already type checks
a template once per argument list (`History@(int)` → `History_int`), so
`Matrix@(3 4)` is `Matrix_3_4` to the checker and `R`, `C` are constants
there. Writers: Rust and C++ get native const generics (`Matrix<3, 4>`,
`template<int R, int C>`); the others get the monomorphised class or a
read-only field, as generic templates do today.

### 2.7 Quantifiers

```ranger
ensures (forall k (0 <= k) (k < (array_length result)) ((itemAt result k) >= 0))
exists  k … …
```

Bounded quantifiers only in the first version (range guard first), so Z3
stays decidable in practice and triggers can be generated from `itemAt`.

## 3. Syntax in `.rs` (the Rust frontend)

The same specs as `ranger::` attributes, which the prelude crate defines as
no-op attribute macros (as it does `#[ranger::target]`), so rustc builds
the file unchanged:

```rust
#[ranger::spec(requires(lo <= hi), ensures(|r| lo <= r && r <= hi))]
fn clamp(v: i64, lo: i64, hi: i64) -> i64 { … }

#[ranger::spec(requires(i < xs.len()))]
fn get(xs: &[i64], i: usize) -> i64 { xs[i] }

#[ranger::refine(it >= 0)]
type Nat = i64;

struct Matrix<const R: usize, const C: usize> { data: Vec<f64> }

while i < n {
    ranger::invariant!(i <= n && 2 * s == i * (i - 1));
    …
}
```

- rustc accepts attribute macros on items but not on parameters, so a
  refined parameter is a `requires` (or a `refine` type alias), not an
  attribute on the parameter.
- `const N: usize` is **kept** (today it is dropped) and lowered to §2.6.
- `[T; N]` lowers to `[T]` refined by `(array_length it) == N`.
- RustLower maps these to the same spec nodes as §2, so one checker.
- The Rust target can also write them as Verus `#[verus_spec]` attributes,
  so Verus re-checks Ranger's own claims on the emitted Rust (a second,
  independent checker).

## 4. What is checked without any annotation

Once `-verify` is on, these obligations are generated everywhere, with no
spec written:

| Obligation | Where |
| --- | --- |
| index in bounds | `itemAt`, `set_at`, `xs[i]`, `charAt`, `substring` |
| no division by zero | `idiv`, `%`, `/` on `int` |
| `int` stays portable | every `+ - *` on `int`: result within ±(2^53−1) |
| optional present | `unwrap`, except where flow narrowing already proves it |
| refinements | every assignment to and argument for a refined name/type |
| callee `requires` | every call to a function with a `spec` |

**Portable int.** SPEC_SEMANTICS §2.3 leaves overflow undefined; `int` is a
64-bit value on most targets but a double on es6. Proving that every `int`
stays within ±(2^53−1) makes the proof hold on **all** targets. A
`-verify-int=i64` mode proves the weaker 64-bit bound for programs that do
not target es6. Unannotated code that cannot be proven gets a warning, not
an error, until the module opts in with `@(verified)` (§7).

## 5. Checker architecture

```
parse → FlowCollect (detach spec tails) → type check (RangerFlowParser)
      → VERIFY: VC generation → SMT-LIB → Z3 → errors / proof cache
      → StaticAnalysis → writers (specs erased)
```

- **Placement.** After type checking (types and narrowing are known), before
  `StaticAnalysis` and lowering. Works on the typed CodeNode tree, so `.rgr`
  and lowered `.rs` share it.
- **VC generation.** Weakest preconditions over Ranger's structured
  statements: `def`, `=`, `if`, `while` (invariant), `for` (range facts),
  `return`, `switch`/`match` (shape cases give disjunctions), calls
  (modular: callee's `requires` checked, `ensures` assumed). One SMT query
  per obligation, with a per-function context.
- **Encoding.** `int` → `Int` + range side conditions; `boolean` → `Bool`;
  `[T]` → `(Seq T)` (length and index native); `[K:V]` → `(Array K (Option V))`;
  `string` → `String` (length, `str.at`); objects → uninterpreted sorts with
  field functions + heap version per `modifies`; `@(spec)` functions → `define-fun-rec`;
  `double` → uninterpreted at first (only `==`, ordering), real arithmetic later.
- **Solver.** Z3 as a separate process (`z3 -in -smt2`), SMT-LIB2 text, a
  time limit per query. No FFI, so the compiler stays one program on Node,
  Go and C++ self-host builds; z3's own WASM build for the playground.
- **Cache.** Key = hash of the SMT text; a hit skips Z3 (Dafny/Verus do the
  same). Unchanged functions cost nothing on the next build.
- **Errors.** A failed obligation reports its source position, the
  predicate, and Z3's model as values: `i = 5, len xs = 5`.
- **Builtins.** Lang.rgr operators get contracts in a separate
  `lib/spec/stdops.spec.rgr` (`push` → `len + 1`, `itemAt` → `requires`,
  `strlen ≥ 0`, …). Natives without one are trusted with a report line.

## 6. What the writers do with specs

- Default: erased. The emitted program is byte-identical to today's.
- `-spec-runtime`: every `requires` / `ensures` / `assert` / refinement
  that is *not* proven becomes a run-time check on every target
  (`if (!p) throw`). "Proven or checked", never silently assumed.
- Rust: optionally write Verus `#[verus_spec(...)]` (§3).
- Later: a proven-in-bounds `itemAt` may be written unchecked
  (`get_unchecked`, plain `[]` in C++, no bounds test in WASM).

## 7. Adoption: per module, gradual

- `-verify` runs the checker; without it nothing changes.
- `@(verified)` on a class / module: implicit obligations (§4) there are
  errors; elsewhere warnings.
- `@(trusted)` on a function: its spec is assumed, body not checked.
- `-verify-report`: proven / failed / trusted / assumed counts per module.

## 8. Stages and effort (one person)

| Stage | Content | Effort |
| --- | --- | --- |
| R0 | Parse & erase: `spec {}` tail, `@(where)`, `invariant`/`decreases`/`assert`/`assume` statements, `refine`; every target output unchanged (test: all targets) | 1 week |
| R1 | SMT backend: SMT-LIB writer, Z3 runner, cache, error + model reporting | 1 week |
| R2 | VC gen for `int`/`boolean`: straight line, `if`, `return`, calls via contracts, `idiv` ≠ 0, portable int | 2 weeks |
| R3 | Loops (`invariant`, `decreases`, `for` facts), arrays as `Seq` (`itemAt`, `set_at`, `push`, `array_length`), bounds obligations | 2–3 weeks |
| R4 | Refinements: `@(where)`, `refine` (incl. value-indexed `Index(xs)`), subtyping at assignment/call | 2 weeks |
| R5 | Integer params `@params(N:int)`; `.rs` `const N`, `[T; N]`; Rust/C++ native const generics | 2–3 weeks |
| R6 | `@(spec)` / `@(proof)` functions, recursion with `decreases`, bounded quantifiers, class invariants, `modifies` | 3–4 weeks |
| R7 | `.rs` `ranger::spec` attributes → same nodes; Verus emission on the Rust target; `-spec-runtime` | 1–2 weeks |

R0–R3 (~6–7 weeks) already proves bounds and arithmetic safety for plain
loops over arrays. All of it: ~3–4 months.

## 9. Why not full dependent types

- It needs a total sub-language, definitional equality, an elaborator and
  proof terms (Lean/Agda/Coq territory: years, not months).
- Every Ranger target would erase it anyway: none of Go, Kotlin, Dart, C#,
  Python, es6 can express a type computed from a value.
- Refinement types + SMT cover what the code here needs (bounds, ranges,
  lengths, sizes, simple functional correctness) with automatic proofs.
- If a property needs interactive proof, export that function to Lean
  (Aeneas/hax on the Rust output, or a Ranger → Lean writer from the same
  pure subset as `@(spec)`) — a later option, not part of this plan.

## 10. Open questions

1. `result` vs a name in `ensures` (`ensures r (r >= 0)`)? Proposed: `result`.
2. `@(where …)` on the name vs on the type (`i:int@(where …)`)? Proposed: on
   the name, like `@(optional)`, because the predicate names the variable.
3. Portable int default ±(2^53−1) vs i64: proposed portable, since es6 is a
   main target.
4. Floats: keep uninterpreted until a real use case (EVG layout math) needs
   real arithmetic or IEEE (`FP` theory is slow).

## 11. What the first slice does (2026-12-19)

`node dist/rgrc.js -verify -l=<any> file.rgr` proves every function that has
a `spec { … }` tail; without `-verify` the specs are only taken off, so the
output of every target is the same as for the program without them.

- **Where.** `FlowCollect.CollectMethods` → `VerifySpecs`, right after the
  `doc` tails come off and before shapes, trees, templates and type
  checking. The checker reads declared types (`int`, `boolean`) from the
  tree, so it does not need the type checker yet; anything of another type
  is a value it knows nothing about (sound: never assumed to be anything).
- **Spec language.** `requires`, `ensures` (with `result`, `(old x)`),
  `decreases` on the function is parsed but not checked yet; in the body
  `invariant`, `decreases`, `assert`, `assume`. Expressions: int and
  boolean literals and locals, `+ - *`, `idiv`, comparisons, `&& || !`,
  `(? c a b)`, `(implies p q)` (`==>` does not tokenize as one operator),
  calls to other functions with a spec.
- **Checks.** Callee `requires` at each call (its `ensures` assumed after),
  `ensures` at each `return`, invariants on entry and after one turn
  (assigned locals havocked at the loop head), `decreases` >= 0 and going
  down, `assert`, `idiv` by non-zero, and every `+ - *` within
  ±(2^53 − 1). `for`, `break`, `continue` and `switch` in a spec'd function
  were refused in this first slice (§12 adds `for`, `break`, `continue`).
- **Encoding.** Forward symbolic execution: one fresh constant per
  assignment, path condition per branch, `ite` merge after `if`. Facts
  start fresh for every function, so an unsatisfiable callee contract
  cannot make another function's proof vacuous.
- **Z3.** One `z3 -T:30 file.smt2` run, one `push`/`check-sat`/`pop` per
  obligation; for each `sat` a second run with `get-value` gives the
  parameter values of the counterexample. `z3` on PATH or `RANGER_Z3`.
- **Errors**, e.g.
  `-verify: sumTo: postcondition of sumTo at the return on line 63 may not
  hold: (result == (idiv (n * (n + 1)) 2))  (counterexample: n = 2)`.

## 12. Second slice (2026-12-19, same PR)

- **Arrays** of `int` / `boolean` are Z3 sequences: `array_length`,
  `itemAt` (obliged in bounds), `[]` literals, `push`, `set_at` / `set`
  (an `extract` splice: z3 4.16 has no `seq.update`), `removeLast`
  (obliged non-empty), `remove_index`, `clear`. An array given to a
  function without a spec is havocked; a callee that mutates a parameter
  hands back a fresh array. `a = b` of two array locals is refused
  (aliasing is not modelled).
- **`for xs x i`.** The invariant holds with `i` = elements done; inside the
  body `0 <= i < len` and `x == (itemAt xs i)`. `continue` ends the turn
  (the invariant is checked there too); every `break` state is merged with
  the normal exit.
- **Quantifiers** `(forall k guard… body)` / `(exists k guard… body)`,
  bounded by their guards.
- **`@(where p…)`** on a parameter or local and **`refine Name (params)
  :base where p…`** (`it` is the value): checked at every assignment and at
  every call for parameters, assumed on entry and after a loop havoc.
  Without `-verify` a refined type is its base type on every target.
- **`@(spec)` functions** (`sfn sumTo@(spec):int (n:int) { … } spec {
  decreases n }`): pure `int` / `boolean` / array valued, written as
  `define-funs-rec`; a recursive call is obliged to lower `decreases`, and a
  recursive spec function without `decreases` is an error.
- **Z3** runs with `-t:10000` per query; an `unknown` is retried without the
  facts that mention a spec function.
- **`.rs`.** `#[ranger::spec(requires(a, b), ensures(|r| p),
  decreases(n))]` becomes the spec tail, `ranger::invariant!`,
  `decreases!`, `spec_assert!`, `spec_assume!` the loop statements
  (RustLower). The prelude crate defines them as no-op macros, so rustc
  builds the same file (tests/fixtures/verify/spec.rs).
- **Tests:** arrays.rgr (47 obligations, runs the same on es6 / Go / Python
  / Rust), arrays-refuted.rgr (6 refusals: index out of bounds, broken
  refinement, refinement at a call, `removeLast` on empty, wrong `forall`
  invariant, non-decreasing spec recursion), spec.rs (27 obligations) and a
  broken `ranger::invariant!`.


## 13. `-verify-all` (2026-12-20)

Every function of the compiled file or crate is checked without specs; what
cannot be proved is a warning (spec'd functions still fail the build).
Implicit checks: bounds, division by zero, products within ±(2^53 − 1)
(`-verify-overflow` adds `+` / `-`), sizes ≥ 0, `removeLast` on non-empty.
Rust unsigned parameters are assumed in range (RustLower writes `assume` in
verify mode only). `-verify-only=a,b` narrows by `Class.name`. Per-query Z3
limit 3 s. Rust `/` and `%` (`rs_div` / `rs_rem`) are modelled. Error
snippets now slice the source by bytes (CodeNode.getSource). User guide:
[../VERIFY.md](../VERIFY.md).
