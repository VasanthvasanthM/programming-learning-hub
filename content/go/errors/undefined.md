---
title: "Go error: undefined: x"
description: Why the compiler cannot find a name — a typo, a missing import, a lower-case name from another package, or a scope you have already left.
kind: error
track: go
slug: undefined
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: The compiler found no declaration for that name in any visible scope. It is a typo, a package you did not import, a name from another package that starts with a lower-case letter, or a variable declared inside a block you have already left.
related:
  - imported-and-not-used
  - non-declaration-statement
faq:
  - question: Why does this stop the whole build when other lines are fine?
    answer: Because Go resolves every name before producing an executable, so there is no partial run. Nothing in the program executes, which is different from Python reaching the line first.
  - question: I imported the package — why is it still undefined?
    answer: Most likely the name starts with a lower-case letter, which makes it private to that package. Only capitalised names are visible to importers.
  - question: Why is my variable undefined after an if block?
    answer: Because a variable declared with := inside a block vanishes at the closing brace. Declare it before the block if you need it afterwards.
  - question: Does declaration order within a package matter?
    answer: No. A function can call another declared below it, or in another file of the same package. Order only matters for local variables inside a function.
---

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("this line would run")
	fmt.Println(undefinedName)
}
```

```output
# command-line-arguments
./main.go:7:14: undefined: undefinedName
```

Note what is **not** in that output: the first line never printed. Go resolves every
name before producing an executable, so nothing ran at all.

## Cause 1 · a typo

The common case, and the compiler gives you the line and column.

```go main.go
package main

import "fmt"

func main() {
	userName := "Ada"
	fmt.Println(userName)
}
```

```output
Ada
```

Go is case-sensitive, so `username`, `userName` and `UserName` are three different
names. The last one would also be exported, which matters in the next cause.

## Cause 2 · the name is unexported

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	fmt.Println(strings.ToUpper("ok"))
}
```

```output
OK
```

`strings.ToUpper` works because it is capitalised. `strings.toUpper` would be
`undefined: strings.toUpper` — not because it does not exist, but because a
lower-case name is private to its own package and importers cannot see it.

If a function you found in a package's source will not resolve, check its first
letter before anything else.

## Cause 3 · you left the scope

```go main.go
package main

import "fmt"

func main() {
	var result string

	if true {
		result = "set inside the block"
	}

	fmt.Println(result)
}
```

```output
set inside the block
```

Had that been `result := "set inside the block"`, the variable would belong to the
`if` and be gone at the closing brace — giving `undefined: result` on the
`fmt.Println`.

The same applies to a loop variable after its loop, and to anything declared in an
`if` init statement.

:::warning
Using `:=` inside a block makes a **new** variable scoped to that block. Declare it
before the block, and assign with `=` inside, when you need it afterwards.
:::

## Cause 4 · a missing import

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, _ := strconv.Atoi("42")
	fmt.Println(n * 2)
}
```

```output
84
```

Without the `strconv` import this is `undefined: strconv`. The message names the
*package*, not the function, which is the tell — `undefined: strconv.Atoi` would mean
the package is imported and the function is wrong.

| Message | Means |
|---|---|
| `undefined: strconv` | the package is not imported |
| `undefined: strconv.Atio` | imported, but no such function — a typo |
| `undefined: strconv.parseInt` | imported, but the name is unexported |

## Cause 5 · a method on the wrong type

```go main.go
package main

import "fmt"

type Celsius float64

func (c Celsius) Fahrenheit() float64 {
	return float64(c)*9/5 + 32
}

func main() {
	var c Celsius = 100
	fmt.Println(c.Fahrenheit())

	var plain float64 = 100
	fmt.Println(plain*9/5 + 32)
}
```

```output
212
212
```

`c.Fahrenheit()` works and `plain.Fahrenheit()` would be
`plain.Fahrenheit undefined (type float64 has no field or method Fahrenheit)`.

The method belongs to `Celsius`, and `float64` is a different type even though
`Celsius` is defined from it.

## Order does not matter

```go main.go
package main

import "fmt"

func main() {
	fmt.Println(double(21))
}

func double(n int) int {
	return n * 2
}
```

```output
42
```

`main` calls a function declared below it, and across files in the same package the
same is true. If a name in your own package is undefined, it is a spelling or a
package boundary — never the order.
