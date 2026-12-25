---
title: "Go error: missing return"
description: Why Go rejects a function that can reach its end without returning, and why an if-else that always returns still is not enough.
kind: error
track: go
slug: missing-return
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A function with a declared return type has a path that reaches the closing brace without returning. Go requires the final statement to be terminating, so add a return at the end — even where you can see every branch already returns.
related:
  - assignment-mismatch
  - cannot-use-as-value
faq:
  - question: Every branch of my if-else returns. Why is that not enough?
    answer: Because Go checks the syntactic shape, not the logic. An if with an else where both return IS accepted; an if without an else is not, because the compiler treats falling past it as a real path.
  - question: Why not let the function return the zero value?
    answer: Because a function silently returning zero is almost never what you meant, and C makes exactly that mistake. Go would rather you say what happens.
  - question: Does a panic count as returning?
    answer: Yes. A panic is a terminating statement, so a function ending in panic("unreachable") compiles with no return. So does an infinite for loop with no break.
  - question: What about a switch where every case returns?
    answer: Only if it has a default. Without one, the compiler treats no-case-matched as a path to the end, exactly like an if with no else.
---

```go main.go
package main

func describe(n int) string {
	if n > 0 {
		return "positive"
	}
}

func main() {
	_ = describe(1)
}
```

```output
# command-line-arguments
./main.go:7:1: missing return
```

The line number points at the **closing brace**, not at the `if` — because that brace
is the path with no return.

## The fix

```go main.go
package main

import "fmt"

func describe(n int) string {
	if n > 0 {
		return "positive"
	}
	return "zero or negative"
}

func main() {
	fmt.Println(describe(1), describe(-1))
}
```

```output
positive zero or negative
```

## Cause 1 · an if with no else

Above. Go analyses the **shape** of the code, not what the conditions can be. An `if`
with no `else` always has a path that falls past it, whatever the condition says.

With an `else`, both branches terminate and the function is complete:

```go main.go
package main

import "fmt"

func sign(n int) string {
	if n > 0 {
		return "positive"
	} else if n < 0 {
		return "negative"
	} else {
		return "zero"
	}
}

func main() {
	fmt.Println(sign(5), sign(-5), sign(0))
}
```

```output
positive negative zero
```

That compiles. `gofmt` will not rewrite it, but most Go programmers would drop the
final `else` and end with a bare `return "zero"` — same behaviour, less nesting.

## Cause 2 · a switch with no default

```go main.go
package main

import "fmt"

func name(n int) string {
	switch n {
	case 1:
		return "one"
	case 2:
		return "two"
	default:
		return "many"
	}
}

func main() {
	fmt.Println(name(1), name(2), name(99))
}
```

```output
one two many
```

Remove the `default` and you get `missing return`, even with a case for every value
you care about. The compiler cannot know the cases are exhaustive, so "nothing
matched" is a real path.

| Construct | Terminating without a trailing return |
|---|---|
| `if` / `else if` with no `else` | no |
| `if` / `else` where both return | yes |
| `switch` with `default`, all cases return | yes |
| `switch` with no `default` | no |
| `for {}` with no `break` | yes |
| `panic(...)` | yes |

## Cause 3 · a loop the compiler cannot see the end of

```go main.go
package main

import "fmt"

func firstEven(nums []int) int {
	for _, n := range nums {
		if n%2 == 0 {
			return n
		}
	}
	return -1
}

func main() {
	fmt.Println(firstEven([]int{1, 3, 4}))
	fmt.Println(firstEven([]int{1, 3}))
}
```

```output
4
-1
```

A `range` loop can run zero times, so the `return -1` is required. Choosing `-1` as
the not-found value is a decision worth making deliberately — returning
`(int, bool)` or `(int, error)` says it more honestly.

An infinite loop is different:

```go main.go
package main

import "fmt"

func forever() int {
	for {
		return 42
	}
}

func main() {
	fmt.Println(forever())
}
```

```output
42
```

`for {}` with no `break` is a terminating statement, so no trailing return is needed —
the compiler knows control cannot reach the brace.

## Cause 4 · panic as the ending

```go main.go
package main

import "fmt"

func mustPositive(n int) int {
	if n > 0 {
		return n
	}
	panic("expected a positive number")
}

func main() {
	fmt.Println(mustPositive(5))
}
```

```output
5
```

`panic` counts as terminating, so this compiles. It is the honest way to mark a branch
that genuinely cannot happen — better than `return 0`, which looks like a real answer.

Reserve it for programmer errors. For anything a caller might legitimately cause,
return an error instead.
