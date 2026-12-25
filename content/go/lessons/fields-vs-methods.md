---
title: Pointer receivers vs value receivers in Go
description: When a method needs a star before its type — the rule that decides whether a method can change the struct it was called on, and why mixing the two is a bug.
kind: lesson
track: go
block: F · Structs and interfaces
order: 36
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A value receiver gets a copy, so it cannot change the struct. A pointer receiver gets the address, so it can. Use a pointer receiver if the method modifies anything or the struct is large, and use the same kind for every method on a type.
faq:
  - question: How do I choose?
    answer: Pointer if the method changes the receiver, or the struct is large, or any other method on the type needs one. Value only for small, read-only types. When unsure, use a pointer.
  - question: Why does calling a pointer method on a value still work?
    answer: Because Go takes the address for you when the value is addressable. c.Increment() becomes (&c).Increment(). It will not do this for a value it cannot address, such as a map element.
  - question: Why should I not mix the two on one type?
    answer: Because the method set differs. A value satisfies an interface only if the interface's methods all have value receivers, so mixing makes which-one-works depend on whether you hold a value or a pointer.
  - question: Does a pointer receiver mean the struct is on the heap?
    answer: Not necessarily. Go's escape analysis keeps it on the stack if it does not outlive the call, so a pointer receiver is not automatically an allocation.
---

A method's receiver is either a **value** or a **pointer**, and the choice decides
whether the method can change anything.

:::syntax
```go
func (c Counter) Value() int      // value receiver — gets a COPY
func (c *Counter) Increment()     // pointer receiver — gets the ADDRESS
```
:::

## The difference, demonstrated

```go main.go
package main

import "fmt"

type Counter struct {
	n int
}

func (c Counter) IncrementByValue() {
	c.n++
}

func (c *Counter) IncrementByPointer() {
	c.n++
}

func main() {
	c := Counter{}

	c.IncrementByValue()
	c.IncrementByValue()
	fmt.Println("after two value calls:", c.n)

	c.IncrementByPointer()
	c.IncrementByPointer()
	fmt.Println("after two pointer calls:", c.n)
}
```

```output
after two value calls: 0
after two pointer calls: 2
```

`IncrementByValue` got a copy, incremented it, and the copy was discarded. The
compiler says nothing — the method is legal and does exactly what it says, which is
nothing useful.

:::warning
A value-receiver method that assigns to a field is almost always a bug. It compiles,
it runs, and it silently changes nothing.
:::

## Go takes the address for you

```go main.go
package main

import "fmt"

type Counter struct {
	n int
}

func (c *Counter) Increment() {
	c.n++
}

func main() {
	c := Counter{}
	c.Increment()
	fmt.Println(c.n)

	p := &Counter{}
	p.Increment()
	fmt.Println(p.n)
}
```

```output
1
1
```

`c` is a value and `Increment` wants a pointer, yet `c.Increment()` works. Go
rewrites it as `(&c).Increment()` because `c` is **addressable**.

The same shortcut runs the other way: a value-receiver method can be called on a
pointer, and Go dereferences it for you.

Where it stops is a value Go cannot take the address of:

```go main.go
package main

type Counter struct {
	n int
}

func (c *Counter) Increment() {
	c.n++
}

func main() {
	counters := map[string]Counter{"a": {}}
	counters["a"].Increment()
}
```

```output
# command-line-arguments
./main.go:13:16: cannot call pointer method Increment on Counter
```

A map element is not addressable, because a resize may move it. Store
`map[string]*Counter` instead, or read it out, change it, and put it back.

## Do not mix the two

```go main.go
package main

import "fmt"

type Mixed struct {
	n int
}

func (m Mixed) Read() int   { return m.n }
func (m *Mixed) Write(v int) { m.n = v }

type Reader interface{ Read() int }
type Writer interface{ Write(int) }

func main() {
	var r Reader = Mixed{n: 1}
	fmt.Println(r.Read())

	var w Writer = &Mixed{}
	w.Write(5)
	fmt.Println("pointer satisfies Writer")

	_ = w
}
```

