#[inline(always)]
pub fn twice(x: i32) -> i32 { x * 2 }
struct P { a: i32 }
impl P {
    #[inline(always)]
    fn get(&self) -> i32 { self.a }
    #[inline]
    fn other(&self) -> i32 { self.a + 1 }
}
fn main() { let p = P { a: 4 }; println!("{}", twice(p.get()) + p.other()); }
