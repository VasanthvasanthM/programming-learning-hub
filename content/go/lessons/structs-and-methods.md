---
title: Structs and methods in Go
description: Go has no classes. A struct groups fields, a method is a function with a receiver, and the two together do everything a class would — without inheritance.
kind: lesson
track: go
block: F · Structs and interfaces
order: 35
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A struct groups named fields under one type. A method is an ordinary function with a receiver written before its name, so it belongs to that type. Together they replace classes, and Go has no inheritance at all.
faq:
  - question: Is a struct the same as a class?
    answer: It holds the data a class would, and methods attach to it, so in practice it fills the same role. What it has not got is inheritance, constructors or a this keyword.
  - question: Where do methods live?
    answer: Anywhere in the same package as the type, not inside the struct's braces. Grouping them under the type is convention, not syntax, and a type's methods can be spread across several files.
  - question: Can I add a method to int or to a type from another package?
    answer: No. A method's receiver must be a named type defined in the same package. Define your own type based on it — type Celsius float64 — and add methods to that.
  - question: What is the receiver called instead of this?
    answer: Whatever you name it, and the convention is one or two letters from the type — c for Counter, srv for Server. Go has no this or self, and naming it that is considered un-idiomatic.
---

Go has no classes. It has **structs**, which hold data, and **methods**, which are
functions attached to a type.

:::syntax
```go
type Point struct {
    X, Y int
}

func (p Point) Distance() float64 { … }    // method on Point
p := Point{X: 3, Y: 4}                     // make one
p.X                                        // read a field
```
:::

## Declaring and making a struct

```go main.go
package main

import "fmt"

type Point struct {
	X int
	Y int
}

type User struct {
	Name  string
	Email string
	Admin bool
}

func main() {
	p := Point{X: 3, Y: 4}
	fmt.Println(p.X, p.Y)

	u := User{Name: "Ada", Email: "ada@example.com"}
	fmt.Printf("%+v\n", u)

	var zero Point
	fmt.Println(zero)
}
```

```output
3 4
{Name:Ada Email:ada@example.com Admin:false}
{0 0}
```

Three things worth noticing:

- **Name the fields** when you build one. `Point{X: 3, Y: 4}` survives someone adding
  a field; `Point{3, 4}` does not.
- **Missing fields get their zero value.** `Admin` is `false` without being mentioned.
- **The zero struct is usable.** `var zero Point` is `{0 0}`, not nil, and you can call
  methods on it.

`X int` and `Y int` can also be written `X, Y int` on one line.

## Adding a method

```go main.go
package main

import (
	"fmt"
	"math"
)

type Point struct {
	X, Y float64
}

func (p Point) DistanceFromOrigin() float64 {
	return math.Sqrt(p.X*p.X + p.Y*p.Y)
}

func (p Point) String() string {
	return fmt.Sprintf("(%g, %g)", p.X, p.Y)
}

func main() {
	p := Point{X: 3, Y: 4}

	fmt.Println(p.DistanceFromOrigin())
	fmt.Println(p)
}
```

```output
5
(3, 4)
```

The `(p Point)` before the name is the **receiver**. It makes this a method on
`Point` rather than a plain function, and `p` is how you reach the fields.

The second method is special by name: anything with a `String() string` method is
used by `fmt` when printing, which is why `fmt.Println(p)` printed `(3, 4)` rather
than `{3 4}`.

:::tip
Name the receiver after its type, one or two letters — `p` for `Point`, `srv` for
`Server`. Go has no `this` or `self`, and using those names marks code as written by
someone new to Go.
:::

## Methods are just functions

```go main.go
package main

import "fmt"

type Counter struct {
	n int
}

func (c Counter) Value() int {
	return c.n
}

func value(c Counter) int {
	return c.n
}

func main() {
	c := Counter{n: 7}

	fmt.Println(c.Value())
	fmt.Println(value(c))
	fmt.Println(Counter.Value(c))
}
```

```output
7
7
7
```

All three are the same call. `Counter.Value(c)` shows what a method really is — a
function whose first argument is written before the name instead of inside the
brackets.

## Structs in structs

```go main.go
package main

import "fmt"

type Address struct {
	City string
}

type Person struct {
	Name    string
	Address Address
}

func main() {
	p := Person{
		Name:    "Ada",
		Address: Address{City: "London"},
	}

	fmt.Println(p.Address.City)
	fmt.Printf("%+v\n", p)
}
```

```output
London
{Name:Ada Address:{City:London}}
```

A named field holding another struct. Lesson 38 covers **embedding**, which is the
same thing with the field name left out, and which behaves very differently.

## Why it works

A struct is a block of memory with named offsets. `Point{3, 4}` is two integers side
by side, and `p.X` is "read at offset zero" — no pointer, no header, no object
overhead.

This is why lesson 22's rule applies to structs: assigning one copies every field,
because the value *is* the fields.

A method is a function with a receiver parameter. The compiler stores it under the
type's name, and `p.Value()` is rewritten to `Value(p)`. That is the whole mechanism,
and it explains two things that surprise people:

- **Methods are not inside the struct.** They are declared separately, anywhere in the
  package, because they are functions with a label.
- **The receiver must be a type from this package.** You cannot add a method to `int`
  or to `time.Time`, because they belong to someone else. Define `type Celsius
  float64` and add methods to that instead.

There is no inheritance here, and there is no plan to add it. What Go offers instead
is **embedding** for reusing fields and methods (lesson 38) and **interfaces** for
substituting one type for another (lesson 40's neighbour). Those two cover what
inheritance is used for, with no base class and no override rules.

:::keypoints
- `type X struct { … }` groups fields; the zero struct is usable.
- A method is `func (r Type) Name()` — the receiver replaces `this`.
- Name fields in a literal so added fields do not break it.
- A `String() string` method changes how `fmt` prints the type.
- Methods can only be defined on types from the same package.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Declaring methods inside the struct braces | Syntax error | Declare them outside, after the type |
| `Point{3, 4}` positionally | Breaks when a field is added | `Point{X: 3, Y: 4}` |
| Naming the receiver `this` or `self` | Compiles, reads as non-Go | One or two letters from the type |
| Adding a method to a type from another package | `cannot define new methods on non-local type` | Define your own named type |
| Expecting a zero struct to be nil | It is a real value with zero fields | Use a pointer if you need absence |

## Practice

```go main.go
package main

import "fmt"

type Rect struct {
	W, H int
}

func (r Rect) Area() int {
	return r.W * r.H
}

func main() {
	var r Rect
	fmt.Println(r.Area())

	r = Rect{W: 3, H: 4}
	fmt.Println(r.Area())
}
```

<details><summary>Why does calling Area on a zero struct work?</summary>

It prints `0` then `12`. `var r Rect` is a real `Rect` whose fields are both `0`, not
a nil reference — so the method runs and multiplies zero by zero.

This is a genuine convenience in Go: `var buf bytes.Buffer` and `var mu sync.Mutex`
are both ready to use with no initialisation, for exactly this reason.

</details>

```go main.go
package main

import "fmt"

type Celsius float64

func (c Celsius) Fahrenheit() float64 {
	return float64(c)*9/5 + 32
}

func main() {
	fmt.Println(Celsius(100).Fahrenheit())
}
```

<details><summary>Why define a new type rather than use float64?</summary>

It prints `212`. You cannot add a method to `float64` — it is not a type declared in
your package — so `type Celsius float64` creates one you own, and the method attaches
to that.

The conversion `float64(c)` inside is needed because `Celsius` and `float64` are
different types, even though one is defined from the other.

</details>