```output
1
pointer satisfies Writer
```

That compiles, and it hides a sharp edge: `Mixed` satisfies `Reader` but **not**
`Writer`, while `*Mixed` satisfies both. Swap the value for a pointer in the first
line and it still works; try `var w Writer = Mixed{}` and it does not.

Pick one kind per type and stay with it. If any method needs a pointer, make them all
pointers.

## Why it works

A method receiver is a parameter, so lesson 22's rule applies without exception:
passing a value copies it, passing a pointer copies the address.

| | Value receiver | Pointer receiver |
|---|---|---|
| Gets | a copy of the struct | the struct's address |
| Can modify the original | no | yes |
| Cost for a large struct | copies every field | one word |
| Called on a value | directly | Go takes the address |
| Called on a pointer | Go dereferences | directly |
| In the method set of | the value **and** the pointer | the pointer only |

That last row is the one that matters and the one people meet last. A type's
**method set** is what decides interface satisfaction:

- `Counter`'s method set has only its value-receiver methods.
- `*Counter`'s method set has **both**.

So a pointer can always stand in where either is wanted, and a value cannot. This is
why mixing receivers makes interface satisfaction depend on which of the two you are
holding — and why the convention is to be consistent.

One myth to dispose of: a pointer receiver does **not** force a heap allocation. Go's
escape analysis puts the struct on the stack whenever it does not outlive the call,
and taking its address inside a method is usually fine. `go build -gcflags=-m` prints
those decisions.

The practical rule, in order:

1. Does the method modify the receiver? **Pointer.**
2. Is the struct large, or does it contain a `sync.Mutex`? **Pointer.**
3. Does any other method on the type use a pointer? **Pointer, for consistency.**
4. Otherwise a value receiver is fine — and for a small read-only type, nicer.

:::keypoints
- A value receiver gets a copy and cannot change the original.
- A pointer receiver can, and is the default when in doubt.
- Go takes the address or dereferences for you, but only for addressable values.
- A map element is not addressable, so pointer methods cannot be called on one.
- `*T`'s method set includes value methods; `T`'s does not include pointer methods.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assigning to a field with a value receiver | Changes a copy, silently | `*T` receiver |
| Mixing value and pointer receivers | Interface satisfaction depends on what you hold | Pick one per type |
| Calling a pointer method on a map element | `cannot call pointer method` | `map[K]*V`, or read-modify-write |
| Copying a struct with a `sync.Mutex` | Copies the lock; `go vet` flags it | Pointer receiver, always |
| Avoiding pointer receivers to dodge allocation | Escape analysis usually keeps it on the stack | Choose by semantics |

## Practice

```go main.go
package main

import "fmt"

type Basket struct {
	Items []string
}

func (b Basket) Add(item string) {
	b.Items = append(b.Items, item)
}

func main() {
	b := Basket{}
	b.Add("apple")
	fmt.Println(len(b.Items))
}
```

<details><summary>What is printed, and why?</summary>

`0`. The value receiver gave `Add` a copy of the struct. `append` returned a new
slice, which was assigned to the copy's `Items` field, and the copy was then thrown
away.

Changing the receiver to `(b *Basket)` makes it print `1`.

Note that the slice being a reference type does not save you here — the method
replaced the slice **header**, which lives in the struct, rather than modifying
existing elements.

</details>

```go main.go
package main

import "fmt"

type Temp struct{ C float64 }

func (t Temp) Describe() string {
	if t.C > 30 {
		return "hot"
	}
	return "mild"
}

func main() {
	t := Temp{C: 35}
	p := &t

	fmt.Println(t.Describe())
	fmt.Println(p.Describe())
}
```

<details><summary>Why does the pointer work with a value-receiver method?</summary>

Both print `hot`. Go dereferences automatically: `p.Describe()` becomes
`(*p).Describe()`.

The shortcut works in both directions for addressable values, which is why most Go
code never writes `(*p)` or `(&v)` explicitly. The one place it does not work is the
method-set rule for interfaces.

</details>
