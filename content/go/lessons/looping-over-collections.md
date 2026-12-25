---
title: Looping over collections in Go
description: One range keyword walks slices, maps, strings and channels — with different pairs of values for each, and one shared trap about copies.
kind: lesson
track: go
block: C · Data structures
order: 21
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: range walks every collection Go has. It gives index and value for a slice, key and value for a map, byte offset and character for a string, and just the value for a channel. The second value is always a copy, so assigning to it changes nothing.
faq:
  - question: What exactly does range give me for each type?
    answer: A slice or array gives index and element, a map gives key and value, a string gives byte offset and rune, and a channel gives only the value. An integer gives just the counter, from Go 1.22 onwards.
  - question: Why does changing the loop value not change the collection?
    answer: Because range copies each element into the loop variable. Writing to that copy is discarded at the end of the pass. Assign through the index instead, as in items[i] = x.
  - question: Can I skip the value and take only the key?
    answer: Yes. for k := range m takes the first value alone, and you never need a trailing underscore. Use for _, v := range to take only the second.
  - question: Is it safe to delete from a map while ranging it?
    answer: Yes, deleting is explicitly allowed and an entry removed before it is reached will not appear. Adding during a range is not safe, since the new key may or may not show up.
---

One keyword, `range`, walks every collection in Go. What changes is the pair of
values it hands you.

:::syntax
```go main.go
for i, v := range slice    // index, element
for k, v := range myMap    // key, value
for i, r := range text     // byte offset, character
for v := range channel     // value only
for i := range 5           // counter only, Go 1.22+
```
:::

| Over | First value | Second value |
|---|---|---|
| slice, array | index | element (a copy) |
| map | key | value (a copy) |
| string | byte offset | `rune` |
| channel | value | — |
| integer | counter | — |

## Slices

```go main.go
package main

import "fmt"

func main() {
	items := []string{"pens", "pads"}

	for i, v := range items {
		fmt.Println(i, v)
	}

	for _, v := range items {
		fmt.Println(v)
	}

	for i := range items {
		fmt.Println(i)
	}
}
```

```output
0 pens
1 pads
pens
pads
0
1
```

Three shapes: both values, value only with `_`, or index only by naming one
variable. There is no trailing `_` needed for the last.

## Maps

```go main.go
package main

import (
	"fmt"
	"sort"
)

func main() {
	stock := map[string]int{"pens": 12, "pads": 3}

	keys := make([]string, 0, len(stock))
	for k := range stock {
		keys = append(keys, k)
	}
	sort.Strings(keys)

	for _, k := range keys {
		fmt.Println(k, stock[k])
	}
}
```

```output
pads 3
pens 12
```

The keys are collected and sorted first, because ranging a map directly gives a
different order each run. Lesson 18 covers why.

## Strings

```go main.go
package main

import "fmt"

func main() {
	for i, r := range "héllo" {
		fmt.Println(i, string(r), r)
	}
}
```

```output
0 h 104
1 é 233
3 l 108
4 l 108
5 o 111
```

The offsets go 0, 1, then **3** — `é` took two bytes. The second value is a `rune`,
which is why printing it without `string(...)` gives a number.

:::warning
`for i := range text` gives **byte offsets**, not character positions, and they are
not consecutive for non-English text. `text[i]` at those offsets is a single byte.
:::

## The shared trap: the value is a copy

```go main.go
package main

import "fmt"

func main() {
	nums := []int{1, 2, 3}

	for _, v := range nums {
		v *= 10
	}
	fmt.Println("after assigning to v:", nums)

	for i := range nums {
		nums[i] *= 10
	}
	fmt.Println("after assigning through i:", nums)
}
```

```output
after assigning to v: [1 2 3]
after assigning through i: [10 20 30]
```

The first loop multiplied a copy and threw it away. The second wrote through the
index. Nothing warns you about the first.

The same applies to structs, and there it bites harder:

```go main.go
package main

import "fmt"

type item struct {
	Name  string
	Count int
}

func main() {
	items := []item{{"pens", 1}, {"pads", 2}}

	for _, it := range items {
		it.Count = 99
	}
	fmt.Println(items)

	for i := range items {
		items[i].Count = 99
	}
	fmt.Println(items)
}
```

```output
[{pens 1} {pads 2}]
[{pens 99} {pads 99}]
```

## Why it works

`range` evaluates the collection once, then on each pass **assigns** the current
entry into your loop variables. Assignment in Go copies, so `v` is a copy of the
element rather than a reference to it.

That single rule explains everything above. It also explains why `for i := range`
then writing `items[i]` works: the index is enough to reach the real element, where
the copy is not.

Two more consequences worth knowing:

- **Copying a large struct per pass costs something.** For a slice of big structs,
  `for i := range items` and then `items[i].Field` avoids the copy as well as
  allowing writes.
- **The loop variable is fresh on every pass** since Go 1.22, so capturing it in a
  closure or taking its address behaves as you would expect. Older articles tell you
  to write `v := v` at the top of the body; that is no longer needed.

A map is the one collection where mutation during a range is partly defined:
**deleting is safe**, and an entry you remove before reaching it will not appear.
Adding is not — the new key may or may not be visited in the same loop.

:::keypoints
- `range` gives index and value for slices, key and value for maps.
- The second value is always a **copy** — assign through the index to change
  anything.
- String offsets are bytes and may skip; the character is a `rune`.
- Map order is randomised; sort the keys when order matters.
- The loop variable is per-pass since Go 1.22, so `v := v` is obsolete.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assigning to the `range` value | Changes a copy, silently | `items[i] = x` |
| Taking both values and using one | `declared and not used` | `for _, v` or `for i` |
| Trusting map range order | Differs every run | Collect and sort the keys |
| Reading string offsets as character positions | They skip for non-ASCII | `[]rune(s)`, or use the rune |
| Adding to a map while ranging it | The new key may or may not appear | Collect first, then add |

## Practice

```go main.go
package main

import "fmt"

func main() {
	names := []string{"ana", "ravi"}
	for _, n := range names {
		n = "changed"
	}
	fmt.Println(names)
}
```

<details><summary>What is printed?</summary>

`[ana ravi]`. `n` is a copy of each element, so assigning to it changes nothing and
the slice is untouched. It also compiles cleanly, because `n` *is* used — by the
assignment — which is what makes this bug so quiet.

To change the slice, write `names[i] = "changed"` using `for i := range names`.

</details>

```go main.go
package main

import "fmt"

func main() {
	total := 0
	for i := range 4 {
		total += i
	}
	fmt.Println(total)
}
```

<details><summary>What is printed?</summary>

`6`. Ranging an integer counts from `0` up to **one less** than the number, so `i`
takes 0, 1, 2 and 3, and those add to 6. It is not 1 to 4, which is the usual first
guess.

</details>
