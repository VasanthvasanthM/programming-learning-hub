---
title: Why Go randomises map iteration order
description: The runtime deliberately starts each range at a different point, to stop code depending on an order the language never promised — and fmt.Println sorts anyway.
kind: concept
track: go
slug: why-map-iteration-is-random
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: The runtime picks a random starting bucket for every range over a map, on purpose. Without it the order would look stable until a resize changed it, and code would quietly depend on something the specification does not guarantee.
related:
  - maps
  - sets
faq:
  - question: Is the order truly random or just unspecified?
    answer: Actively randomised. The runtime chooses a random start point on each range, so two loops over the same unchanged map in one program can differ.
  - question: Why does printing a map give sorted output then?
    answer: Because fmt sorts the keys before printing, since Go 1.12, specifically so that printed output is reproducible. That is a feature of fmt, not of maps.
  - question: How do I iterate in a fixed order?
    answer: Collect the keys into a slice, sort it, then range the slice. That is four lines and is the standard idiom.
  - question: Does this cost performance?
    answer: A negligible amount — one random number per range. The cost of sorting keys when you need order is yours to pay, and only where you need it.
---

Ranging a map gives a different order each time. This is deliberate.

## Proof

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	m := map[string]int{"a": 1, "b": 2, "c": 3, "d": 4, "e": 5}

	seen := map[string]bool{}

	for range 20 {
		var order strings.Builder
		for k := range m {
			order.WriteString(k)
		}
		seen[order.String()] = true
	}

	fmt.Println("distinct orders seen across 20 ranges:", len(seen) > 1)
}
```

```output
distinct orders seen across 20 ranges: true
```

Twenty loops over one unchanged map produced more than one ordering.

:::tip
The page asserts `len(seen) > 1` rather than printing the orders. A list of
randomised orders could not be a verified claim — which is exactly the point this
page is making.
:::

## But printing a map is stable

```go main.go
package main

import "fmt"

func main() {
	m := map[string]int{"zebra": 1, "apple": 2, "mango": 3}

	fmt.Println(m)
	fmt.Printf("%v\n", m)
}
```

```output
map[apple:2 mango:3 zebra:1]
map[apple:2 mango:3 zebra:1]
```

Sorted, and identical on every run.

This is **`fmt`'s** doing, not the map's. Since Go 1.12 the printing functions sort map
keys precisely so that output is reproducible — in tests, in logs, and on pages like
this one.

| What you do | Order |
|---|---|
| `fmt.Println(m)` | **sorted**, stable |
| `fmt.Printf("%v", m)` | **sorted**, stable |
| `for k := range m` | **randomised** |
| `for _, k := range sortedKeys` | yours |

Knowing which of those two you are doing is most of the battle. A page, a test or a log
line that prints the whole map is safe; one that builds its output in a `range` loop is
not.

## The fixed-order idiom

```go main.go
package main

import (
	"fmt"
	"sort"
)

func main() {
	stock := map[string]int{"pens": 12, "pads": 3, "ink": 7}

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
ink 7
pads 3
pens 12
```

Four lines, and it is the standard answer. `slices.Sorted(maps.Keys(m))` does the same
in one line on Go 1.23 and later.

## Why randomise rather than leave it unspecified

A map stores entries in buckets chosen by hash, which bears no relation to insertion
order or sort order. So the specification promises nothing.

Go could have iterated buckets in a fixed sequence anyway. That would have been
**worse**, and the reason is worth understanding:

- The order would look stable in development.
- Code and tests would come to depend on it.
- Then a map grows past a threshold, the buckets are redistributed, and the order
  changes — in production, months later, with no code change to blame.

Randomising the start makes the absence of order obvious on the **second run**, at the
cost of one random number per loop.

```go main.go
package main

import (
	"fmt"
	"sort"
)

func main() {
	scores := map[string]int{"c": 1, "a": 2, "b": 3}

	first := ""
	for k := range scores {
		first = k
		break
	}
	fmt.Println("took one key, which one is unpredictable:", len(first) == 1)

	keys := make([]string, 0, len(scores))
	for k := range scores {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	fmt.Println("the smallest key is always:", keys[0])
}
```

```output
took one key, which one is unpredictable: true
the smallest key is always: a
```

The first loop takes "a key" and which one varies. Taking one entry from a map and
treating it as *the* entry is a real bug this randomisation exposes immediately.

## Where it bites

| Pattern | Problem |
|---|---|
| Building a string in a `range` loop | Different output each run |
| `for k := range m { return k }` | Returns a different key each time |
| Comparing two maps by iterating both | The orders are independent |
| A test asserting range output | Passes and fails at random |
| Writing JSON from a `range` loop | Key order differs per run |

The last one is usually harmless, since JSON objects are unordered — but it breaks
byte-for-byte comparison of two documents. `encoding/json` sorts map keys when
marshalling, for the same reason `fmt` does.
