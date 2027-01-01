use ranger::prelude::*;
use std::collections::{HashMap, HashSet};
struct S {
    m: Vec<HashMap<string, int>>,
    g: Vec<Vec<Vec<int>>>,
    s: Vec<HashSet<string>>,
    e: Vec<HashMap<string, Vec<int>>>,
}
fn add(v: &mut Vec<int>, x: int) {
    v.push(x);
}
impl S {
    fn run(&mut self, i: usize) {
        self.g[i][0].push(4);
        self.g[i][0].push(5);
        self.g[i][0][1] = 9;
        add(&mut self.g[i][0], 7);
        self.s[i].insert("q".to_string());
        *self.m[i].entry("z".to_string()).or_insert(3) += 4;
        self.e[i].entry("k".to_string()).or_insert_with(Vec::new).push(8);
        self.e[i].entry("k".to_string()).or_insert_with(Vec::new).push(9);
        let copy = self.g[i].clone();
        self.g[i][0].push(6);
        println!("{} {} {}", copy[0].len(), self.g[i][0].len(), self.g[i][0][1]);
        println!("{}", self.m[i].get("z").copied().unwrap_or(0));
        println!("{}", self.s[i].contains("q"));
        println!("{}", self.e[i].get("k").map(|v| v.len()).unwrap_or(0));
        let mut t = 0;
        for a in self.g[i][0].iter() {
            t += *a;
        }
        println!("{}", t);
        self.g[i].push(vec![1]);
        self.g[i].swap(0, 1);
        println!("{} {}", self.g[i][0].len(), self.g[i][1].len());
    }
}
fn main() {
    let mut s = S { m: Vec::new(), g: Vec::new(), s: Vec::new(), e: Vec::new() };
    s.m.push(HashMap::new());
    s.g.push(vec![Vec::new()]);
    s.s.push(HashSet::new());
    s.e.push(HashMap::new());
    s.run(0);
}
