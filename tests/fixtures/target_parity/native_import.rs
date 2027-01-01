use ranger::prelude::*;
fn read() -> String {
    let s: string = ranger::native!(
        rust: std::fs::read_to_string("tests/fixtures/target_parity/in.txt").unwrap_or_default(),
        es6: "require('fs').readFileSync('tests/fixtures/target_parity/in.txt', 'utf8')",
        go: "func() string {{ b, _ := os.ReadFile(\"tests/fixtures/target_parity/in.txt\"); return string(b) }}()",
        go_import: "os",
        cpp: "[]() {{ std::ifstream f(\"tests/fixtures/target_parity/in.txt\"); return std::string(std::istreambuf_iterator<char>(f), std::istreambuf_iterator<char>()); }}()",
        cpp_import: "<fstream> <iterator>",
    );
    s
}
fn main() {
    print!("{}", read());
}
