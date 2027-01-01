---
title: Model checking
description: How the library lib/prop/RgModel.rgr examines each state of a state machine and gives the shortest sequence of steps to an error.
---

A model of a state machine has three parts:

- the start state
- a function that lists the steps from a state: each step has a name and the
  state that it goes to
- an invariant: a function that must be true for each state

`Model.check` examines each state that the model can reach from the start
state. It examines the states in the sequence of their distance from the start
(breadth first). Thus the first state that breaks the invariant has the
shortest sequence of steps, and the report gives that sequence.

The library is `lib/prop/RgModel.rgr`. It uses `PropValue` from
[property tests](/Ranger/docs/testing/properties/) for the states.

## Write a model

This model is a lock that looks before it takes. The state is
`(pcA, pcB, flagA, flagB)`. The program counter `pc` is 0 (outside), 1 (the
lock was free) or 2 (inside).

```ranger
Import "prop/RgModel.rgr"

class Lock {
  sfn n:int (s:PropValue i:int) {
    def p:PropValue (s.at(i))
    return p.num
  }

  sfn steps:[ModelStep] (s:PropValue) {
    def out:[ModelStep]
    def pa:int (Lock.n(s 0))
    def pb:int (Lock.n(s 1))
    def fa:int (Lock.n(s 2))
    def fb:int (Lock.n(s 3))
    if ((pa == 0) && (fb == 0)) {
      push out (Model.step("A sees it free" (PropValue.ofNums(3 ([] _:int ( 1 pb fa fb ))))))
    }
    if (pa == 1) {
      push out (Model.step("A takes it" (PropValue.ofNums(3 ([] _:int ( 2 pb 1 fb ))))))
    }
    if (pa == 2) {
      push out (Model.step("A leaves" (PropValue.ofNums(3 ([] _:int ( 0 pb 0 fb ))))))
    }
    if ((pb == 0) && (fa == 0)) {
      push out (Model.step("B sees it free" (PropValue.ofNums(3 ([] _:int ( pa 1 fa fb ))))))
    }
    if (pb == 1) {
      push out (Model.step("B takes it" (PropValue.ofNums(3 ([] _:int ( pa 2 fa 1 ))))))
    }
    if (pb == 2) {
      push out (Model.step("B leaves" (PropValue.ofNums(3 ([] _:int ( pa 0 fa 0 ))))))
    }
    return out
  }

  sfn main@(main):void () {
    def start:PropValue (PropValue.ofNums(3 ([] _:int ( 0 0 0 0 ))))
    def r:ModelResult (Model.check("look then take" start 1000 false (fn:[ModelStep] (s:PropValue) {
      return (Lock.steps(s))
    }) (fn:boolean (s:PropValue) {
      return (((Lock.n(s 0)) != 2) || ((Lock.n(s 1)) != 2))
    })))
    print (Model.report(r))
  }
}
```

The output:

```text
look then take: FAILED, invariant broken after 4 steps (9 states seen): A sees it free, B sees it free, A takes it, B takes it -> (2, 2, 1, 1)
```

## The parameters of Model.check

| Parameter | Content |
| --- | --- |
| `name` | The name in the report. |
| `init` | The start state. |
| `maxStates` | The maximum number of states. When the model has more states, the report tells that the check stopped. It does not tell that the invariant is true. |
| `deadlocks` | When `true`, a state that has no steps is an error (a deadlock). |
| `next` | The function that gives the steps of a state. Make each step with `Model.step(name state)`. |
| `invariant` | The function that must be true for each state. |

Two states are the same state when `show()` gives the same text for them.
`PropValue.ofNums(3 ns)` makes a tuple of integers, which is a good state for
most models.

## The result

`Model.report` gives one line:

| Result | Line |
| --- | --- |
| The invariant is true for each state. | `peterson: ok, 20 states, depth 6` |
| A state breaks the invariant. | `die hard: FAILED, invariant broken after 6 steps (15 states seen): fill big, … -> (3, 4)` |
| A state has no steps, and `deadlocks` is `true`. | `two locks: FAILED, deadlock after 2 steps (6 states seen): A takes lock 1, B takes lock 2 -> (1, 1, 1, 2)` |
| The model has more than `maxStates` states. | `name: no failure in the first 1000 states (walk cut)` |

The fields of `ModelResult` give the same data: `ok`, `broken`
(`"invariant"` or `"deadlock"`), `states`, `depth`, `cut`, `trace` (the names
of the steps) and `last` (the state at the end of the trace).

The source file `tests/native/model_demo.rgr` has four complete models: the
water jugs of the film Die Hard, the lock above, the lock of Peterson and two
locks that two processes take in the opposite sequence. Each target language
gives the same report.
