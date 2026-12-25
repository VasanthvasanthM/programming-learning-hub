---
title: make vs new in Go
description: new allocates zeroed memory and returns a pointer; make initialises a slice, map or channel and returns the value. Why there are two, and why you rarely need new.
kind: concept
track: go
slug: make-vs-new
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: new(T) allocates zeroed memory for any type and returns a *T. make is only for slices, maps and channels, and returns an initialised value rather than a pointer — those three need setting up, not just zeroing.
related:
  - slices
  - maps
faq:
  - question: Why can make not be used on a struct?
    answer: Because a zeroed struct is already usable, so there is nothing to initialise. make exists only for the three types whose zero value is nil and needs internal setup.
  - question: Do I ever need new?
    answer: Rarely. &T{} does the same thing and lets you set fields at the same time, so most Go code never writes new. It is occasionally used for a pointer to a basic type, such as new(int).
  - question: Why does new(map[string]int) not work?
    answer: It compiles and gives you a pointer to a nil map, which panics on the first write. The memory was zeroed and no hash table was created, which is exactly what make would have done.
  - question: What is the difference between make([]int, 3) and make([]int, 0, 3)?
    answer: The first has three zero elements already in it; the second has none and room for three. Appending to the first gives four elements, which is the usual surprise.
---

Two allocation built-ins, and they do different jobs.

| | `new(T)` | `make(T, ...)` |
|---|---|---|
| Works on | **any** type | slice, map, channel **only** |
| Returns | `*T` | `T` |
| Gives you | zeroed memory | an initialised, usable value |
| Needed? | rarely | **yes, for those three** |

## new returns a pointer to a zero value

```go main.go
package main

import "fmt"

type Point struct{ X, Y int }

func main() {
	p := new(Point)
	fmt.Printf("%T %+v\n", p, *p)

	n := new(int)
	fmt.Printf("%T %d\n", n, *n)

	*n = 42
	fmt.Println(*n)
}
```

```output
*main.Point {X:0 Y:0}
*int 0
42
```

`new` allocates enough memory for a `T`, zeroes it, and returns its address. That is
all it does.

## make initialises the three that need it

```go main.go
package main

import "fmt"

func main() {
	s := make([]int, 2, 5)
	m := make(map[string]int)
	ch := make(chan int, 1)

	fmt.Println("slice:  ", s, len(s), cap(s))
	fmt.Println("map:    ", m, len(m))
	fmt.Println("channel:", len(ch), cap(ch))

	m["a"] = 1
	ch <- 7

	fmt.Println("after use:", m, <-ch)
}
```

```output
slice:   [0 0] 2 5
map:     map[] 0
channel: 0 1
after use: map[a:1] 7
```

Each is ready to use immediately — the map accepts a write, the channel accepts a
send. `make` returns the **value**, not a pointer, because a slice, map or channel is
already a reference internally.

## Why new does not work for these three

```go main.go
package main

import "fmt"

func main() {
	m := new(map[string]int)

	fmt.Printf("%T\n", m)
	fmt.Println("the map it points at is nil:", *m == nil)
	fmt.Println("reading is fine:", (*m)["missing"], len(*m))
}
```

```output
*map[string]int
the map it points at is nil: true
reading is fine: 0 0
```

`new(map[string]int)` compiles. It gives a **pointer to a nil map** — the memory was
zeroed, and the zero value of a map is nil.

Writing `(*m)["a"] = 1` would panic with `assignment to entry in nil map`.

That is the whole reason `make` exists. A slice, a map and a channel each need internal
structure — a backing array, a hash table, a queue with its locks — and zeroed memory
is not that.

:::tip
Every other type in Go is usable when zeroed. That is why `make` applies to exactly
three types and not to a fourth.
:::

## You rarely need new

```go main.go
package main

import "fmt"

type Point struct{ X, Y int }

func main() {
	a := new(Point)
	b := &Point{}
	c := &Point{X: 3, Y: 4}

	fmt.Println(*a, *b, *c)
	fmt.Println("a and b are equivalent:", *a == *b)
}
```

```output
{0 0} {0 0} {3 4}
a and b are equivalent: true
```

`new(Point)` and `&Point{}` produce the same thing. The literal form is preferred
because it can set fields at the same time, as `c` does.

Most Go code never writes `new`. Where it still appears is a pointer to a basic type —
`new(int)` is shorter than `x := 0; p := &x`.

## The make trap

```go main.go
package main

import "fmt"

func main() {
	withLength := make([]int, 3)
	withLength = append(withLength, 1)

	withCapacity := make([]int, 0, 3)
	withCapacity = append(withCapacity, 1)

	fmt.Println(withLength, len(withLength))
	fmt.Println(withCapacity, len(withCapacity))
}
```

```output
[0 0 0 1] 4
[1] 1
```

`make([]int, 3)` creates **three zero elements**, so appending gives four. To get an
empty slice with room for three, the length must be `0` and the capacity `3`.

This is the most common `make` mistake, and the two forms differ by one character.

## What you can skip entirely

```go main.go
package main

import (
	"fmt"
	"strings"
	"sync"
)

func main() {
	var s []int
	s = append(s, 1)

	var sb strings.Builder
	sb.WriteString("usable")

	var mu sync.Mutex
	mu.Lock()
	mu.Unlock()

	fmt.Println(s, sb.String(), "mutex worked")
}
```

```output
[1] usable mutex worked
```

A nil **slice** needs no `make` — `append` allocates on first use, and `len` and
`range` work on nil. So `var s []int` is a perfectly good empty slice.

A **map** is the exception: `var m map[string]int` is nil and panics on write, so maps
are the one case where you must `make` before using.

| Declared with `var` | Usable immediately |
|---|---|
| slice | yes, via `append` |
| **map** | **no — must `make`** |
| channel | no — blocks for ever |
| struct, array, number, string | yes |
| `sync.Mutex`, `strings.Builder` | yes |
