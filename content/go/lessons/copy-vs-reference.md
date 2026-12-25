---
title: Copy vs reference in Go
description: Which Go types copy on assignment and which share, why a struct holding a slice copies only half of itself, and how to make a copy that is really separate.
kind: lesson
track: go
block: C · Data structures
order: 22
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Assignment in Go always copies the value. For a number, string, array or struct that copies everything. For a slice, map or pointer it copies the reference, so both names then reach the same underlying data.
faq:
  - question: Does Go pass by value or by reference?
    answer: Always by value. The confusion comes from slices and maps, whose value IS a reference, so copying it gives you a second reference to one set of data.
  - question: How do I deep-copy a struct containing a slice?
    answer: Copy the struct, then replace each slice field with its own copy. There is no built-in deep copy, and the standard library does not provide one.
  - question: Is passing a large struct to a function slow?
    answer: It copies every field, so it can be. Pass a pointer when the struct is large or when the function needs to change it — but do not reach for pointers before you have a reason.
  - question: Why does maps.Clone not fix my nested map?
    answer: Because it is a shallow clone. The new map has its own keys, but any value that is itself a slice or map is still shared with the original.
---

Assignment in Go always copies the value. Whether that copies your *data* depends
entirely on what the value is.

| Type | Assignment copies | Both names reach one set of data |
|---|---|---|
| number, `string`, `bool` | everything | no |
| array `[3]int` | every element | no |
| struct | every field | no |
| **slice** | the view | **yes** |
| **map** | the reference | **yes** |
| **pointer** | the address | **yes** |
| channel, function | the reference | yes |

:::tip
The top three copy. The bold three share. Almost every surprise in this lesson is
a value from the second group hiding inside a value from the first.
:::

## The ones that copy

```go main.go
package main

import "fmt"

type point struct {
	X, Y int
}

func main() {
	a := 1
	b := a
	b++

	arr := [3]int{1, 2, 3}
	arr2 := arr
	arr2[0] = 99

	p := point{1, 2}
	q := p
	q.X = 99

	fmt.Println(a, b)
	fmt.Println(arr, arr2)
	fmt.Println(p, q)
}
```

```output
1 2
[1 2 3] [99 2 3]
{1 2} {99 2}
```

Three independent copies. Changing one leaves the other alone.

## The ones that share

```go main.go
package main

import "fmt"

func main() {
	s := []int{1, 2, 3}
	s2 := s
	s2[0] = 99

	m := map[string]int{"a": 1}
	m2 := m
	m2["a"] = 99

	fmt.Println(s, s2)
	fmt.Println(m, m2)
}
```

```output
[99 2 3] [99 2 3]
map[a:99] map[a:99]
```

Both printed twice because there is only one slice and one map. The assignment
copied a *description* of where the data lives, not the data.

## The one that catches everyone

A struct copies every field. If one of those fields is a slice, the copy shares it:

```go main.go
package main

import "fmt"

type order struct {
	ID    int
	Items []string
}

func main() {
	a := order{ID: 1, Items: []string{"pens"}}
	b := a

	b.ID = 2
	b.Items[0] = "pads"

	fmt.Printf("a: %+v\n", a)
	fmt.Printf("b: %+v\n", b)
}
```

```output
a: {ID:1 Items:[pads]}
b: {ID:2 Items:[pads]}
```

`ID` behaved. `Items` did not. The struct copy duplicated the slice *header* and
both headers point at one array, so writing through `b` changed `a`.

:::warning
A struct copy is **shallow**. Every slice, map and pointer field is still shared
with the original, however deep in the struct it sits.
:::

## Making a real copy

```go main.go
package main

import (
	"fmt"
	"maps"
	"slices"
)

type order struct {
	ID    int
	Items []string
}

func (o order) clone() order {
	o.Items = slices.Clone(o.Items)
	return o
}

func main() {
	a := order{ID: 1, Items: []string{"pens"}}
	b := a.clone()
	b.Items[0] = "pads"

	fmt.Printf("a: %+v\n", a)
	fmt.Printf("b: %+v\n", b)

	m := map[string]int{"a": 1}
	m2 := maps.Clone(m)
	m2["a"] = 99

	fmt.Println(m, m2)
}
```

