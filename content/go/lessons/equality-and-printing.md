---
title: Comparing and printing structs in Go
description: When == works on a struct and when it will not compile, how to compare the rest, and the String method that changes how fmt prints your type.
kind: lesson
track: go
block: F · Structs and interfaces
order: 40
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Two structs compare with == field by field, as long as every field is comparable. A struct containing a slice or a map cannot use == at all — use reflect.DeepEqual or compare the fields yourself. A String method changes how fmt prints the type.
faq:
  - question: Which types are comparable?
    answer: Numbers, strings, booleans, pointers, channels, interfaces, and arrays and structs made only of those. Slices, maps and functions are not, and a struct containing one inherits that.
  - question: Why can a comparable struct be a map key?
    answer: Because a map needs == to resolve collisions within a bucket. Any comparable type can be a key, which includes structs and arrays of comparable things.
  - question: Is reflect.DeepEqual safe to use everywhere?
    answer: It works, and it is slow and a little too clever — it treats a nil slice and an empty slice as different, for instance. Prefer comparing fields explicitly in production code and keep DeepEqual for tests.
  - question: What is the difference between String and Error?
    answer: Only the name and the interface. Both are a method returning a string that fmt looks for; a type with Error() string is an error, and fmt prefers it over String if both exist.
---

Two structs can be compared with `==` — sometimes. Whether they can is decided
entirely by their field types.

## When == works

```go main.go
package main

import "fmt"

type Point struct {
	X, Y int
}

func main() {
	a := Point{1, 2}
	b := Point{1, 2}
	c := Point{1, 3}

	fmt.Println(a == b)
	fmt.Println(a == c)

	locations := map[Point]string{
		{0, 0}: "origin",
		{1, 2}: "somewhere",
	}
	fmt.Println(locations[Point{1, 2}])
}
```

```output
true
false
somewhere
```

`==` compares **field by field**. Because `Point` is comparable it can also be a map
key, which is genuinely useful for coordinates and composite identifiers.

## When it does not compile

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

One slice field and the whole struct loses `==`. The message says exactly why.

The same applies to a map field or a function field, and it is not a runtime failure —
the compiler refuses.

:::warning
A struct with a slice, map or function field cannot be compared with `==`, cannot be a
map key, and the failure is at compile time. Adding a slice field to an existing
struct can therefore break code that compared it.
:::

## Comparing the rest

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

func (o Order) Equal(other Order) bool {
	return o.ID == other.ID && slices.Equal(o.Items, other.Items)
}

func main() {
	a := Order{ID: 1, Items: []string{"pens"}}
	b := Order{ID: 1, Items: []string{"pens"}}

	fmt.Println(reflect.DeepEqual(a, b))
	fmt.Println(a.Equal(b))

	var nilSlice []string
	empty := []string{}
	fmt.Println(reflect.DeepEqual(nilSlice, empty))
	fmt.Println(slices.Equal(nilSlice, empty))
}
```

```output
true
true
false
true
```

Two ways, and the last two lines show why the second is better.

`reflect.DeepEqual` says a nil slice and an empty slice are **different**.
`slices.Equal` says they are the same, which is almost always what you meant.

`DeepEqual` is also slow — it walks the whole value by reflection. Use it in tests;
write an `Equal` method for anything that matters.

## Printing: the String method

```go main.go
package main

import "fmt"

type Point struct {
	X, Y int
}

type Temp struct {
	C float64
}

func (t Temp) String() string {
	return fmt.Sprintf("%.1f°C", t.C)
}

func main() {
	p := Point{3, 4}
	t := Temp{C: 21.5}

	fmt.Println(p)
	fmt.Println(t)
	fmt.Printf("%v | %+v | %s\n", t, t, t)
}
```

```output
{3 4}
21.5°C
21.5°C | 21.5°C | 21.5°C
```

`Point` has no `String` method, so `fmt` prints its fields. `Temp` has one, so `fmt`
calls it — for `%v`, `%+v` and `%s` alike.

Any type with `String() string` satisfies `fmt.Stringer`, and every printing function
in the standard library looks for it.

:::warning
Never call `fmt.Sprintf("%v", t)` **inside** `t`'s own `String` method. `%v` calls
`String`, which calls `%v`, and the result is infinite recursion until the stack
overflows. Format the fields instead, as above.
:::

## Why it works

Comparability is a property the compiler computes from a type's structure.

A `Point` is two integers, so `a == b` is two integer comparisons — fast, obvious, and
with a clear meaning.

A slice is a pointer, a length and a capacity. Comparing two slices with `==` could
mean "the same backing array" or "the same contents", and those are different
questions with different costs. Rather than pick one and be wrong half the time, Go
refuses — and that refusal propagates to any struct containing one.

| Field type | Struct still comparable |
|---|---|
| numbers, strings, bools | yes |
| pointers, channels | yes |
| arrays of comparable things | yes |
| nested comparable structs | yes |
| interfaces | yes, but can **panic** at runtime |
| slices, maps, functions | **no** |

The interface row is the one sharp edge. Two interface values compare by dynamic type
and value, so if both hold slices the comparison compiles and panics at runtime with
`comparing uncomparable type`. It is the only way `==` can fail while running.

Printing is simpler: `fmt` type-asserts every value it is given against `error` and
then `fmt.Stringer`, and uses whichever it finds before falling back to reflection on
the fields. That is why defining one method changes printing everywhere, including in
logs and in `%v` inside a bigger structure.

:::keypoints
- `==` compares structs field by field when every field is comparable.
- A slice, map or function field removes `==` at compile time.
- Use `slices.Equal` or your own `Equal`; keep `reflect.DeepEqual` for tests.
- `DeepEqual` treats nil and empty slices as different; `slices.Equal` does not.
- A `String() string` method changes how `fmt` prints the type everywhere.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `==` on a struct with a slice field | Compile error | `slices.Equal`, or an `Equal` method |
| Adding a slice field to a compared struct | Breaks existing `==` code | Write `Equal` first |
| `reflect.DeepEqual` in hot code | Slow, and nil ≠ empty | Compare fields explicitly |
| `fmt.Sprintf("%v", t)` inside `String` | Infinite recursion, stack overflow | Format the fields |
| Comparing interfaces holding slices | Panics at runtime | Type-assert first |

## Practice

```go main.go
package main

import "fmt"

type ID struct {
	Region string
	Number int
}

func main() {
	seen := map[ID]bool{}

	seen[ID{"uk", 1}] = true

	fmt.Println(seen[ID{"uk", 1}])
	fmt.Println(seen[ID{"uk", 2}])
	fmt.Println(len(seen))
}
```

<details><summary>Why can a struct be a map key here?</summary>

It prints `true`, `false`, `1`. Both fields are comparable, so `ID` is comparable, and
anything comparable can be a map key.

This is a tidy alternative to building a string key like `"uk-1"` — no formatting, no
parsing back, and the compiler checks the parts.

</details>

```go main.go
package main

import "fmt"

type Money struct {
	Pence int
}

func (m Money) String() string {
	return fmt.Sprintf("£%d.%02d", m.Pence/100, m.Pence%100)
}

func main() {
	prices := []Money{{199}, {1050}}
	fmt.Println(prices)
	fmt.Printf("%v\n", prices[0])
}
```

<details><summary>Does String apply inside a slice?</summary>

Yes. It prints `[£1.99 £10.50]` then `£1.99`.

`fmt` checks each element for `Stringer` as it formats a composite value, so the
method applies however deeply the value is nested — in a slice, a map, or a field of
another struct.

</details>
