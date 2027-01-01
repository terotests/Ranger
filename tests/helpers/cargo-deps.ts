import * as fs from "fs";
import * as path from "path";

// Where cargo put the crates a library needs, as `-L` arguments for rustc:
// `debug/deps`, or from cargo 1.100 on `debug/build/<crate>/<hash>/out`.
export function cargoDepFlags(debugDir: string): string[] {
  const dirs = [path.join(debugDir, "deps"), ...cargoOutDirs(debugDir)];
  return dirs.filter((d) => fs.existsSync(d)).flatMap((d) => ["-L", `dependency=${d}`]);
}

export function cargoOutDirs(debugDir: string): string[] {
  const list = (d: string) => (fs.existsSync(d) ? fs.readdirSync(d).map((n) => path.join(d, n)) : []);
  const build = path.join(debugDir, "build");
  return list(build).flatMap((c) => [path.join(c, "out"), ...list(c).map((h) => path.join(h, "out"))]).filter((d) => fs.existsSync(d));
}
