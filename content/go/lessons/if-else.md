---
title: if, else if and else in Go
description: How Go writes conditions without brackets, why the braces are compulsory, and the init statement that keeps a variable scoped to the if that uses it.
kind: lesson
track: go
block: B · Control flow
order: 9
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Write if condition followed by braces, with no brackets around the condition. The braces are required even for one line, the condition must be a real boolean, and you can declare a variable in the if itself with if v := f(); v > 0.
faq:
  - question: Why can I not write if (x > 3)?
    answer: You can, but gofmt removes the brackets because they add nothing. Go's grammar does not need them, since the compulsory braces already mark where the condition ends.
  - question: Can I put the if on one line?
    answer: Not without braces. if x > 3 { return } is legal on one line, but gofmt will split it across three. The braces are never optional, which is what stops a whole class of bug.
  - question: Why does if 1 not work?
    answer: Because Go has no truthiness. A condition must be an actual bool, so a number, a string or a nil pointer is not a condition. Compare explicitly, as in if n != 0.
  - question: What is the init statement for?
    answer: It keeps a variable alive only for the if that needs it. if err := do(); err != nil limits err to that block, so it cannot be read or shadowed further down the function.
---

Go's `if` has no brackets round the condition and always has braces round the body.

:::syntax
```go main.go
if condition {
    ...
} else if other {     // else MUST be on the same line as the brace
    ...
}

if v, err := f(); err != nil {   // init statement, scoped to the if
    ...
}
```
:::

| Go requires | Unlike |
| --- | --- |
| A **boolean** condition — no truthiness | Python, JavaScript, C |
| Braces, always | C, Java, JavaScript |
| `else` on the closing brace's line | Almost everything |

## The basic shape

```go main.go
package main

import "fmt"

func main() {
	score := 75

	if score >= 80 {
		fmt.Println("A")
	} else if score >= 70 {
		fmt.Println("B")
	} else {
		fmt.Println("C")
	}
}
```

```output
B
```

Three things to notice:

- No brackets around `score >= 80`. `gofmt` deletes them if you add them.
- The braces are **compulsory**, even for a single line.
- `} else if` and `} else` sit on the same line as the closing brace. That is not
  taste — put `else` on its own line and the code does not compile.

## No truthiness

A condition has to be an actual `bool`:

```go main.go
package main

import "fmt"

func main() {
	n := 0

	if n {
		fmt.Println("non-zero")
	}
}
```

```output
# command-line-arguments
./main.go:8:5: non-boolean condition in if statement
```

There is no "zero is false" and no "empty string is false". Say what you mean:
`if n != 0`, `if s != ""`, `if p != nil`.

## The init statement

You can declare a variable as part of the `if`:

```go main.go
package main

import "fmt"

func main() {
	if length := len("hello"); length > 3 {
		fmt.Println("long:", length)
	}

	words := []string{}
	if count := len(words); count == 0 {
		fmt.Println("empty")
	}
}
```

```output
long: 5
empty
```

`length` exists only inside that `if` and its `else` branches. After the closing
brace it is gone.

This is the normal way to handle errors in Go, and you will see it constantly:

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	if n, err := strconv.Atoi("42"); err == nil {
		fmt.Println("parsed:", n)
	}

	if _, err := strconv.Atoi("abc"); err != nil {
		fmt.Println("failed:", err)
	}
}
```

```output
parsed: 42
failed: strconv.Atoi: parsing "abc": invalid syntax
```

## Why it works

The compulsory braces and the missing brackets come from the same idea: there
should be exactly one way to write this, and it should be impossible to misread.

The braces close the `goto fail` family of bug for good — the one where an `if`
without braces appears to guard two lines and actually guards one. In Go that
cannot be written.

The brackets go because the braces already say where the condition ends. Keeping
both would be redundant, so `gofmt` removes one of them.

The init statement earns its place by **shrinking scope**. Compare:

```
n, err := strconv.Atoi(s)       // err lives for the rest of the function
if err != nil { ... }

if n, err := strconv.Atoi(s); err != nil { ... }   // err lives for 3 lines
```

The second form means `err` cannot be accidentally read later, when it refers to a
call you have forgotten about. In a long function with several failable calls, that
is the difference between code you can follow and code you cannot.

The catch: anything declared in the init statement is **not available after the
`if`**. When you need `n` further down, use the first form.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| `else` on its own line | `syntax error: unexpected else` | It must follow the closing brace |
| Omitting the braces | Does not compile | Always write them |
| A number as a condition | `non-boolean condition in if statement` | Compare it to something |
| Using an init-statement variable after the `if` | Out of scope | Declare it before the `if` |
| `=` instead of `==` | A compile error, not a silent assignment | `==` |

## Practice

```go main.go
package main

import "fmt"

func main() {
	s := ""
	if len(s) == 0 {
		fmt.Println("empty")
	} else {
		fmt.Println("has content")
	}
}
```

<details><summary>Why not just write if s?</summary>

Because Go has no truthiness — a `string` is not a condition, so `if s` is a
compile error. `len(s) == 0` says what you mean, and so does `s == ""`. Both are
common and neither is preferred.

</details>

```go main.go
package main

import "fmt"

func main() {
	if v := 10; v > 5 {
		fmt.Println("big")
	}
	fmt.Println(v)
}
```

<details><summary>Why does this not compile?</summary>

`undefined: v`. The init statement scopes `v` to the `if` and its branches only, so
the `fmt.Println(v)` after the closing brace cannot see it. Declare `v` on its own
line above the `if` if you need it afterwards.

</details>

:::keypoints
- The condition must be a `bool` — Go has no truthiness at all.
- Braces are mandatory, and `else` must sit on the closing brace's line.
- The init statement (`if v, err := f(); err != nil`) scopes the variables to the `if`.
- An assignment is not an expression, so `if x = 5` cannot compile.
:::
