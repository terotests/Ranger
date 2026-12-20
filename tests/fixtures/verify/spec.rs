// The -verify specs written in Rust (docs/plans/PLAN_REFINEMENT_TYPES.md §3):
// `#[ranger::spec(...)]` on a fn and `ranger::invariant!` / `decreases!` in a
// loop. The prelude crate's macros leave the code as it is for rustc; Ranger
// reads them as the `spec { … }` tail and the loop statements.
use ranger::prelude::*;

#[ranger::spec(requires(lo <= hi), ensures(|r| lo <= r && r <= hi))]
fn clamp(v: i64, lo: i64, hi: i64) -> i64 {
    if v < lo {
        return lo;
    }
    if v > hi {
        return hi;
    }
    v
}

#[ranger::spec(requires(0 <= n, n <= 1000), ensures(|r| 2 * r == n * (n + 1)))]
fn sum_to(n: i64) -> i64 {
    let mut s: i64 = 0;
    let mut i: i64 = 0;
    while i < n {
        ranger::invariant!(0 <= i, i <= n, 2 * s == i * (i + 1));
        ranger::decreases!(n - i);
        i = i + 1;
        s = s + i;
    }
    s
}

#[ranger::spec(requires(xs.len() > 0), ensures(|r| r >= xs[0]))]
fn max_of(xs: &Vec<i64>) -> i64 {
    let mut best = xs[0];
    let mut i: usize = 1;
    while i < xs.len() {
        ranger::invariant!(1 <= i, i <= xs.len(), best >= xs[0]);
        ranger::decreases!(xs.len() - i);
        if xs[i] > best {
            best = xs[i];
        }
        i += 1;
    }
    best
}

fn main() {
    let xs = vec![3, 9, 4];
    println!("{} {} {}", clamp(12, 0, 10), sum_to(9), max_of(&xs));
}
