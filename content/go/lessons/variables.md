---
title: Variables in Go
description: The two ways to declare a variable in Go, what a zero value is, and why leaving a variable unused stops the build rather than passing quietly.
kind: lesson
track: go
block: A · Getting started
order: 3
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Use name := value inside a function, which works out the type for you, and var name type when you want the zero value or are outside a function. Every variable you declare must be used, or the program does not compile.
faq:
  - question: When should I use var instead of :=?
    answer: Use var when you want the zero value, when you need a type that inference would get wrong, and outside a function where := is not allowed at all. Inside a function with a value to assign, := is the convention.
  - question: What is a zero value?
    answer: What a variable holds when you declare it without one — 0 for numbers, false for bool, "" for string, nil for pointers, slices and maps. Go has no undefined, so a declared variable is always safe to read.
  - question: Why does an unused variable stop the build?
    answer: Because it usually means a leftover line or a misspelled name on the line meant to use it. Go makes it an error rather than a warning on the grounds that warnings get ignored. Use _ when discarding is deliberate.
  - question: Can I redeclare a variable with :=?
    answer: Only if at least one name on the left is new, and only in the same scope. That is what lets you write result, err := f() and then value, err := g() without the repeated err being a problem.
---

Go has two ways to make a variable. Which you use depends on where you are and
whether you have a value to put in it.

:::syntax
```go main.go
var count int = 3     // full form
var count = 3         // type inferred
count := 3            // short form — inside a function ONLY
var count int         // zero value: 0
```
:::

:::warning
An unused variable is a **compile error**, not a warning. It is the most common
first error in Go.
:::

## The short form

Inside a function, `:=` declares and assigns at once, working out the type from the
value:

```go main.go
package main

import "fmt"

func main() {
	name := "Ada"
	age := 36
	height := 1.68
	active := true

	fmt.Println(name, age, height, active)
}
```

```output
Ada 36 1.68 true
```

No types written, yet each one is fixed for good. `age` is an `int` — assigning
`"forty"` to it later is a compile error, not a surprise at runtime.

## The long form, and zero values

`var` names the type. Leave out the value and you get that type's **zero value**:

```go main.go
package main

import "fmt"

func main() {
	var count int
	var label string
	var ready bool
	var ratio float64

	fmt.Println(count, ratio, ready)
	fmt.Printf("label is %q, %d characters\n", label, len(label))
}
```

```output
0 0 false
label is "", 0 characters
```

There is no `undefined` in Go. A declared variable always holds something usable,
so `count + 1` works right away and `len(label)` is `0` rather than a crash.

## An unused variable breaks the build

This is the rule that surprises everyone arriving from another language:

```go main.go
package main

import "fmt"

func main() {
	total := 10
	subtotal := 4
	fmt.Println(total)
}
```

```output
# command-line-arguments
./main.go:7:2: declared and not used: subtotal
```

Not a warning. The build fails and there is no executable.

Want to throw a value away on purpose? Say so with `_`, the **blank identifier**:

```go main.go
package main

import "fmt"

func main() {
	_, remainder := 17/5, 17%5
	fmt.Println(remainder)
}
```

```output
2
```

`_` is not a variable. You cannot read it back, and it is exempt from the rule
because writing it says plainly that you do not want the value.

## Why it works

`:=` is not dynamic typing with a shorter spelling. `name := "Ada"` and
`var name string = "Ada"` produce exactly the same thing — the type is worked out
once, then enforced everywhere.

Where the two forms actually differ:

- `:=` only works **inside** a function. Outside one, use `var`.
- `var` alone gives the zero value. `:=` always needs a value, or there is nothing
  to infer from.
- `var` can state a type the value would not imply. `x := 3` is an `int`;
  `var x float64 = 3` is a decimal.

As for the unused-variable rule, Go's reasoning is that an unused variable is
nearly always a symptom — a line you meant to delete, or a name misspelled on the
line that was supposed to read it. Both are bugs, and both are invisible in a
language that only warns.

## Several at once, and constants

```go main.go
package main

import "fmt"

const Pi = 3.14159

func main() {
	var (
		host = "localhost"
		port = 8080
	)

	x, y := 3, 4

	fmt.Println(host, port, x, y, Pi)
}
```

```output
localhost 8080 3 4 3.14159
```

A `const` is fixed at compile time. Unlike a variable, **an unused constant is
fine** — they are often declared as a set where any one path uses only some.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| An unused variable | `declared and not used` | Delete it, or use `_` |
| `:=` outside a function | `non-declaration statement outside function body` | Use `var` at package level |
| Expecting `:=` to reassign | `no new variables on left side of :=` | Plain `=` reassigns |
| Shadowing inside an `if` or loop | A new variable hides the outer one, silently | Use `=` when you mean to assign |
| Reading a zero value as "missing" | A zero `int` is a real quantity | A pointer, or a separate flag |

## Practice

```go main.go
package main

import "fmt"

func main() {
	var a int
	b := a
	fmt.Println(a, b)
}
```

<details><summary>What is printed?</summary>

`0 0`. `var a int` gives the zero value and `b := a` copies it. Both are used, so it
compiles. Declaring `a` and never reading it would have failed the build.

</details>

```go main.go
package main

import "fmt"

func main() {
	count := 1
	count := 2
	fmt.Println(count)
}
```

<details><summary>Why does this not compile?</summary>

`no new variables on left side of :=`. The second line declares `count` again in the
same scope. To change it, write `count = 2` with one equals sign.

</details>

:::keypoints
- `:=` declares and infers, and works only inside a function.
- Every declared variable has a zero value — there is no "undefined".
- An unused variable breaks the build, by design.
- `:=` in an inner block **shadows** rather than assigns, and nothing warns you.
- A zero value is indistinguishable from "not set" — use a pointer when that matters.
:::
