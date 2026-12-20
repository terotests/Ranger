// -verify-all: no specs at all. `le16` is safe (its guard and the usize
// parameter keep both reads in bounds); `last` reads one past the end and
// `half` may divide by zero, which -verify-all reports as warnings.
fn le16(d: &Vec<u8>, p: usize) -> i64 {
    if p + 1 >= d.len() {
        return 0;
    }
    (d[p] as i64) + (d[p + 1] as i64) * 256
}

fn sum(d: &Vec<u8>) -> i64 {
    let mut s: i64 = 0;
    for b in d.iter() {
        s += *b as i64;
    }
    s
}

fn last(d: &Vec<u8>) -> i64 {
    d[d.len()] as i64
}

fn half(a: i64, b: i64) -> i64 {
    a / b
}

fn main() {
    let d: Vec<u8> = vec![1, 2, 3];
    println!("{} {} {}", le16(&d, 0), sum(&d), half(8, 2));
}
