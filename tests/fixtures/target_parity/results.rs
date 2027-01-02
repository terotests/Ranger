#![allow(dead_code)]
use std::rc::Rc;
// Results, enums and `?`: on C++ a `Result` is a value, an enum moves without
// a table of functions, and what was moved out is not read again.
pub struct Lit {
    pub v: Val,
}

pub enum Val {
    Null,
    Int(i32),
    Text(Rc<String>),
    Node(Box<Pair>),
    List(Vec<Val>),
}

pub struct Pair {
    pub a: Lit,
    pub b: Lit,
}

fn text(s: &str) -> Val {
    Val::Text(Rc::new(s.to_string()))
}

fn show(v: &Val) -> String {
    match v {
        Val::Null => "-".to_string(),
        Val::Int(n) => n.to_string(),
        Val::Text(t) => t.to_string(),
        Val::Node(p) => format!("({} {})", show(&p.a.v), show(&p.b.v)),
        Val::List(l) => {
            let mut out = String::new();
            for x in l.iter() {
                out.push_str(&show(x));
                out.push_str(";");
            }
            out
        }
    }
}

fn number(s: &str) -> Result<i32, String> {
    let mut n: i32 = 0;
    for c in s.chars() {
        let d = c as i32 - 48;
        if d < 0 || d > 9 {
            return Err(format!("not a number: {}", s));
        }
        n = n * 10 + d;
    }
    Ok(n)
}

fn value(s: &str) -> Result<Val, String> {
    if s == "" {
        return Ok(Val::Null);
    }
    if s.starts_with("#") {
        let n = number(&s[1..])?;
        return Ok(Val::Int(n));
    }
    Ok(text(s))
}

fn pair(a: &str, b: &str) -> Result<Val, String> {
    let x = value(a)?;
    let y = value(b)?;
    Ok(Val::Node(Box::new(Pair { a: Lit { v: x }, b: Lit { v: y } })))
}

fn all(words: &Vec<String>) -> Result<Vec<Val>, String> {
    let mut out: Vec<Val> = Vec::new();
    for w in words.iter() {
        let v = value(w)?;
        out.push(v);
    }
    Ok(out)
}

fn pick(words: &Vec<String>, first: bool) -> Result<Val, String> {
    let l = all(words)?;
    let v = if first { Val::List(l) } else { pair("x", &words[0])? };
    Ok(v)
}

fn line(r: Result<Val, String>) -> String {
    match r {
        Ok(v) => format!("ok {}", show(&v)),
        Err(e) => format!("error {}", e),
    }
}

fn main() {
    println!("{}", line(value("")));
    println!("{}", line(value("#42")));
    println!("{}", line(value("#4x2")));
    println!("{}", line(pair("a text longer than the small string buffer", "#7")));
    println!("{}", line(pair("a", "#z")));
    let words: Vec<String> = vec!["one".to_string(), "#2".to_string(), "".to_string()];
    println!("{}", line(pick(&words, true)));
    println!("{}", line(pick(&words, false)));
    let bad: Vec<String> = vec!["#?".to_string()];
    println!("{}", line(pick(&bad, true)));
    let mut kept = text("first");
    let mut n = 0;
    while n < 3 {
        if n == 1 {
            kept = Val::Int(n);
        } else {
            kept = Val::List(vec![kept, text("more")]);
        }
        n += 1;
    }
    println!("{}", show(&kept));
}
