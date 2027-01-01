---
title: "Go error: invalid operation: mismatched types"
description: Why Go refuses to add an int to a float64, why two identically sized types still will not mix, and where the conversion belongs.
kind: error
track: go
slug: mismatched-types
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You combined two different types in one expression. Go never converts for you, not even between two kinds of number, so write the conversion yourself — and put it on the operands, not on the result.
related:
  - cannot-use-as-value
  - undefined
  - struct-cannot-be-compared
faq:
  - question: Why will int and int64 not mix, when both are 64 bits?
    answer: Because Go compares types, not sizes. They are distinct named types, so an explicit conversion is required even where no bits would change.
  - question: Why does 1 + 2.5 work but a + b not?
    answer: Because bare numbers in source are untyped constants, which take whatever type the context needs. Once a value is in a variable it has a fixed type and no longer adapts.
  - question: Where should the conversion go?
    answer: On the operands, before the operation. float64(total) / float64(count) is right; float64(total / count) converts after the integer division has already truncated.
  - question: Does this apply to my own named types?
    answer: Yes. type Celsius float64 is a different type from float64, so mixing them needs a conversion in either direction. That is the point of declaring it.
---

```go main.go
package main

import "fmt"

func main() {
	count := 3
	average := 2.5

	fmt.Println(count + average)
}
```

```output
# command-line-arguments
./main.go:9:14: invalid operation: count + average (mismatched types int and float64)
```

The message names both types. `count` is an `int` and `average` is a `float64`, and
Go will not pick one for you.

## The fix

```go main.go
package main

import "fmt"

func main() {
	count := 3
	average := 2.5

	fmt.Println(float64(count) + average)
}
```

```output
5.5
```

Convert one side so both are the same type. Which side depends on what you want: this
keeps the decimal, while `count + int(average)` would discard it.

## Why bare numbers seem to work

```go main.go
package main

import "fmt"

func main() {
	fmt.Println(1 + 2.5)

	const x = 3
	var f float64 = 1.5
	fmt.Println(x + f)
}
```

```output
3.5
4.5
```

Both work, and neither contradicts the error above.

`1`, `2.5` and `const x = 3` are **untyped constants**. They have no type until they
are used, and they take whatever the context needs — so `x` becomes a `float64` when
added to one.

A variable is different. `count := 3` fixes the type at that moment, and from then on
`count` is an `int` and nothing else.

:::warning
This is why an expression can work as literals and fail once you extract it into
variables. The literals were adapting; the variables cannot.
:::

## Where the conversion goes

```go main.go
package main

import "fmt"

func main() {
	total := 7
	count := 2

	fmt.Println(float64(total) / float64(count))
	fmt.Println(float64(total / count))
}
```

```output
3.5
3
```

Same values, two placements, two answers.

The first converts **before** dividing, so the division is floating point. The second
divides two integers — truncating to `3` — and then converts a result that is already
wrong.

Convert the operands, never the result.

## Named types do not mix either

```go main.go
package main

import "fmt"

type Celsius float64
type Fahrenheit float64

func main() {
	var c Celsius = 100
	var f Fahrenheit = 212

	fmt.Println(float64(c), float64(f))
	fmt.Println(Celsius(float64(f)-32) * 5 / 9)
}
```

```output
100 212
100
```

`c + f` would be `mismatched types Celsius and Fahrenheit`, even though both are
`float64` underneath. That refusal is the entire value of declaring them — a
temperature in the wrong scale becomes a compile error rather than a wrong number.

## Sized integers are distinct types

```go main.go
package main

import "fmt"

func main() {
	var a int = 5
	var b int64 = 10

	fmt.Println(int64(a) + b)
	fmt.Println(a + int(b))
}
```

```output
15
15
```

`a + b` is `mismatched types int and int64`, on a machine where both are 64 bits. Go
compares **types**, not sizes.

| Expression | Result |
|---|---|
| `int + int64` | error — different types |
| `int + 5` | fine — `5` is untyped |
| `float64 + int` | error |
| `Celsius + float64` | error |
| `Celsius + 5` | fine — `5` is untyped |

The pattern: a literal adapts, a typed value does not.

## The same error in a condition

```go main.go
package main

import "fmt"

func main() {
	var limit int64 = 100
	count := 50

	if int64(count) < limit {
		fmt.Println("under the limit")
	}
}
```

```output
under the limit
```

Comparison operators are operations too, so `count < limit` fails the same way. The
conversion belongs in the condition.
