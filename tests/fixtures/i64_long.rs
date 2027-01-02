use ranger::prelude::*;

pub struct Acc {
    pub total: long,
    pub n: int,
}

fn parse(s: &str) -> long {
    let mut v: long = 0;
    let bytes = s.as_bytes();
    let mut i: usize = 0;
    let mut neg = false;
    if bytes[0] == b'-' { neg = true; i = 1; }
    while i < bytes.len() {
        v = v * 10 - ((bytes[i] - b'0') as long);
        i += 1;
    }
    if neg { v } else { -v }
}

fn main() {
    let mut a = Acc { total: 9007199254740993, n: 0 };
    a.total = a.total + parse("-9223372036854775807");
    a.n = a.n + 1;
    println!("{}", a.total);
    let q: long = parse("123456789012345678");
    println!("{} {}", q / 10, q % 7);
    let k: long = 12345678901;
    println!("{}", k);
    if q > 9007199254740992 { println!("gt"); }
}
