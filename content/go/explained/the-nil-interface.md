---
title: Why a nil pointer in an interface is not nil
description: An interface holds a type and a value, and is only nil when both are. This is why a function returning a nil pointer as an error makes err != nil true.
kind: concept
track: go
slug: the-nil-interface
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: An interface value is a pair — a dynamic type and a value. It equals nil only when both halves are empty. Storing a nil pointer fills in the type half, so the interface is not nil even though the pointer inside it is.
related:
  - nil-pointer-dereference
  - errors-are-values
faq:
  - question: How do I avoid this in practice?
    answer: Never declare a variable of a concrete error type and return it. Return a literal nil for success and a constructed error for failure, so the type half is never filled in by accident.
  - question: Does go vet catch it?
    answer: Not in the default set. The nilness analyser in golang.org/x/tools finds some cases, and staticcheck reports the common return-a-typed-nil shape as SA4023.
  - question: Can I test for it?
    answer: Only with reflection — reflect.ValueOf(err).IsNil() after checking the kind. That is a sign the design is wrong rather than a fix to reach for.
  - question: Does this affect interfaces other than error?
    answer: Yes, every interface. error is where it bites most because the nil check is so routine, but any interface holding a typed nil behaves the same way.
---

An interface value is **two words**: a dynamic type, and a value of that type. It
equals `nil` only when **both** are empty.

## The demonstration

```go main.go
package main

import "fmt"

type MyError struct{ Msg string }

func (e *MyError) Error() string { return e.Msg }

func main() {
	var pointer *MyError
	var iface error = pointer

	fmt.Println("pointer == nil:", pointer == nil)
	fmt.Println("iface   == nil:", iface == nil)
	fmt.Printf("iface holds type %T\n", iface)
}
```

```output
pointer == nil: true
iface   == nil: false
iface holds type *main.MyError
```

The pointer is nil. The interface holding it is not.

Assigning `pointer` to `iface` filled in the **type** half with `*main.MyError`, and
an interface with a type is not an empty interface — whatever its value half contains.

## Where it bites

```go main.go
package main

import "fmt"

type MyError struct{ Msg string }

func (e *MyError) Error() string { return e.Msg }

func broken(fail bool) error {
	var e *MyError
	if fail {
		e = &MyError{Msg: "it failed"}
	}
	return e
}

func main() {
	err := broken(false)

	if err != nil {
		fmt.Println("reported a failure that did not happen:", err)
	} else {
		fmt.Println("no failure")
	}
}
```

```output
reported a failure that did not happen: <nil>
```

Read the output. `broken(false)` did not fail, and the caller's `err != nil` was
**true** — so it reported an error whose message prints as `<nil>`.

That `<nil>` in a log, next to an error check that fired, is the signature of this bug.

## The fix

```go main.go
package main

import "fmt"

type MyError struct{ Msg string }

func (e *MyError) Error() string { return e.Msg }

func fixed(fail bool) error {
	if fail {
		return &MyError{Msg: "it failed"}
	}
	return nil
}

func main() {
	fmt.Println("success case is nil:", fixed(false) == nil)
	fmt.Println("failure case:       ", fixed(true))
}
```

```output
success case is nil: true
failure case:        it failed
```

Return a **literal `nil`**, never a variable of a concrete error type. Then the type
half is never filled in and the interface is genuinely empty.

:::warning
The rule: do not declare `var e *MyError` and return it. Construct the error at the
point of failure and `return nil` everywhere else.
:::

## Why an interface is two words

```go main.go
package main

import "fmt"

type Shape interface{ Area() float64 }

type Circle struct{ R float64 }

func (c Circle) Area() float64 { return 3.14159 * c.R * c.R }

func main() {
	var s Shape
	fmt.Println("empty interface is nil:", s == nil)
	fmt.Printf("its type is %T\n", s)

	s = Circle{R: 1}
	fmt.Println("after assignment, nil:", s == nil)
	fmt.Printf("its type is %T\n", s)
}
```

```output
empty interface is nil: true
its type is <nil>
after assignment, nil: false
its type is main.Circle
```

An interface needs both halves to do its job. The **type** is how a method call is
dispatched — `s.Area()` has to know which `Area` to run. The **value** is the receiver
to run it on.

The four lines show both halves changing together. An unassigned `Shape` has no type
(`%T` prints `<nil>`) and equals nil. After the assignment it reports `main.Circle`
and no longer equals nil.

The bug at the top of this page is what happens when only the **type** half gets
filled in.

## Two interfaces holding different nils are not equal

```go main.go
package main

import "fmt"

type A struct{}
type B struct{}

func (*A) String() string { return "a" }
func (*B) String() string { return "b" }

func main() {
	var pa *A
	var pb *B

	var i1 fmt.Stringer = pa
	var i2 fmt.Stringer = pb

	fmt.Println("both pointers nil:", pa == nil, pb == nil)
	fmt.Println("interfaces equal: ", i1 == i2)
}
```

```output
both pointers nil: true true
interfaces equal:  false
```

Both values are nil and the interfaces are different, because interface equality
compares **type and value**. The types differ, so they are not equal.

## The summary

| Expression | Type half | Value half | `== nil` |
|---|---|---|---|
| `var e error` | empty | empty | **true** |
| `return nil` | empty | empty | **true** |
| `var p *T; return p` | `*T` | nil | **false** |
| `return &T{}` | `*T` | set | false |

Only the first two are what a successful function should return.