```output
a: {ID:1 Items:[pens]}
b: {ID:1 Items:[pads]}
map[a:1] map[a:99]
```

`a.Items` kept `pens` this time. The `clone` method takes its receiver **by
value**, so `o` is already a shallow copy — replacing the one slice field makes it
a real one.

The map on the last line behaved the same way: `maps.Clone` gave `m2` its own keys,
so setting `m2["a"]` left `m` at 1.

`slices.Clone` and `maps.Clone` arrived in the standard library in Go 1.21. Both are
**shallow** — a `map[string][]int` cloned with `maps.Clone` still shares every
slice inside it.

## Why it works

Go has one rule: **assignment copies the value**. There is no pass-by-reference and
no hidden aliasing.

What varies is what a value *is*.

```
[3]int     three integers, side by side
[]int      a pointer, a length, a capacity
map[k]v    a pointer to a hash table
*T         an address
```

Copying a `[3]int` copies three integers. Copying a `[]int` copies three words, two
of which are numbers and one of which is a pointer — and a copied pointer still
points at the same thing.

So "slices are reference types" is a convenient half-truth. The honest version:
**a slice value is a reference, and Go copies it like any other value.** Once you
hold that, the struct case needs no extra rule — the struct copied all its fields,
and one of those fields happened to be a reference.

This is also why the function-argument question resolves itself. Go always copies
arguments, so:

- Pass a struct, and the function cannot change your copy's fields — but it can
  change anything a slice field points at.
- Pass a slice, and the function cannot make your slice longer, because `append`
  returns a new value it cannot give back — but it can change existing elements.

That second one is the subtle half of the slice-aliasing bug from lesson 16.

:::keypoints
- Assignment always copies the value; only what the value *is* differs.
- Numbers, strings, arrays and structs copy their contents.
- Slices, maps and pointers copy a reference, so the data stays shared.
- A struct copy is shallow — slice and map fields are still shared.
- `slices.Clone` and `maps.Clone` are shallow too.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `b := a` on a slice, expecting a copy | Both names share one array | `slices.Clone(a)` |
| Copying a struct with a slice field | The field is still shared | Clone each reference field |
| Expecting `maps.Clone` to be deep | Nested slices and maps stay shared | Clone them individually |
| Passing a huge struct by value | Every field is copied per call | Pass a pointer |
| Reaching for pointers everywhere | Harder to read, no gain | Copy by default; pointer when you need to change or it is large |

## Practice

```go main.go
package main

import "fmt"

type box struct {
	Tags []string
}

func main() {
	a := box{Tags: []string{"x"}}
	b := a
	b.Tags = append(b.Tags, "y")

	fmt.Println(len(a.Tags), len(b.Tags))
}
```

<details><summary>What is printed?</summary>

`1 2`. `append` found no spare capacity, so it allocated a new array for `b.Tags`
and left `a.Tags` pointing at the old one-element array.

That is the dangerous part: had `a.Tags` been created with spare capacity — say
`make([]string, 1, 4)` — the append would have written into the shared array
instead, and `a` would have been affected. The behaviour depends on capacity, which
is invisible here.

</details>

```go main.go
package main

import "fmt"

func addItem(items []string) {
	items = append(items, "new")
}

func setFirst(items []string) {
	items[0] = "changed"
}

func main() {
	list := []string{"original"}

	addItem(list)
	fmt.Println(list)

	setFirst(list)
	fmt.Println(list)
}
```

<details><summary>Why does one function change the slice and the other does not?</summary>

`addItem` cannot change the caller's slice, because `append` returns a new value and
the function throws it away — the caller's length is its own copy. It prints
`[original]`.

`setFirst` writes through the shared array, so it prints `[changed]`.

The rule: a function can change what a slice **contains**, never how long it **is**.
To grow it, return the new slice and have the caller assign it.

</details>
