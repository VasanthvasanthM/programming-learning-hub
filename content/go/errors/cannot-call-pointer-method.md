---
title: "Go error: cannot call pointer method on a map element"
description: Why a map element has no address, why that blocks pointer-receiver methods, and the two ways round it — pointer values, or read, modify and write back.
kind: error
track: go
slug: cannot-call-pointer-method
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A pointer-receiver method needs the address of its receiver, and a map element has no stable address because a resize may move it. Store pointers in the map, or read the value out, change it and put it back.
related:
  - cannot-use-as-value
  - nil-map-assignment
faq:
  - question: Why does the same method work on a plain variable?
    answer: Because a variable is addressable — Go rewrites v.Method() as (&v).Method() for you. A map element cannot be addressed, so there is nothing to rewrite it to.
  - question: Why can a map element not be addressed?
    answer: Because adding entries can make the map grow, which moves existing entries to new memory. A pointer taken before that would point at the old location.
  - question: Does the same apply to slice elements?
    answer: No. Slice elements ARE addressable, so s[0].Method() works with a pointer receiver. A slice's backing array does not move behind your back the way a map's does.
  - question: Which workaround should I choose?
    answer: map[K]*V when the values are large or frequently modified. Read-modify-write when the values are small and you want the simpler type.
---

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

## Why a variable works and a map element does not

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
	var direct Counter
	direct.Increment()
	fmt.Println("variable:", direct.n)

	slice := []Counter{{}}
	slice[0].Increment()
	fmt.Println("slice element:", slice[0].n)
}
```

```output
variable: 1
slice element: 1
```

Both work, because both are **addressable** — Go silently rewrites
`direct.Increment()` as `(&direct).Increment()`.

A map element is not addressable. Adding entries can make the map grow, which moves
existing entries to different memory, so any address taken beforehand would be stale.
Go therefore refuses to take one at all.

| Expression | Addressable |
|---|---|
| a local variable | yes |
| a struct field | yes |
| a slice element `s[0]` | yes |
| an array element in a variable | yes |
| **a map element `m[k]`** | **no** |
| a function's return value | no |

## Fix 1 · store pointers in the map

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
	counters := map[string]*Counter{"a": {}}

	counters["a"].Increment()
	counters["a"].Increment()

	fmt.Println(counters["a"].n)
}
```

```output
2
```

`map[string]*Counter` holds addresses, and the pointer itself is a value the map can
move freely. `counters["a"]` returns the pointer, which the method then uses.

This is the usual answer when the values are large or modified often.

:::warning
With `map[K]*V` a missing key returns a **nil pointer**, and calling a method on it
panics. Check with the comma-ok form before using it.
:::

```go main.go
package main

import "fmt"

type Counter struct{ n int }

func (c *Counter) Increment() { c.n++ }

func main() {
	counters := map[string]*Counter{}

	if c, ok := counters["missing"]; ok {
		c.Increment()
	} else {
		fmt.Println("no counter under that key")
	}

	c := &Counter{}
	counters["new"] = c
	c.Increment()
	fmt.Println(counters["new"].n)
}
```

```output
no counter under that key
1
```

## Fix 2 · read, change, write back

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
	counters := map[string]Counter{"a": {}}

	c := counters["a"]
	c.Increment()
	counters["a"] = c

	fmt.Println(counters["a"].n)
}
```

```output
1
```

Three lines instead of one. `c` is a local variable and therefore addressable, so the
method works — then the modified copy is stored back.

Verbose, and it keeps the simpler `map[string]Counter` type, which is worth it when
the values are small.

## The silent version of this bug

The error above is loud. This one is not:

```go main.go
package main

import "fmt"

type Counter struct {
	n int
}

func (c Counter) IncrementByValue() {
	c.n++
}

func main() {
	counters := map[string]Counter{"a": {}}

	counters["a"].IncrementByValue()
	counters["a"].IncrementByValue()

	fmt.Println(counters["a"].n)
}
```

```output
0
```

A **value**-receiver method compiles on a map element and does nothing, because it
operates on a copy that is discarded.

So the compile error is the better outcome. Changing a pointer receiver to a value
receiver to make this error go away replaces a build failure with a silent one.
