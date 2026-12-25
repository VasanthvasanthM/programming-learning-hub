---
title: "Go error: struct containing []T cannot be compared"
description: Why one slice field removes == from a whole struct, why slices cannot be compared at all, and what to use instead.
kind: error
track: go
slug: struct-cannot-be-compared
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Your struct has a slice, map or function field, and none of those can be compared with ==. That makes the whole struct uncomparable, so it also cannot be a map key. Use slices.Equal, an Equal method, or reflect.DeepEqual in tests.
related:
  - mismatched-types
  - cannot-use-as-value
faq:
  - question: Why can two slices not be compared?
    answer: Because == would have to mean either "the same backing array" or "the same contents", and those are different questions with different costs. Rather than choose wrongly, Go refuses.
  - question: Does this make my struct unusable as a map key?
    answer: Yes. A map key must be comparable, so a struct with a slice field cannot be one. Use a string built from the fields, or an array instead of a slice if the length is fixed.
  - question: Is reflect.DeepEqual a safe general answer?
    answer: It works but it is slow and treats a nil slice as different from an empty one. Prefer slices.Equal or a hand-written Equal method, and keep DeepEqual for tests.
  - question: Can adding a field break existing code?
    answer: Yes, and this is the sharp edge. Adding one slice field to a struct that was compared with == breaks every one of those comparisons at compile time.
---

```go main.go
package main

import "fmt"

type Order struct {
	ID    int
	Items []string
}

func main() {
	a := Order{ID: 1, Items: []string{"pens"}}
	b := Order{ID: 1, Items: []string{"pens"}}

	fmt.Println(a == b)
}
```

```output
# command-line-arguments
./main.go:14:14: invalid operation: a == b (struct containing []string cannot be compared)
```

The message names the offending field type. One slice field, and the whole struct
loses `==`.

## Which fields cause it

```go main.go
package main

import "fmt"

type Fine struct {
	ID     int
	Name   string
	Active bool
	Tags   [3]string
	Nested struct{ X int }
}

func main() {
	a := Fine{ID: 1, Name: "x"}
	b := Fine{ID: 1, Name: "x"}

	fmt.Println(a == b)

	keys := map[Fine]string{a: "first"}
	fmt.Println(keys[b])
}
```

```output
true
first
```

That struct has five fields and all of them are comparable — including the **array**
`[3]string`, which is comparable even though a slice is not.

Note the last two lines: because it is comparable, it also works as a map key, and
`keys[b]` found the entry stored under `a` because the two are equal field by field.

| Field type | Struct still comparable |
|---|---|
| numbers, `string`, `bool` | yes |
| pointers, channels | yes |
| arrays of comparable types | yes |
| nested comparable structs | yes |
| interfaces | yes, but may **panic** at runtime |
| **slices, maps, functions** | **no** |

## The fix: compare the fields

```go main.go
package main

import (
	"fmt"
	"slices"
)

type Order struct {
	ID    int
	Items []string
}

func (o Order) Equal(other Order) bool {
	return o.ID == other.ID && slices.Equal(o.Items, other.Items)
}

func main() {
	a := Order{ID: 1, Items: []string{"pens"}}
	b := Order{ID: 1, Items: []string{"pens"}}
	c := Order{ID: 1, Items: []string{"pads"}}

	fmt.Println(a.Equal(b), a.Equal(c))
}
```

```output
true false
```

An `Equal` method is explicit about what equality means for your type, costs nothing
to call, and cannot be broken by adding a field — you will see the method needs
updating.

## reflect.DeepEqual, and its two problems

```go main.go
package main

import (
	"fmt"
	"reflect"
	"slices"
)

type Order struct {
	ID    int
	Items []string
}

func main() {
	a := Order{ID: 1, Items: []string{"pens"}}
	b := Order{ID: 1, Items: []string{"pens"}}
	fmt.Println(reflect.DeepEqual(a, b))

	var nilSlice []string
	empty := []string{}

	fmt.Println("DeepEqual nil vs empty: ", reflect.DeepEqual(nilSlice, empty))
	fmt.Println("slices.Equal nil vs empty:", slices.Equal(nilSlice, empty))
}
```

```output
true
DeepEqual nil vs empty:  false
slices.Equal nil vs empty: true
```

It works on the struct. The last two lines are why it is the wrong default:
`DeepEqual` says a nil slice and an empty slice are **different**, which is almost
never what you mean, and it walks the whole value by reflection so it is slow.

Keep it for tests, where both properties are acceptable.

## Using it as a map key anyway

```go main.go
package main

import (
	"fmt"
	"strings"
)

type Order struct {
	ID    int
	Items []string
}

func (o Order) Key() string {
	return fmt.Sprintf("%d|%s", o.ID, strings.Join(o.Items, ","))
}

func main() {
	a := Order{ID: 1, Items: []string{"pens", "pads"}}

	seen := map[string]bool{a.Key(): true}

	b := Order{ID: 1, Items: []string{"pens", "pads"}}
	fmt.Println(seen[b.Key()])
}
```

```output
true
```

Build a string key from the fields. Choose a separator that cannot appear in the data,
or you get collisions — `"1|a,b"` and `"1|a" + "b"` must not collide.

If the length is genuinely fixed, an **array** field keeps the struct comparable and
removes the need for this entirely.

:::warning
Adding one slice field to a struct that is compared with `==` elsewhere breaks every
one of those comparisons. The failures are at compile time, so they are loud — but
they may be in code you did not expect to touch.
:::
