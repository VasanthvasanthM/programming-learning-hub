---
title: Sets in Go, built from a map
description: Go has no set type, so you build one from a map. The two idioms, which to pick, and how to do membership, add, remove and the set operations.
kind: lesson
track: go
block: C · Data structures
order: 19
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go has no set type. Use a map whose value you ignore — map[string]struct{} costs no memory per entry, and map[string]bool reads more easily. Membership is the comma-ok lookup, add is an assignment, and remove is delete.
faq:
  - question: Which should I use, struct{} or bool?
    answer: struct{} if the set is large, because an empty struct takes no space at all. bool if it is small and you value readability, since m[k] reads as a condition directly.
  - question: Why does Go not have a set type?
    answer: Because a map already is one, with the value unused, and the standard library favours a small number of general types over many specific ones. Generics now make a tidy set package possible, and several exist outside the standard library.
  - question: Can I take the union of two sets?
    answer: Not with an operator. Write a loop that ranges one set and adds each key to the other, or to a third. Four or five lines each for union, intersection and difference.
  - question: Is the order of a set stable?
    answer: No, for the same reason map order is not — it is deliberately randomised. Collect the keys into a slice and sort them whenever the order is visible to anyone.
---

Go has no set type. You build one from a map and ignore the value. Two idioms
stand in:

| Idiom | Reads as | Costs |
| --- | --- | --- |
| `map[string]bool` | `if set[k] { }` | One byte per entry |
| `map[string]struct{}` | `if _, ok := set[k]; ok { }` | Nothing per entry |

:::tip
Use `map[string]bool` unless the set is genuinely huge. It is far more readable,
and the saving is nothing at normal sizes.
:::

## The two idioms

```go main.go
package main

import "fmt"

func main() {
	seen := map[string]struct{}{}

	seen["a"] = struct{}{}
	seen["b"] = struct{}{}
	seen["a"] = struct{}{}

	fmt.Println(len(seen))

	_, ok := seen["a"]
	fmt.Println(ok)
}
```

```output
2
true
```

Adding `"a"` twice leaves one entry — that is the whole point of a set.

`struct{}{}` looks strange. The inner `struct{}` is a type with no fields, and the
outer `{}` creates one. It occupies **zero bytes**, so the map stores only keys.

The friendlier version uses `bool`:

```go main.go
package main

import "fmt"

func main() {
	seen := map[string]bool{}

	seen["a"] = true
	seen["b"] = true

	fmt.Println(len(seen))
	fmt.Println(seen["a"], seen["zzz"])
}
```

```output
2
true false
```

`seen["a"]` reads as a condition directly, and a missing key gives `false` for free.
The cost is one byte per entry, which matters only when the set is large.

## Add, remove, test

```go main.go
package main

import "fmt"

func main() {
	set := map[string]bool{}

	set["x"] = true
	set["y"] = true

	delete(set, "y")

	fmt.Println(len(set), set["x"], set["y"])
}
```

```output
1 true false
```

Add with an assignment, remove with `delete`, test by reading. All three are the
map operations from lesson 18 with the value ignored.

## Printing a set in a fixed order

```go main.go
package main

import (
	"fmt"
	"sort"
)

func main() {
	set := map[string]bool{"cherry": true, "apple": true, "banana": true}

	keys := make([]string, 0, len(set))
	for k := range set {
		keys = append(keys, k)
	}
	sort.Strings(keys)

	fmt.Println(keys)
}
```

```output
[apple banana cherry]
```

A set inherits the map's randomised iteration order, so sort the keys whenever the
output is seen by anyone.

## The set operations

There are no operators for these. Write the loop:

```go main.go
package main

import (
	"fmt"
	"sort"
)

func keysOf(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

func main() {
	a := map[string]bool{"x": true, "y": true}
	b := map[string]bool{"y": true, "z": true}

	union := map[string]bool{}
	for k := range a {
		union[k] = true
	}
	for k := range b {
		union[k] = true
	}

	intersection := map[string]bool{}
	for k := range a {
		if b[k] {
			intersection[k] = true
		}
	}

	difference := map[string]bool{}
	for k := range a {
		if !b[k] {
			difference[k] = true
		}
	}

	fmt.Println("union:", keysOf(union))
	fmt.Println("intersection:", keysOf(intersection))
	fmt.Println("a minus b:", keysOf(difference))
}
```

```output
union: [x y z]
intersection: [y]
a minus b: [x]
```

Note how short the `bool` form makes these: `if b[k]` is the membership test, with
no comma-ok needed.

## Why it works

A set is a map with the values thrown away, because a map already provides exactly
what a set needs — unique keys and fast membership.

`struct{}` is the detail worth understanding. A struct with no fields has **size
zero**, and Go guarantees that. Every `struct{}{}` value in a program can share one
address, so a million-entry `map[string]struct{}` stores a million keys and no
values at all.

Whether that saves anything real depends on scale. One byte per entry is nothing for
a few thousand keys and is several megabytes at ten million, which is why you see
`struct{}` in libraries and `bool` in application code.

The missing-key behaviour is what makes the `bool` form pleasant. `set[k]` on an
absent key returns `false`, so membership needs no special case — and this is the
one place where the zero-value lookup that caused trouble in lesson 18 is exactly
right, because `false` and "not present" genuinely mean the same thing here.

As for why Go ships no set: the standard library prefers a few general types to many
specific ones, and a map covers it in one line. Generics arrived in Go 1.18, so a
typed `Set[T]` is now writable, and several exist outside the standard library.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Writing to a `nil` set | `var set map[string]bool` is nil, and assigning panics | A literal, or `make` |
| Depending on the order | It is randomised | Sort the keys |
| Storing `false` in a `map[string]bool` | The key stays present, so `len` counts it | `delete(set, k)` |
| Reaching for `struct{}` by default | Less readable, saves nothing at small sizes | `bool` |
| Expecting union or intersection operators | There are none | Write the loop |

## Practice

```go main.go
package main

import "fmt"

func main() {
	set := map[string]bool{"a": true}
	set["b"] = false
	fmt.Println(len(set), set["b"])
}
```

<details><summary>What is printed, and why is it confusing?</summary>

`2 false`. Storing `false` added a real entry, so `len` counts two while the
membership test says `b` is not in the set. The two disagree.

This is the one trap of the `bool` form: to remove something use `delete(set, "b")`,
never `set["b"] = false`.

</details>

```go main.go
package main

import "fmt"

func main() {
	words := []string{"a", "b", "a", "c", "b"}

	seen := map[string]bool{}
	unique := []string{}

	for _, w := range words {
		if !seen[w] {
			seen[w] = true
			unique = append(unique, w)
		}
	}

	fmt.Println(unique)
}
```

<details><summary>What does this print, and why is the order stable?</summary>

`[a b c]`. The order is stable because the **slice** preserves first-appearance
order — the map is only used for the membership test, and is never ranged over.

This is the standard Go way to deduplicate while keeping order, and it is worth
copying.

</details>

:::keypoints
- A map with ignored values is Go's set.
- `map[string]bool` reads best; `map[string]struct{}` saves a byte per entry.
- Remove with `delete` — storing `false` leaves the key in place.
- Range order is randomised, so sort the keys for stable output.
- There are no set operators; the loops are short and explicit.
:::
