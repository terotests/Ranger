---
title: Property tests
description: How the library lib/prop/RgProp.rgr tests a property with generated values and makes a failed value as small as possible.
---

A property is a function that must be true for each value of a type. For
example: "a list that you reverse two times is the same list". A property
test generates many values and calls the property with each value. When the
property is false for a value, the test makes that value smaller until it
cannot find a smaller value that also fails. The name of this step is
shrinking. The result is a small counterexample, which usually shows the
error directly.

The library is `lib/prop/RgProp.rgr`. It is Ranger code, so it works on each
target language that compiles the library.

## Write a property test

1. Import the library.
2. Make a generator for the values.
3. Call `Prop.check` with a name, the generator, the number of cases, a seed
   and the property.
4. Write the result with `Prop.report`.

```ranger
Import "prop/RgProp.rgr"

class Main {
  sfn main@(main):void () {
    def lists:PropGen (PropGen.listOf((PropGen.ints(-20 20)) 8))
    def r:PropResult (Prop.check("all below seven" lists 200 1 (fn:boolean (v:PropValue) {
      for v.items it:PropValue i {
        if (it.num >= 7) {
          return false
        }
      }
      return true
    })))
    print (Prop.report(r))
  }
}
```

The output:

```text
all below seven: FAILED after 71 cases, smallest [7] (from [5, 7], 1 shrink steps, seed 1)
```

The test found the list `[5, 7]` in case 71. Shrinking removed the `5` and
gave `[7]`, the smallest list that breaks the property.

## Generators

| Generator | Values | Shrinking |
| --- | --- | --- |
| `PropGen.ints(lo hi)` | Integers from `lo` to `hi`. | Toward 0, or toward the end of the range that is nearer to 0. |
| `PropGen.listOf(elem maxLen)` | Lists of 0 to `maxLen` values of `elem`. | Removes items, then shrinks each item. |
| `PropGen.text(alphabet maxLen)` | Strings of 0 to `maxLen` characters of `alphabet`. | Removes characters, then changes one character to the first character of `alphabet`. |
| `PropGen.tuple2(a b)`, `PropGen.tuple3(a b c)` | Tuples of two or three values. | Shrinks each part. |

The generators make small values first and larger values later.

## The values

The property gets a `PropValue`. Read the field that the generator fills:

| Field or method | Content |
| --- | --- |
| `v.num` | The integer of `PropGen.ints`. |
| `v.text` | The string of `PropGen.text`. |
| `v.items` | The items of a list or the parts of a tuple. |
| `v.nums()` | The integers of a list of integers, as `[int]`. |
| `v.at(i)` | Item `i` of a list, part `i` of a tuple. |
| `v.show()` | The value as text, for example `[5, 7]` or `(5, 5)`. |

## The same result on each target language

The library has its own random number generator (Wichmann-Hill). No product
in it is larger than 2^31, so a 32-bit integer is sufficient. Thus a seed
gives the same cases, the same counterexample and the same report on
JavaScript, Python, Go, C++ and Rust. The test
`tests/prop-targets.test.ts` compares the output of the targets character by
character.

`Prop.check` stops the shrinking after 1000 steps.
