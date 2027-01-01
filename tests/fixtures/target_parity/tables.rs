use ranger::prelude::*;
use std::collections::HashMap;

struct T {
    idx: Vec<HashMap<string, int>>,
    lists: Vec<Vec<int>>,
}
struct S {
    tables: Vec<T>,
}
impl S {
    fn put(&mut self, t: usize, c: usize, k: &str, v: int) {
        self.tables[t].idx[c].insert(k.to_string(), v);
        self.tables[t].lists[c].push(v);
    }
    fn has(&self, t: usize, c: usize, k: &str) -> bool {
        self.tables[t].idx[c].contains_key(k)
    }
    fn del(&mut self, t: usize, c: usize, k: &str) {
        self.tables[t].idx[c].remove(k);
    }
}
fn count(v: &Vec<int>) -> int {
    let mut n: int = 0;
    for _x in v.iter() {
        n += 1;
    }
    n
}
fn main() {
    let mut s = S { tables: Vec::new() };
    let mut idx: Vec<HashMap<string, int>> = Vec::new();
    idx.push(HashMap::new());
    idx.push(HashMap::new());
    let lists: Vec<Vec<int>> = vec![Vec::new(), Vec::new()];
    s.tables.push(T { idx, lists });
    s.put(0, 1, "a", 5);
    s.put(0, 1, "b", 6);
    println!("{} {}", s.has(0, 1, "a"), s.has(0, 0, "a"));
    println!("{}", s.tables[0].idx[1].len());
    println!("{}", count(&s.tables[0].lists[1]));
    s.del(0, 1, "a");
    println!("{}", s.has(0, 1, "a"));
}
