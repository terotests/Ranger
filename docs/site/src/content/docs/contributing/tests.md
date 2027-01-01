---
title: Run the tests of a change
description: How npm run test:changed selects the test files that a change can affect, and when to run the full test suite.
---

The full test suite of the repository takes a long time. The command
`npm run test:changed` runs only the test files that a change can affect.

```sh
npm run test:changed            # run the selected test files
npm run test:changed -- --dry   # show the selection, do not run it
npm run test:changed -- --base=HEAD
npm run test:changed -- --all   # the full suite
```

The change is the difference between the branch and its merge base with
`origin/master`, plus the files that are not committed. The flag `--base`
sets a different reference.

## How the command selects the test files

| Changed file | Selected test files |
| --- | --- |
| A test file `tests/*.test.ts` | That test file. |
| A different file in `tests/` or `scripts/`, for example a fixture | The test files that contain its name. |
| The writer of a target language, for example `compiler/RangerRustClassWriter.rgr` | The test files that compile for that target language (`-l=rust`). |
| `dist/rgrc.js`, when a file in `compiler/` also changed | No tests of its own: the compiler files decide. |
| A different file in `compiler/` or `lib/`, or `package.json` | The full suite. |
| Documentation, the Gallery, a Markdown file | No tests. |

The command gives a warning when a changed `compiler/*.rgr` file is newer
than `dist/rgrc.js`. Then the tests use an old compiler. Run
`npm run compile` first.

Run the full suite with `npm test` before a merge.
