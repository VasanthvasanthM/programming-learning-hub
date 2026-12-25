---
title: "Go panic: integer divide by zero"
description: Why dividing integers by zero crashes while dividing floats gives infinity, and where the zero divisor usually comes from.
kind: error
track: go
slug: integer-divide-by-zero
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You divided an integer by zero, which has no representable answer, so the program panics. Floating-point division by zero does not panic — it gives positive or negative infinity, or NaN for zero divided by zero.
related:
  - index-out-of-range
  - mismatched-types
faq:
  - question: Why does the float version not panic?
    answer: Because IEEE 754 defines results for it — infinity, negative infinity and NaN. Integers have no such values, so there is nothing to return and the runtime stops instead.
  - question: Is a constant divide by zero caught at compile time?
    answer: Yes. 1/0 written literally is a compile error, because the compiler evaluates constants. Only a variable divisor can reach runtime.
  - question: Does the modulo operator panic too?
    answer: Yes. n % 0 panics with the same message, since the remainder is computed from the same division.
  - question: How do I check for NaN?
    answer: With math.IsNaN. NaN is not equal to itself, so x == x is false for it, which is a cheap test and a notorious source of confusion.
---

```go main.go
package main

import "fmt"

func main() {
	count := 0
	total := 10

	fmt.Println(total / count)
}
```

```output
panic: runtime error: integer divide by zero

goroutine 1 [running]:
main.main()
	./main.go:9
exit status 2
```

## The fix is a guard

```go main.go
package main

import "fmt"

func average(total, count int) (float64, error) {
	if count == 0 {
		return 0, fmt.Errorf("cannot average %d values over zero items", total)
	}
	return float64(total) / float64(count), nil
}

func main() {
	avg, err := average(10, 4)
	fmt.Println(avg, err)

	_, err = average(10, 0)
	fmt.Println("failed:", err)
}
```

```output
2.5 <nil>
failed: cannot average 10 values over zero items
```

An empty collection is a normal thing to be handed, so this is an **error**, not a
panic. Only reach for `panic` when a zero divisor means the program is wrong.

## Floats do not panic

```go main.go
package main

import (
	"fmt"
	"math"
)

func main() {
	a, b := 10.0, 0.0

	fmt.Println(a / b)
	fmt.Println(-a / b)
	fmt.Println(b / b)

	result := b / b
	fmt.Println("is NaN:", math.IsNaN(result))
	fmt.Println("NaN equals itself:", result == result)
}
```

```output
+Inf
-Inf
NaN
is NaN: true
NaN equals itself: false
```

IEEE 754 defines all three results, so Go returns them rather than crashing.

Note the last line: **NaN is not equal to itself**. That is the standard's rule, and
it means `x == x` is a valid NaN test — though `math.IsNaN` says what you mean.

| Expression | Integers | Floats |
|---|---|---|
| `x / 0` | panic | `+Inf` or `-Inf` |
| `0 / 0` | panic | `NaN` |
| `x % 0` | panic | n/a |

This asymmetry catches people converting code between the two: swapping `int` for
`float64` silently turns a crash into an `+Inf` that propagates through every later
calculation.

## Constants are caught at compile time

```go main.go
package main

func main() {
	_ = 1 / 0
}
```

```output
# command-line-arguments
./main.go:4:10: invalid operation: division by zero
```

Written literally, the compiler evaluates it and refuses. Only a **variable** divisor
can reach runtime, which is why this panic always involves a value from somewhere
else — a length, a count, a parsed field, a configuration value.

## Where the zero comes from

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	divisor, err := strconv.Atoi("not a number")
	fmt.Println("parsed:", divisor, "err:", err != nil)

	items := []int{}
	fmt.Println("len:", len(items))

	config := map[string]int{}
	fmt.Println("missing key:", config["batch_size"])
}
```

```output
parsed: 0 err: true
len: 0
missing key: 0
```

Three zeros, none of them written by hand:

- **A failed parse** returns `0` with an error, and ignoring the error keeps the zero.
- **An empty slice** has length `0`, which is the classic `sum / len(items)` crash.
- **A missing map key** returns the zero value, with no signal at all.

All three are earlier lessons' quiet behaviour arriving as a crash several lines
later. Checking `len`, and checking the error, prevents nearly every occurrence.

## Modulo too

```go main.go
package main

import "fmt"

func main() {
	n := 7
	d := 0

	if d == 0 {
		fmt.Println("guarded: cannot take a remainder by zero")
	} else {
		fmt.Println(n % d)
	}
}
```

```output
guarded: cannot take a remainder by zero
```

`%` computes the remainder from the same division, so it panics with the identical
message. One guard covers both.
