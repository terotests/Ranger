// Proof annotations in Ranger's Rust subset.
//
// Verus (https://github.com/verus-lang/verus) proves the specs below with
// `verus main.rs`; Kani checks the harnesses with `cargo kani`. rustc and
// Ranger read the same file: under rustc `verus_keep_ghost` and `kani` are
// not set, so `cfg_attr` drops the specs and `cfg` the proof-only items, and
// Ranger leaves them out the same way on every target.

#![cfg_attr(verus_keep_ghost, feature(proc_macro_hygiene))]

#[cfg(verus_keep_ghost)]
use vstd::prelude::*;

// The larger of two numbers.
#[cfg_attr(verus_keep_ghost, verus_spec(r =>
    ensures
        r >= a,
        r >= b,
        r == a || r == b,
))]
fn max_i64(a: i64, b: i64) -> i64 {
    if a >= b {
        a
    } else {
        b
    }
}

// `v` clamped into `[lo, hi]`.
#[cfg_attr(verus_keep_ghost, verus_spec(r =>
    requires
        lo <= hi,
    ensures
        lo <= r && r <= hi,
        lo <= v && v <= hi ==> r == v,
))]
fn clamp(v: i64, lo: i64, hi: i64) -> i64 {
    if v < lo {
        lo
    } else if v > hi {
        hi
    } else {
        v
    }
}

// 0 + 1 + ... + (n - 1), with a loop invariant Verus checks.
#[cfg_attr(verus_keep_ghost, verus_spec(r =>
    requires
        n <= 1000,
    ensures
        2 * r + n == n * n,
))]
fn sum_below(n: u64) -> u64 {
    let mut s: u64 = 0;
    let mut i: u64 = 0;
    #[cfg_attr(verus_keep_ghost, verus_spec(
        invariant
            i <= n,
            n <= 1000,
            s <= 1000 * i,
            2 * s + i == i * i,
        decreases
            n - i,
    ))]
    while i < n {
        #[cfg(verus_keep_ghost)]
        proof! { lemma_sum_step(s as int, i as int); }
        s = s + i;
        i = i + 1;
    }
    s
}

// A spec-only helper: only Verus sees it.
#[cfg(verus_keep_ghost)]
verus! {
    proof fn max_is_symmetric(a: i64, b: i64)
        ensures max_spec(a, b) == max_spec(b, a),
    {
    }

    // One loop step keeps `2 s + i == i * i`; nonlinear, so its own lemma.
    proof fn lemma_sum_step(s: int, i: int)
        by (nonlinear_arith)
        requires 2 * s + i == i * i,
        ensures 2 * (s + i) + (i + 1) == (i + 1) * (i + 1),
    {
    }

    spec fn max_spec(a: i64, b: i64) -> i64 {
        if a >= b { a } else { b }
    }
}

// Kani harnesses: only `cargo kani` builds them.
#[cfg(kani)]
mod proofs {
    use super::*;

    #[kani::proof]
    fn clamp_in_range() {
        let v: i64 = kani::any();
        let lo: i64 = kani::any();
        let hi: i64 = kani::any();
        kani::assume(lo <= hi);
        let r = clamp(v, lo, hi);
        assert!(lo <= r && r <= hi);
    }
}

fn main() {
    let m = max_i64(3, 9);
    let c = clamp(42, 0, 10);
    let s = sum_below(10);
    println!("{} {} {}", m, c, s);
}
