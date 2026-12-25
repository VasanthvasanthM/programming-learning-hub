---
title: Go data types
description: The types Go gives you, what each one holds, and two results that surprise people — integer division truncating and 0.1 plus 0.2 printing differently.
kind: lesson
track: go
block: A · Getting started
order: 4
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go's everyday types are int for whole numbers, float64 for decimals, string for text and bool for true or false. Every type has a zero value, the type is fixed when the variable is declared, and Go never converts between types for you.
faq:
  - question: Should I use int or int64?
    answer: int, unless you have a reason. It is 64 bits on every modern platform and it is what the standard library uses for lengths and indexes, so using it avoids conversions. Pick a sized type when a file format or a protocol fixes the width.
  - question: Why is there no plain float type?
    answer: Because the choice matters, so Go makes you see it. float64 is the default and the one to use. float32 halves both the memory and the precision, and only pays off for very large arrays of numbers or graphics work.
  - question: What is a rune?
    answer: Another name for int32, holding one Unicode character. It exists so code about characters reads as characters rather than numbers. Indexing a string with square brackets gives a byte, not a rune — block C covers that.
  - question: How do I check what type something is?
    answer: Print it with the %T verb. It is mainly a learning and debugging tool, since the compiler already knows the type and will tell you in an error message if you get it wrong.
---

Go has four types you will use constantly, and a longer list for when the exact
size matters.

| Type | Holds | Zero value |
|---|---|---|
| `int` | whole numbers | `0` |
| `float64` | decimals | `0` |
| `string` | text | `""` |
| `bool` | `true` or `false` | `false` |

**The everyday four**

| Type | Holds | Zero value |
| --- | --- | --- |
| `int` | Whole numbers | `0` |
| `float64` | Decimals | `0` |
| `string` | Text (immutable, UTF-8 bytes) | `""` |
| `bool` | `true` / `false` | `false` |

:::warning
Integer division throws the remainder away: `7 / 2` is `3`. Convert **before**
dividing — `float64(total) / float64(count)`, not `float64(total / count)`.
:::

## The everyday four

```go main.go
package main

import "fmt"

func main() {
	count := 42
	price := 19.99
	name := "Ada"
	ready := true

	fmt.Printf("%T %T %T %T\n", count, price, name, ready)
	fmt.Println(count, price, name, ready)
}
```

```output
int float64 string bool
42 19.99 Ada true
```

`%T` prints a value's type. Note what Go picked on its own: whole number to `int`,
decimal to `float64`, quoted text to `string`.

## Integer division throws away the remainder

```go main.go
package main

import "fmt"

func main() {
	fmt.Println(7/2, 7%2)
	fmt.Println(7.0 / 2)
}
```

```output
3 1
3.5
```

`7/2` is `3`, not `3.5`. Two integers means integer division, and `%` gives you the
remainder separately. Make one side a decimal and you get `3.5`.

Nothing warns you about this. An average written as `total/count` on two `int`
values quietly returns a whole number.

## The same sum, two answers

```go main.go
package main

import "fmt"

func main() {
	fmt.Println(0.1 + 0.2)

	a, b := 0.1, 0.2
	fmt.Println(a + b)
}
```

```output
0.3
0.30000000000000004
```

Same addition. Two answers. This one is specific to Go, and the next section is
why.

## Why it works

Go treats a bare number in your source as a **constant**, not as a `float64`.

- `0.1 + 0.2` on line one is added **by the compiler**, exactly, before the program
  runs. Only the finished result becomes a `float64`, and it lands on `0.3`.
- `a` and `b` are **variables**. Each already holds the nearest `float64` to its
  decimal, and neither is exact. Adding them happens while the program runs, so
  both small errors survive.

The short version: **once a number passes through a variable, it is a `float64` and
behaves like one.**

Why is a `float64` not exact? Because binary cannot write one tenth, the same way
decimal cannot write one third. You get the closest available value.

Two rules follow, and they hold in every language:

- Never compare decimals with `==`.
- Never store money in a float. Use whole pence.

## Sized integers wrap round

Need an exact width? Go names it: `int8`, `int16`, `int32`, `int64`, and `uint8` to
`uint64` for unsigned. Go past the edge and the value wraps.

```go main.go
package main

import "fmt"

func main() {
	var small int8 = 127
	small++
	fmt.Println(small)

	var u uint8 = 0
	u--
	fmt.Println(u)
}
```

```output
-128
255
```

`int8` holds −128 to 127, so one past the top is the bottom. There is no overflow
error — just arithmetic that is correct for the width you asked for.

Plain `int` is 64 bits on any machine you are likely to use. Stick with it.

Two names worth knowing: `byte` means `uint8`, and `rune` means `int32` holding one
Unicode character.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Dividing two integers and expecting a decimal | The remainder is discarded | `float64(total) / float64(count)` |
| Converting too late | `float64(total / count)` truncates first | Convert each operand |
| Comparing decimals with `==` | `a + b == 0.3` is false | Compare against a small tolerance |
| A float for money | The errors add up and the invoice is a penny out | Whole cents in an `int64` |
| Mixing `int` and `int64` in one expression | Different types, even at the same width | An explicit conversion |

## Practice

```go main.go
package main

import "fmt"

func main() {
	total := 10
	count := 4
	fmt.Println(total / count)
}
```

<details><summary>What is printed, and how do you get 2.5?</summary>

`2`. Both are `int`, so the remainder is discarded. Convert first:
`float64(total) / float64(count)`. Writing `float64(total / count)` is too late —
the truncation already happened, and you get `2`.

</details>

```go main.go
package main

import "fmt"

func main() {
	const x = 0.1
	const y = 0.2
	fmt.Println(x + y)
}
```

<details><summary>Does this print 0.3 or 0.30000000000000004?</summary>

`0.3`. Both are constants, so the compiler adds them exactly and converts once at
the end. Writing `var x float64 = 0.1` instead gives the other answer, because each
variable would hold an inexact value before the addition.

</details>

:::keypoints
- Every type has a **zero value**, and a declared variable always has it.
- Integer division discards the remainder — convert before you divide.
- Go never converts between numeric types implicitly, not even same-width ones.
- Sized integers wrap round silently on overflow.
- Never use a float for money.
:::
