---
title: "Go panic: invalid memory address or nil pointer dereference"
description: Why a nil pointer crashes when you reach through it, the four places nil comes from, and the typed-nil trap where a nil value is not a nil interface.
kind: error
track: go
slug: nil-pointer-dereference
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You reached through a pointer that was nil — a field, a method with a pointer receiver, or a star dereference. The pointer came from an unassigned variable, a function that returned nil on failure, or a struct field nobody set. Check it before using it.
related:
  - nil-map-assignment
  - index-out-of-range
  - interface-conversion
faq:
  - question: Why can I call some methods on a nil pointer without crashing?
    answer: Because a method with a pointer receiver only crashes if it actually reads a field. A method that ignores its receiver runs fine on nil, which is how some types offer usable nil values.
  - question: Why does my error check not catch it, when the value is nil?
    answer: Most likely the typed-nil trap. A nil pointer stored in an interface makes the interface non-nil, so err != nil is true even though the underlying pointer is nil.
  - question: Is there a compile-time check for this?
    answer: No. Go has no non-nullable pointer type, so the compiler cannot prove a pointer is set. Static analysis tools such as nilaway catch some cases.
  - question: What is the difference from a nil map panic?
    answer: A nil map only panics on assignment, and reading it is safe. A nil pointer panics as soon as you read a field through it.
---

```go main.go
package main

import "fmt"

type user struct{ Name string }

func find(id int) *user {
	return nil
}

func main() {
	u := find(7)
	fmt.Println("is it nil:", u == nil)
	fmt.Println(u.Name)
}
```

This page quotes the panic rather than capturing it, and the reason is worth knowing
before you search for your own:

```text
is it nil: true
panic: runtime error: invalid memory address or nil pointer dereference
[signal 0xc0000005 code=0x0 addr=0x0 pc=0x...]
```

:::warning
The `[signal ...]` line **differs by operating system**. Windows reports the access
violation code `0xc0000005`; Linux and macOS report
`[signal SIGSEGV: segmentation violation ...]`. Both mean the same thing, so match on
the first line and ignore the second.
:::

Note the line before the crash printed `true`. The nil was detected and then used
anyway — which is the shape of almost every occurrence.

## Cause 1 · a function returned nil on failure

```go main.go
package main

import (
	"errors"
	"fmt"
)

type user struct{ Name string }

func findSafe(id int) (*user, error) {
	if id != 1 {
		return nil, errors.New("no such user")
	}
	return &user{Name: "Ada"}, nil
}

func main() {
	u, err := findSafe(7)
	if err != nil {
		fmt.Println("handled:", err)
		return
	}
	fmt.Println(u.Name)
}
```

```output
handled: no such user
```

The fix is not a nil check bolted on afterwards — it is **returning an error** so the
caller cannot reasonably continue. A function returning a bare `*user` gives the
caller no signal at all.

## Cause 2 · an unassigned pointer variable

```go main.go
package main

import "fmt"

type config struct{ Path string }

func main() {
	var c *config
	fmt.Println(c == nil)

	if c != nil {
		fmt.Println(c.Path)
	} else {
		fmt.Println("no config set")
	}
}
```

```output
true
no config set
```

`var c *config` is `nil`, not a `config`. Compare with `c := &config{}`, which
allocates one.

## Cause 3 · a pointer field nobody set

```go main.go
package main

import "fmt"

type address struct{ City string }
type person struct {
	Name    string
	Address *address
}

func main() {
	p := person{Name: "Ada"}

	fmt.Printf("%+v\n", p)
	fmt.Println("address is nil:", p.Address == nil)

	city := "unknown"
	if p.Address != nil {
		city = p.Address.City
	}
	fmt.Println(city)
}
```

```output
{Name:Ada Address:<nil>}
address is nil: true
unknown
```

A struct literal fills every unmentioned field with its zero value, and the zero value
of a pointer is `nil`. `%+v` prints it as `<nil>`, which is the quickest way to spot
one while debugging.

## Cause 4 · the typed-nil trap

This one defeats the obvious check, and it is the most expensive version:

```go main.go
package main

import "fmt"

type MyError struct{ Msg string }

func (e *MyError) Error() string { return e.Msg }

func mightFail(fail bool) error {
	var e *MyError
	if fail {
		e = &MyError{Msg: "it failed"}
	}
	return e
}

func main() {
	err := mightFail(false)

	fmt.Println("err == nil:", err == nil)
	fmt.Println("the pointer inside was nil, but the interface is not")
}
```

```output
err == nil: false
the pointer inside was nil, but the interface is not
```

Read that first line again. `mightFail(false)` returned a **nil `*MyError`**, and
`err == nil` is `false`.

An interface value holds two things: a type and a value. Returning a nil `*MyError`
gives an interface whose *type* is `*MyError` and whose *value* is nil — and an
interface is only `nil` when **both** halves are.

The fix is never to return a typed nil as an error:

```go main.go
package main

import "fmt"

type MyError struct{ Msg string }

func (e *MyError) Error() string { return e.Msg }

func mightFail(fail bool) error {
	if fail {
		return &MyError{Msg: "it failed"}
	}
	return nil
}

func main() {
	fmt.Println("no failure:", mightFail(false) == nil)
	fmt.Println("failure:    ", mightFail(true))
}
```

```output
no failure: true
failure:     it failed
```

Return a literal `nil`, not a nil-valued variable of a concrete type.

## Where nil comes from

| Source | Zero value |
|---|---|
| `var p *T` | nil pointer |
| An unset pointer field in a struct | nil |
| A function returning `nil` on failure | nil |
| A failed type assertion with `, ok` | nil |
| `map[k]` where the value type is a pointer | nil |

All five are the same hazard: a value that looks present and is not.
