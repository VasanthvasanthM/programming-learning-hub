---
title: Go operators
description: Arithmetic, comparison, logical and bitwise operators in Go, plus the three things Go deliberately leaves out — a ternary, a power operator and ++ as an expression.
kind: lesson
track: go
block: A · Getting started
order: 6
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go has the usual arithmetic, comparison and logical operators, and + also joins strings. It has no ternary operator, no power operator, and ++ is a statement on its own line rather than something you can use inside an expression.
faq:
  - question: Where is the ternary operator?
    answer: Go does not have one, on the grounds that a short if-else is easier to read and nested ternaries are not. Write the four-line if-else, or a small helper function if you need it in an expression.
  - question: How do I raise a number to a power?
    answer: With math.Pow, which takes and returns float64. There is no ** operator. For small whole-number powers, multiplying is clearer and faster.
  - question: Why can I not write x := i++?
    answer: Because ++ is a statement in Go, not an expression, so it produces no value to assign. Put i++ on its own line. This removes a whole family of bugs about whether the increment happens before or after the read.
  - question: What does &^ do?
    answer: AND NOT, which clears bits. a &^ b leaves the bits of a that are not set in b, so it is the usual way to turn specific flags off without writing a & ^b.
---

Go's operators hold few surprises. What is interesting is the three it leaves out.

**The three Go leaves out**

| Missing | Instead |
| --- | --- |
| A ternary (`?:`) | An `if` |
| `++` as an expression | `i++` is a **statement** of its own |
| Operator overloading | Methods |

| Operator | Note |
| --- | --- |
| `/` | Integer division when both sides are whole |
| `%` | Remainder; keeps the sign of the left side |
| `&&` / `\|\|` | Short-circuit |
| `^` | XOR between two values, **NOT** in front of one |
| `&^` | And-not — clear bits |

## Arithmetic

```go main.go
package main

import "fmt"

func main() {
	a, b := 17, 5
	fmt.Println(a+b, a-b, a*b, a/b, a%b)
}
```

```output
22 12 85 3 2
```

`a/b` is `3` because both are integers, and `a%b` gives the remainder `2`. Lesson 4
covers that in full.

`+` also joins strings:

```go main.go
package main

import "fmt"

func main() {
	s := "go" + "lang"
	fmt.Println(s, len(s))
}
```

```output
golang 6
```

## Comparison and logic

```go main.go
package main

import "fmt"

func main() {
	a, b := 17, 5
	fmt.Println(a > b, a == b, a != b)
	fmt.Println(true && false, true || false, !true)
}
```

```output
true false true
false true false
```

The comparison set is `==  !=  <  <=  >  >=`, and the logical set is `&&  ||  !`.

`&&` and `||` **short-circuit**: if the left side settles the answer, the right side
is never evaluated. That is what makes `if p != nil && p.Name != ""` safe.

## Bitwise

```go main.go
package main

import "fmt"

func main() {
	fmt.Println(6&3, 6|3, 6^3, 6<<1, 6>>1, 6&^3)
}
```

```output
2 7 5 12 3 4
```

| Operator | Name | On 6 and 3 |
|---|---|---|
| `&` | AND | `2` |
| `\|` | OR | `7` |
| `^` | XOR | `5` |
| `<<` | shift left | `12` |
| `>>` | shift right | `3` |
| `&^` | AND NOT | `4` |

`&^` is the one that is unusual. `a &^ b` keeps the bits of `a` that are **not**
set in `b`, so it is how you switch flags off. Note that `^` is XOR between two
values but NOT in front of one.

## The three Go leaves out

**No ternary.** There is no `cond ? a : b`. Write the `if`:

```go main.go
package main

import "fmt"

func main() {
	n := 7

	label := "even"
	if n%2 != 0 {
		label = "odd"
	}

	fmt.Println(label)
}
```

```output
odd
```

**No power operator.** No `**`. Use `math.Pow`, or just multiply.

**`++` is a statement, not an expression.**

```go main.go
package main

import "fmt"

func main() {
	i := 0
	fmt.Println(i++)
}
```

```output
# command-line-arguments
./main.go:7:15: syntax error: unexpected ++ in argument list; possibly missing comma or )
```

`i++` goes on its own line. There is also no `++i` — only the postfix form exists,
and since it is never part of an expression, the difference would mean nothing.

## Why it works

All three omissions come from the same decision: Go removes features whose main
cost is being hard to read later.

- A nested ternary is genuinely hard to read, and the `if` version is four lines
  that anyone can follow.
- `i++` as an expression is where `a[i++] = i++` comes from — code whose meaning
  depends on evaluation-order rules nobody remembers. Making it a statement deletes
  that whole category.

There is one more rule worth knowing early: **Go will not mix types in arithmetic.**
An `int` and a `float64` cannot be added, even though both are numbers, and the
error names the types rather than converting silently. Lesson 8 covers conversions.

Precedence is also simpler than in C — Go has five levels rather than fifteen.
`&&` binds tighter than `||`, and the arithmetic you would expect to bind tightest
does. When in doubt, use brackets; `gofmt` will keep them.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Looking for a ternary | It does not exist | An `if` |
| `x := i++` | Syntax error — `++` yields no value | `i++` on its own line |
| `^` in front of one value | That is bitwise NOT, not XOR | XOR needs two operands |
| Mixing `int` and `float64` | `invalid operation: mismatched types` | Convert one side |
| Assuming `&&` evaluates both sides | It short-circuits | A call on the right may never happen |

## Practice

```go main.go
package main

import "fmt"

func main() {
	fmt.Println(10/3, 10%3, 10.0/3)
}
```

<details><summary>What is printed?</summary>

`3 1 3.3333333333333335`. The first is integer division, the second the remainder.
The third has a decimal on one side, so the whole thing is floating point — and the
trailing `5` is the usual `float64` rounding, not a mistake.

</details>

```go main.go
package main

import "fmt"

func main() {
	flags := 6
	fmt.Println(flags &^ 2)
}
```

<details><summary>What does this do?</summary>

Prints `4`. `6` is binary `110` and `2` is `010`, so AND NOT clears the middle bit
and leaves `100`, which is `4`. This is the normal way to turn a specific flag off.

</details>

:::keypoints
- No ternary, no operator overloading, and `++` is a statement not an expression.
- Integer division discards the remainder.
- Go never mixes numeric types — convert explicitly, even between same-width types.
- `^` is XOR between two values and NOT in front of one.
- `&&` and `||` short-circuit, so the right side may never run.
:::
