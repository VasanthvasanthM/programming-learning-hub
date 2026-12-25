---
title: switch in Go
description: Go's switch needs no break, takes several values per case, and works with no condition at all — which replaces the long else-if chain entirely.
kind: lesson
track: go
block: B · Control flow
order: 14
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A Go switch runs one case and stops, with no break needed. Cases can list several values, can hold conditions instead of values when you write switch with nothing after it, and fall through to the next case only if you ask with the fallthrough keyword.
faq:
  - question: Why is there no break in a Go switch?
    answer: Because cases do not fall through. C needs break to stop one case running into the next, and Go reversed the default, so the common case needs no keyword and the rare one uses fallthrough.
  - question: Can a case match several values?
    answer: Yes, separated by commas — case "a", "e", "i", "o", "u". This replaces the stack of empty fall-through cases that other languages need.
  - question: What is a switch with no condition?
    answer: A tidier else-if chain. Write switch with nothing after it and put a condition in each case; the first true one runs. It is the idiomatic way to write a range of bands.
  - question: Does the default case have to be last?
    answer: No, it can go anywhere and still only runs when nothing else matches. Putting it last is convention, and reading it anywhere else is confusing.
---

Go's `switch` does not fall through, so there is no `break` to forget.

:::syntax
```go main.go
switch value {
case a, b:        // several values in one case
    ...
default:
    ...
}

switch {          // no condition: the first true case wins
case score >= 80:
    ...
}
```
:::

| | Go's switch |
| --- | --- |
| Falls through by default | **No** — one case runs |
| `break` needed | No |
| `fallthrough` | Runs the next body **unconditionally**, one case only |
| Condition-less form | Replaces a long `if`/`else if` chain |

## One case runs

```go main.go
package main

import "fmt"

func main() {
	day := 3

	switch day {
	case 1:
		fmt.Println("Monday")
	case 3:
		fmt.Println("Wednesday")
	case 5:
		fmt.Println("Friday")
	default:
		fmt.Println("some other day")
	}
}
```

```output
Wednesday
```

Only `Wednesday` printed. In C or JavaScript, leaving out `break` would have printed
`Friday` too. Go runs the matching case and stops.

## Several values in one case

```go main.go
package main

import "fmt"

func main() {
	for _, letter := range []string{"a", "b", "e"} {
		switch letter {
		case "a", "e", "i", "o", "u":
			fmt.Println(letter, "is a vowel")
		default:
			fmt.Println(letter, "is not")
		}
	}
}
```

```output
a is a vowel
b is not
e is a vowel
```

Comma-separated values in one case. This is what other languages use a stack of
empty cases for.

## switch with no condition

This is the form worth learning, because it replaces the long `else if` chain:

```go main.go
package main

import "fmt"

func main() {
	score := 75

	switch {
	case score >= 80:
		fmt.Println("A")
	case score >= 70:
		fmt.Println("B")
	case score >= 60:
		fmt.Println("C")
	default:
		fmt.Println("F")
	}
}
```

```output
B
```

Nothing after `switch`, and a **condition** in each case. The first true one runs.

Order matters here — `score >= 70` is also true for a score of 90, so the stricter
test has to come first.

## fallthrough, when you want it

```go main.go
package main

import "fmt"

func main() {
	switch 1 {
	case 1:
		fmt.Println("first")
		fallthrough
	case 2:
		fmt.Println("second")
	case 3:
		fmt.Println("third")
	}
}
```

```output
first
second
```

`fallthrough` moves to the next case's body. Note that it printed `second` and
stopped — it falls through **one** case, not all of them, and it does not test that
case's value.

It is rare. If you find yourself wanting it often, a comma-separated case is
usually what you actually meant.

## Why it works

C's `switch` falls through by default, so every case needs `break`. The result is
that the most common thing you want requires a keyword, and forgetting it produces a
bug that still compiles.

Go reversed the default. The common case needs nothing, and the rare case says
`fallthrough` out loud. That one change removes a whole category of bug, at the cost
of surprising anyone arriving from C.

The condition-less `switch` falls out of this naturally. `switch` with no value is
really `switch true`, and each case is compared against it — so a case holding
`score >= 70` matches when that expression is `true`. It is not a special form so
much as the general one with the value left out.

Two more properties worth knowing:

- A `switch` can take an init statement like an `if`:
  `switch v := f(); v {`. Same scoping rule — `v` lives only in the switch.
- Cases do not need to be constants. `case score >= 70` and `case n*2` are both
  fine, which is not true in C or Java.

And the trap from lesson 12 bears repeating, because this is where it bites:
**`break` inside a `switch` leaves the switch, not a loop around it.** Inside a
`for`, use a labelled break.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `break` at the end of every case | Harmless and pointless | The switch already stops there |
| `break` inside a switch to leave a loop | It leaves the switch | A labelled break |
| The loosest condition first in a condition-less switch | The stricter cases never run | Strictest first |
| Expecting `fallthrough` to test the next case | It runs the body unconditionally | Check it yourself |
| Expecting `fallthrough` to cascade | It moves one case only | Repeat it |

## Practice

```go main.go
package main

import "fmt"

func main() {
	n := 2
	switch n {
	case 1:
		fmt.Println("one")
	case 2:
		fmt.Println("two")
	case 3:
		fmt.Println("three")
	}
}
```

<details><summary>What is printed?</summary>

`two`, and nothing else. There is no fall-through in Go, so `three` does not print
even though there is no `break`. The same code in C or JavaScript would print both.

</details>

```go main.go
package main

import "fmt"

func main() {
	temp := 35

	switch {
	case temp > 0:
		fmt.Println("above freezing")
	case temp > 30:
		fmt.Println("hot")
	}
}
```

<details><summary>Why does this print the wrong thing?</summary>

It prints `above freezing`. Both conditions are true for 35, and a switch runs the
**first** matching case, so the loose test wins and the `hot` case is unreachable in
practice. Put `temp > 30` first.

</details>

:::keypoints
- Exactly one case runs — Go does not fall through, so no `break` is needed.
- A condition-less `switch` is the idiomatic replacement for an `if`/`else if` chain.
- In that form, order strictest first or the loose case swallows everything.
- `fallthrough` runs the next body unconditionally, and only one case along.
- `break` inside a switch leaves the switch, never the loop.
:::
