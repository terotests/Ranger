// C# speed forms of the Rust lowering (tests/rust-csharp-speed.test.ts).
use ranger::prelude::*;

/// Nothing writes into a field of V: on C# its rs_clone is the same object.
#[derive(Clone, Copy)]
pub enum K {
    Nil,
    Num(double),
    Ref(int),
}

#[derive(Clone, Copy)]
pub struct V {
    pub k: K,
}

/// P has a field that is assigned: its rs_clone stays a copy.
#[derive(Clone, Copy)]
pub struct P {
    pub x: int,
    pub y: int,
}

fn push_digit(s: &mut String, d: int) {
    s.push_str(&d.to_string());
}

/// `let mut s` handed on as `&mut s`: kept in its box on C#.
fn digits(n: int) -> String {
    let mut s = String::new();
    let mut i = 0;
    while i < n {
        push_digit(&mut s, i % 10);
        i += 1;
    }
    s
}

fn op_name(code: int) -> String {
    let r = match code {
        1 => "one",
        2 => "two",
        3 | 4 => "three-four",
        5 => "five",
        6 => "six",
        7 => "seven",
        x if x > 100 => "big",
        8 => "eight",
        _ => "other",
    };
    String::from(r)
}

/// A switch inside a loop: `break` and labelled `continue` leave the loop.
fn run_ops(ops: &Vec<int>) -> int {
    let mut acc = 0;
    let mut rounds = 0;
    'outer: loop {
        rounds += 1;
        if rounds > 3 {
            break;
        }
        let mut pc = 0;
        loop {
            let op = ops[pc as usize];
            pc += 1;
            match op {
                0 => acc += 1,
                1 => acc += 10,
                2 => {
                    acc += 100;
                    continue;
                }
                3 => continue 'outer,
                4 => break,
                5 => {
                    acc += 1000;
                    break 'outer;
                }
                _ => acc -= 1,
            }
        }
        acc += 7;
    }
    acc
}

/// `&s[a..b]` at byte positions: RgU8.Slice on C#.
fn first_word(s: &str) -> String {
    let b = s.as_bytes();
    let mut i: usize = 0;
    while i < b.len() && b[i] != b' ' {
        i += 1;
    }
    String::from(&s[0..i])
}

pub struct Speed {}

impl Speed {
    pub fn run() -> String {
        let a = V { k: K::Num(1.5) };
        let b = a;
        let n = match b.k {
            K::Num(x) => x,
            K::Ref(r) => r as double,
            K::Nil => 0.0,
        };
        let mut p = P { x: 1, y: 2 };
        let q = p;
        p.x = 5;
        let mut out = String::new();
        out.push_str(&format!("{} {} {} ", n, q.x, p.x + p.y));
        out.push_str(&digits(12));
        out.push_str(" ");
        let codes = vec![1, 3, 4, 8, 200, 9, 7];
        for c in codes.iter() {
            out.push_str(&op_name(*c));
            out.push_str(",");
        }
        let ops1 = vec![0, 1, 2, 4];
        let ops2 = vec![0, 3];
        let ops3 = vec![1, 5];
        out.push_str(&format!(" {} {} {}", run_ops(&ops1), run_ops(&ops2), run_ops(&ops3)));
        out.push_str(" ");
        out.push_str(&first_word("h\u{e9}llo world"));
        out
    }
}
