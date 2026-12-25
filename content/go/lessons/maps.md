---
title: Maps in Go
description: How to store and look up values by key, the comma-ok form that tells a missing key from a zero value, and why ranging a map gives a different order every run.
kind: lesson
track: go
block: C · Data structures
order: 18
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A map stores values under keys and looks them up in roughly constant time. Reading a missing key gives the zero value rather than an error, so use the comma-ok form to tell absent from zero, and sort the keys yourself if you need a stable order.
faq:
  - question: Why does reading a missing key not fail?
    answer: Because Go has no exceptions and a zero value is always available. It returns that instead, which is convenient for counters and dangerous everywhere else — hence the comma-ok form.
  - question: Why is the iteration order random?
    answer: Because the Go runtime deliberately randomises the starting point, to stop code depending on an order the language does not promise. It is a feature, and it is the only way to catch that bug early.
  - question: Can I use any type as a key?
    answer: Any comparable type — numbers, strings, booleans, pointers, arrays and structs of those. Slices, maps and functions cannot be keys, because they cannot be compared with ==.
  - question: Why does writing to a map panic sometimes?
    answer: Because a nil map can be read but not written. Declaring var m map[string]int gives nil, so you must make it with make or a literal before assigning.
---

A map stores values under keys. Looking one up takes roughly the same time whether
it holds ten entries or ten million.

:::syntax
```go main.go
m := make(map[string]int)      // or map[string]int{}
m["a"] = 1
v := m["b"]                    // 0 — the ZERO VALUE, not an error
v, ok := m["b"]                // ok tells you whether it was there
delete(m, "a")
```
:::

:::warning
A missing key gives the **zero value**, so `if m["k"] != 0` cannot tell absent
from zero. Use the two-value form.
:::

## Making and using one

```go main.go
package main

import "fmt"

func main() {
	ages := map[string]int{"ana": 31, "ravi": 24}

	ages["mei"] = 29
	ages["ana"] = 32

	fmt.Println(ages["ravi"], len(ages))
	fmt.Println(ages)
}
```

```output
24 3
map[ana:32 mei:29 ravi:24]
```

Three entries, not four — assigning to `"ana"` replaced the existing value. A key
appears once or not at all.

## A missing key gives the zero value

```go main.go
package main

import "fmt"

func main() {
	ages := map[string]int{"ana": 31}

	fmt.Println(ages["nobody"])

	value, ok := ages["nobody"]
	fmt.Println(value, ok)

	value2, ok2 := ages["ana"]
	fmt.Println(value2, ok2)
}
```

```output
0
0 false
31 true
```

Reading a key that is not there returns `0`, not an error. That is fine for counting
and misleading everywhere else — you cannot tell "absent" from "present and zero".

The second return value, conventionally called `ok`, is how you tell:

```go main.go
package main

import "fmt"

func main() {
	scores := map[string]int{"ana": 0}

	if _, ok := scores["ana"]; ok {
		fmt.Println("ana has a score, and it is", scores["ana"])
	}

	if _, ok := scores["ravi"]; !ok {
		fmt.Println("ravi has no score at all")
	}
}
```

```output
ana has a score, and it is 0
ravi has no score at all
```

## Deleting, and the nil map

```go main.go
package main

import "fmt"

func main() {
	m := map[string]int{"a": 1, "b": 2}

	delete(m, "a")
	fmt.Println(len(m), m)

	delete(m, "not there")
	fmt.Println(len(m))

	var empty map[string]int
	fmt.Println(empty == nil, len(empty), empty["x"])
}
```

```output
1 map[b:2]
1
true 0 0
```

`delete` on a key that is not there does nothing, with no error.

A `nil` map can be **read** from — `len` and lookups work. Writing to one panics,
which is lesson 30's territory and one of the most common Go runtime failures.

## Ranging gives a random order

```go main.go
package main

import (
	"fmt"
	"sort"
)

func main() {
	m := map[string]int{"c": 3, "a": 1, "b": 2}

	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)

	for _, k := range keys {
		fmt.Println(k, m[k])
	}
}
```

```output
a 1
b 2
c 3
```

That example sorts the keys because **ranging a map directly gives a different order
on different runs**. Not an unspecified order that happens to be stable — a
genuinely different one, because the runtime randomises where iteration starts.

So this is reliable:

```go main.go
package main

import "fmt"

func main() {
	m := map[string]int{"c": 3, "a": 1, "b": 2}
	fmt.Println(m)
}
```

```output
map[a:1 b:2 c:3]
```

`fmt.Println` on a map **sorts the keys** before printing, since Go 1.12. So printing
a whole map is stable, and ranging one is not. Those two facts sitting side by side
are what makes this confusing, and knowing which you are doing is the whole battle.

## Why it works

A map turns the key into a number — a **hash** — and uses it to decide which bucket
the value sits in. Finding a value is arithmetic plus a short scan, not a search, so
the size of the map barely matters.

Two consequences follow.

**Keys must be comparable.** A slice cannot be a key, because `==` is not defined for
slices and the map needs it to resolve collisions within a bucket. Numbers, strings,
booleans, pointers, and arrays or structs of comparable things are all fine.

**There is no natural order.** Buckets are filled by hash, which bears no relation to
insertion order or sort order. Go could have iterated buckets in a fixed sequence,
which would look stable until a resize changed it — so instead it randomises the
start, making the absence of order obvious on the second run rather than in
production a year later.

That is a deliberate choice worth respecting: if your output depends on map order,
the randomisation has found a real bug.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Writing to a `nil` map | `assignment to entry in nil map`, at runtime | `make(map[string]int)` first |
| A plain lookup to test presence | Cannot tell absent from zero | `v, ok := m["k"]` |
| Depending on range order | It is deliberately randomised | Sort the keys |
| A slice as a key | Not comparable | Convert to a string or an array |
| `&m["k"]` | Does not compile — a resize may move it | Store a pointer as the value |

## Practice

```go main.go
package main

import "fmt"

func main() {
	counts := map[string]int{}
	for _, w := range []string{"a", "b", "a"} {
		counts[w]++
	}
	fmt.Println(counts)
}
```

<details><summary>Why does counts[w]++ work on the first sighting of each word?</summary>

Because reading a missing key gives `0`, so `counts["a"]++` on the first pass reads
zero, adds one, and stores one. This is the case where the zero-value behaviour is
exactly what you want — in Python the same code raises `KeyError`.

The output is `map[a:2 b:1]`, sorted, because `fmt.Println` sorts map keys.

</details>

```go main.go
package main

import "fmt"

func main() {
	var m map[string]int
	fmt.Println(m["x"])
	m["x"] = 1
}
```

<details><summary>Which line fails, and why not the one before it?</summary>

The assignment fails with `panic: assignment to entry in nil map`. The read above it
is fine — a nil map behaves like an empty one for reading, so `m["x"]` returns `0`.
Reading works, writing does not, and only `make` or a literal fixes it.

</details>

:::keypoints
- A missing key returns the zero value, never an error.
- `v, ok := m[k]` is the only way to tell absent from zero.
- A `nil` map reads fine and **panics** on write — create it with `make`.
- Range order is randomised on purpose, so sort the keys when order matters.
- Keys must be comparable, which rules out slices, maps and functions.
:::
