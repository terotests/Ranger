// Vec<u8> buffers and loops without written invariants: -verify finds
// `0 <= i <= src.len()` itself (inferred invariants), so every index below
// is proved in bounds.
#[ranger::spec(ensures(|r| true))]
fn run_length(src: &Vec<u8>) -> Vec<u8> {
    let mut out: Vec<u8> = vec![];
    let mut i: usize = 0;
    while i < src.len() {
        let n = src[i] as usize;
        i += 1;
        if n == 128 {
            break;
        }
        if n < 128 {
            let mut k: usize = 0;
            while k <= n && i < src.len() {
                out.push(src[i]);
                i += 1;
                k += 1;
            }
        } else {
            if i >= src.len() {
                break;
            }
            let v = src[i];
            i += 1;
            let mut k: usize = 0;
            while k < 257 - n {
                out.push(v);
                k += 1;
            }
        }
    }
    out
}

fn main() {
    let src: Vec<u8> = vec![2, 65, 66, 67, 254, 68, 128];
    println!("{}", run_length(&src).len());
}
