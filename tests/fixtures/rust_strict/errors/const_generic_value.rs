fn size<const N: usize>(a: [i64; N]) -> usize { N }
fn main() { let a = [1, 2, 3]; println!("{}", size(a)); }
