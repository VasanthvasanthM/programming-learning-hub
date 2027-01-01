---
title: "Go error: cannot use x as T value"
description: Why Go rejects an argument, a return or an assignment of the wrong type, and how to read the message's two halves to find which one it is.
kind: error
track: go
slug: cannot-use-as-value
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You gave something of one type where another was required — as an argument, a return value, or an assignment. The message names what you passed, its type, and what was wanted, so the fix is a conversion or the right value.
related:
  - mismatched-types
  - too-many-arguments
  - cannot-call-pointer-method
faq:
  - question: How is this different from "mismatched types"?
    answer: Mismatched types is two operands of one expression disagreeing with each other. This one is a single value disagreeing with a declared type — a parameter, a return, a field or a variable.
  - question: Why does an untyped constant sometimes work and sometimes not?
    answer: An untyped constant adapts to the type it is used as, but only if it fits. 42 works as a float64, and 3.9 does not work as an int because it would lose information.
  - question: Does implementing an interface need a declaration?
    answer: No. A type satisfies an interface by having the methods. This error on an interface means a method is missing or its signature differs, and the compiler says which.
  - question: Why will my pointer not satisfy the interface?
    answer: Usually the reverse — a value will not, where the pointer would. Methods with pointer receivers are only in the pointer's method set, so pass &v rather than v.
---

```go main.go
package main

import "fmt"

func greet(name string) string {
	return "hello " + name
}

func main() {
	fmt.Println(greet(42))
}
```

```output
# command-line-arguments
./main.go:10:20: cannot use 42 (untyped int constant) as string value in argument to greet
```

The message has three parts, and all three are useful:

- **`42 (untyped int constant)`** — what you passed, and its type.
- **`as string value`** — what was wanted.
- **`in argument to greet`** — where, so you know it is a call and not a return.

## Cause 1 · the wrong argument type

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func greet(name string) string {
	return "hello " + name
}

func main() {
	fmt.Println(greet("Ada"))
	fmt.Println(greet(strconv.Itoa(42)))
}
```

```output
hello Ada
hello 42
```

A number is not a string, and Go will not format it for you. `strconv.Itoa` turns one
into the other — not `string(42)`, which gives a character.

## Cause 2 · the wrong return type

```go main.go
package main

import "fmt"

func count() int {
	return 3
}

func label() string {
	return fmt.Sprint(count())
}

func main() {
	fmt.Println(label() + " items")
}
```

```output
3 items
```

Returning `count()` directly from `label` would be
`cannot use count() (value of type int) as string value in return statement`. The
`in return statement` ending is how you tell this case from an argument.

| Message ends with | The mismatch is in |
|---|---|
| `in argument to f` | a call |
| `in return statement` | a return |
| `in assignment` | `=` or `:=` |
| `in struct literal` | a field value |
| `in map literal` | a key or value |

## Cause 3 · a named type where its underlying type was wanted

```go main.go
package main

import "fmt"

type UserID int

func describe(n int) string {
	return fmt.Sprintf("number %d", n)
}

func main() {
	var id UserID = 7

	fmt.Println(describe(int(id)))
	fmt.Println(id)
}
```

```output
number 7
7
```

`describe(id)` fails with `cannot use id (variable of type UserID) as int value`, even
though `UserID` is an `int` underneath. That refusal is why you declared the type —
convert explicitly at the boundary.

## Cause 4 · a missing interface method

```go main.go
package main

import "fmt"

type Speaker interface {
	Speak() string
}

type Dog struct{ Name string }

func (d Dog) Speak() string { return d.Name + " barks" }

type Rock struct{}

func main() {
	var s Speaker = Dog{Name: "Rex"}
	fmt.Println(s.Speak())

	_ = Rock{}
	fmt.Println("Rock has no Speak method, so it cannot be a Speaker")
}
```

```output
Rex barks
Rock has no Speak method, so it cannot be a Speaker
```

`var s Speaker = Rock{}` gives
`cannot use Rock{} (value of type Rock) as Speaker value: Rock does not implement Speaker (missing method Speak)`.

The part after the colon is the actual diagnosis, and it names the missing method.

## Cause 5 · a value where the pointer implements the interface

```go main.go
package main

import "fmt"

type Counter interface {
	Increment()
}

type counter struct{ n int }

func (c *counter) Increment() { c.n++ }

func main() {
	var c Counter = &counter{}
	c.Increment()

	fmt.Println("the POINTER satisfies Counter; the value does not")
}
```

```output
the POINTER satisfies Counter; the value does not
```

`var c Counter = counter{}` fails with a telling addition:
`counter does not implement Counter (method Increment has pointer receiver)`.

The method exists. It is only in `*counter`'s method set, because its receiver is a
pointer — so pass `&counter{}`. That last clause, *has pointer receiver*, is the
compiler telling you exactly which fix you need.
