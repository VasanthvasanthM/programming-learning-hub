---
title: "Go error: non-declaration statement outside function body"
description: What can and cannot appear at the top level of a Go file, why := is rejected there, and the misplaced brace that produces the same message.
kind: error
track: go
slug: non-declaration-statement
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You put a statement where only declarations are allowed. At the top level of a file Go accepts var, const, type, func and import — nothing else. Usually it is a short declaration with := outside a function, or a brace closing a function too early.
related:
  - no-new-variables
  - undefined
faq:
  - question: Why is := not allowed at package level?
    answer: Because it is a statement, and only declarations live at the top level. Package variables are initialised in dependency order rather than top to bottom, so there is no place for a statement to execute.
  - question: What can I put at the top level?
    answer: package, import, var, const, type and func. Any work that needs to happen before main belongs in an init function or in a package variable's initialiser.
  - question: Why does the error point at a line that looks fine?
    answer: Because an extra closing brace ended the previous function early, so everything after it is suddenly at the top level. Look upwards from the reported line for the mismatched brace.
  - question: Can I call a function at package level?
    answer: Only as part of a declaration, as in var x = compute(). A bare compute() is a statement and is rejected.
---

```go main.go
package main

count := 5

func main() {
	_ = count
}
```

```output
# command-line-arguments
./main.go:3:1: syntax error: non-declaration statement outside function body
```

`:=` is a **statement**, and only declarations are allowed at the top level of a file.

## The fix

```go main.go
package main

import "fmt"

var count = 5

const limit = 10

type ID int

func main() {
	fmt.Println(count, limit, ID(1))
}
```

```output
5 10 1
```

`var` is a declaration and works at the top level. Note it still infers the type —
`var count = 5` needs no `int`, so the only real change from `:=` is the keyword.

| At the top level | Allowed |
|---|---|
| `package`, `import` | yes |
| `var`, `const`, `type`, `func` | yes |
| `x := 5` | **no** |
| `x = 5` | **no** |
| `fmt.Println(...)` | **no** |
| `if`, `for`, `switch` | **no** |

## Cause 1 · := outside a function

Above. The giveaway is that the line number points at the start of your declaration
and the message mentions a *function body* you did not think you were outside of.

## Cause 2 · a brace that closed too early

This is the harder one, because the reported line is innocent:

```go main.go
package main

import "fmt"

func setup() string {
	message := "ready"
	return message
}

func main() {
	fmt.Println(setup())
}
```

```output
ready
```

Now imagine a stray `}` after `message := "ready"`. The `return` would then be at the
top level, and Go reports `non-declaration statement outside function body` **on the
return**, several lines below the real mistake.

:::tip
When the reported line looks correct, the fault is a brace **above** it. Run `gofmt`
— on a file with unbalanced braces it fails and names the position, and on a valid
file the indentation immediately shows which function a line really belongs to.
:::

## Cause 3 · work that needs to happen before main

```go main.go
package main

import "fmt"

var config = load()

func load() map[string]string {
	fmt.Println("1. package variable initialiser")
	return map[string]string{"env": "dev"}
}

func init() {
	fmt.Println("2. init")
}

func main() {
	fmt.Println("3. main, config has", len(config), "entry")
}
```

```output
1. package variable initialiser
2. init
3. main, config has 1 entry
```

A function **call** is a statement and cannot stand alone at the top level — but it is
fine as part of a declaration, which is what `var config = load()` is.

For anything more involved, use `init`. The order is fixed: package variables first,
then every `init`, then `main`.

Keep both sparing. Code that runs before `main` runs before anything can configure it
or handle its errors.

## Cause 4 · a type declared inside the wrong braces

```go main.go
package main

import "fmt"

type Point struct {
	X, Y int
}

func main() {
	type Local struct {
		Z int
	}

	fmt.Println(Point{1, 2}, Local{3})
}
```

```output
{1 2} {3}
```

Both work. A `type` declaration is legal at the top level **and** inside a function —
a local type is scoped to that function, which is occasionally useful for a one-off
struct.

That is why `type` never produces this error, while `x := 5` always does.
