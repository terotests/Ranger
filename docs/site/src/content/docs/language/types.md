---
title: Types
description: The value types of Ranger and how the compiler writes them for each target language.
---

Ranger has static types. The compiler finds the type of a variable from the
value, or the program declares the type after a colon.

```lisp
def count 10            ; the compiler finds the type int
def ratio:double 0.5    ; the program declares the type
```

## Primitive types

| Type | Content | Example of a value |
| --- | --- | --- |
| `int` | A whole number. Width is 64 bits or 32 bits, by target. | `42` |
| `double` | A number with a fraction. | `3.14` |
| `string` | Text. | `"Ranger"` |
| `char` | One character. | `'a'` |
| `boolean` | `true` or `false`. | `true` |

C++, C#, Java and Kotlin write a 32 bit integer for `int`. Python, PHP, Go
and Rust write a 64 bit integer, and JavaScript a double, which is exact only
up to 2^53. See [Target languages](/Ranger/docs/targets/overview/).

`i64` is a 64 bit integer that is exact on every target: `int64_t` in C++,
`long` in Java, `int64` in Go, `i64` in Rust, and in JavaScript a number while
the value is a safe integer and a `BigInt` past that. Use it for values that
can pass 2^31, such as money in cents, times in milliseconds or database keys.
`+`, `-`, `*`, `%` and `idiv` with an `i64` operand give an `i64`; an
expression of `int`s alone is still computed as `int`. Overflow is not
checked. In a `.rs` source the type is `long` from `ranger::prelude`.

```lisp
def cents:i64 9007199254740993
def total:i64 (cents * 3)   ; 27021597764222979 on every target
```

The compiler also has the storage types `u8`, `u16`, `u32`, `i32` and `f32`.
They behave like `int` and `double`; only C++ writes the narrow type. Use
them when the program writes a binary format or must agree with a C
structure.

## Collections

| Type | Content | Declaration |
| --- | --- | --- |
| Array | Values of one type, in order. | `def items:[int]` |
| Hash map | Values with a key. | `def ages:[string:int]` |

An array and a hash map are ready for use after the declaration. The compiler
initializes them.

```lisp
def items:[int]
push items 10
print ("count " + (size items))

def ages:[string:int]
set ages "ada" 36                ; write a key
if (has ages "ada") { }          ; test a key
def age (get ages "ada")         ; read a key
```

The `get` operator gives an optional value, because the key can be absent.
[Optional values](/Ranger/docs/language/optionals/) describes how the program
reads it.

The [array operators](/Ranger/docs/reference/operators/array/) and the
[map operators](/Ranger/docs/reference/operators/map/) hold the complete list.

## Enum

An `Enum` declares a set of names. The compiler gives each name an integer
value, and it checks the type of each use.

```lisp
Enum LineJoin (
    Undefined
    Miter
    Round
    Bevel
)

class Pen {
    def lineType:LineJoin LineJoin.Undefined
}
```

The target language receives the type `int`. The type check is in the compiler.

An `Enum` gives a name no fields. Use a [shape](/Ranger/docs/language/shapes/)
when each name must carry its own data.

## Shapes

A shape is a closed family of cases. Groups name restricted views of that
family; `match` checks that every reachable case is handled.

```lisp
shape Value {
    group Printable {
        fn render:string ()
    }
    case Num does Printable {
        def n:double 0.0
        fn render:string () {
            return (to_string n)
        }
    }
    case Text does Printable {
        def s:string ""
        fn render:string () {
            return s
        }
    }
}
```

The page [Shapes](/Ranger/docs/language/shapes/) covers groups, `match`,
required operations, value/reference semantics and per-target representation.

## Buffers

A buffer holds binary data. The types are `buffer`, `int_buffer`,
`double_buffer` and `charbuffer`. A buffer compiles to the binary type of the
target: `Uint8Array` in JavaScript, `[]byte` in Go, `Vec<u8>` in Rust.

## Optional types

An optional value is a value that can be empty. The annotation `@(optional)`
marks it:

```lisp
def name@(optional):string
```

[Optional values](/Ranger/docs/language/optionals/) describes the operators that
read an optional value.

## Generic types

The letter `T` in an operator signature is a type parameter. The operator
accepts a value of any type, and the compiler holds the type through the call.
The [generic operators](/Ranger/docs/reference/operators/generic/) use this.

A class takes type parameters with the `@params(...)` annotation. A reference
gives the arguments with `@(...)`.

```lisp
class History @params(Op) {
    def ops:[Op]

    fn record:void (op:Op) {
        push ops op
    }
    fn newest:Op () {
        def v:Op (last ops)
        return v
    }
}

def ints:History@(int) (new History@(int) ())
def texts:History@(string) (new History@(string) ())
```

A type parameter is usable as an array element, as a map value, as a parameter
type and as a return type. A generic class can hold another generic class at
its own parameter, can have a constructor with arguments, and can extend a
plain class.

An instantiation is an ordinary type. It can be the element type of a
collection, and a generic class can name itself.

```lisp
class Tree @params(T) {
    def held:[T]
    def kids:[Tree@(T)]

    fn adopt:void (k:Tree@(T)) {
        push kids k
    }
}

def byName:[string:Tree@(int)]
```

| The argument can be | Example |
| --- | --- |
| A primitive | `History@(int)` |
| A class or a record | `History@(SlideOp)` |
| A shape | `History@(EditOp)` |
| An array | `History@([string])` |
| A map | `Store@([string:int])` |

There are no bounds and no constraints. Nothing is asked of the argument type.
When a generic class must compare two values, give it the comparison function
at construction.

The compiler type checks each set of arguments as a class of its own.
`History@(int)` is the class `History_int` to the type checker. What reaches
the target depends on the body:

- When the body only stores, moves and returns its parameter values, targets
  with generics of their own get one generic class: `template <class Op>
  class History` on C++, `class History<Op>` on Java, C#, Kotlin, Dart and
  TypeScript, `class History[Op]` on Scala, `type History[Op any] struct` on
  Go, `class History(Generic[Op])` on Python, `struct History<Op>` with
  `impl<Op: Clone> History<Op>` on Rust, and one `History` class on
  JavaScript and PHP. A use is spelled `History<int>`, `*History[int64]`,
  `History<i64>`, and so on.
- When the body needs to know what its parameter is (arithmetic, a method call
  on it, a string concatenation), and on Swift and LLVM, each set of
  arguments is written as a class of its own: `History_int`, `History_string`.
  On Rust a class that extends or is extended, `does` a trait, or is named
  like a prelude type (`Box`, `Vec`, `Option`, …) is written that way too.

`-no-native-generics` turns the first case off. `-generics-report` prints what
the compiler chose for each generic class.

A generic class has no static side. Only the instantiations exist, so a `sfn`
in a generic class is not reachable. Put the static functions in a plain class.

A trait takes `@params(...)` in the same way. See
[Structure](/Ranger/docs/language/structure/).
