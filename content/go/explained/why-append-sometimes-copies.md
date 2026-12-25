---
title: Why append sometimes copies and sometimes does not
description: append grows a slice in place when there is capacity and allocates a new array when there is not — which decides whether another slice sees your change.
kind: concept
track: go
slug: why-append-sometimes-copies
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: append writes into the existing array when capacity allows and allocates a bigger one when it does not. Whether two slices still share memory therefore depends on capacity, which is invisible at the call site — and that is what makes slice aliasing bugs so hard to see.
related:
  - slices
  - copy-vs-reference
faq:
  - question: How much does append grow a slice by?
    answer: Roughly double for small slices, tapering to about 1.25x for large ones. The exact factor is an implementation detail and has changed between releases, so never rely on a specific capacity.
  - question: Why must I write s = append(s, x)?
    answer: Because append may return a slice pointing at a different array. Discarding the return value loses that, which is why Go rejects append as a standalone statement.
  - question: How do I stop append from touching a parent slice?
    answer: Cap the capacity with the three-index form, a[1:3:3], so there is no spare room and append is forced to allocate. Or hand over a copy made with slices.Clone.
  - question: Does this affect maps too?
    answer: No. A map variable is a pointer to a hash table, so growing a map never gives you a different map value. This is a slice-only hazard.
---

A slice is three words: a pointer to an array, a length, and a capacity. `append`
behaves differently depending on the third.

## With spare capacity, it writes in place

```go main.go
package main

import "fmt"

func main() {
	s := make([]int, 2, 5)
	fmt.Println(len(s), cap(s))

	before := &s[0]
	s = append(s, 99)
	after := &s[0]

	fmt.Println(len(s), cap(s))
	fmt.Println("same array:", before == after)
}
```

```output
2 5
3 5
same array: true
```

Capacity was 5 and length 2, so there was room. `append` wrote into the existing
array and returned a slice onto the same memory — the two addresses match.

## Without it, a new array

```go main.go
package main

import "fmt"

func main() {
	s := []int{1, 2, 3}
	fmt.Println(len(s), cap(s))

	before := &s[0]
	s = append(s, 4)
	after := &s[0]

	fmt.Println(len(s), cap(s))
	fmt.Println("same array:", before == after)
}
```

```output
3 3
4 6
same array: false
```

Length and capacity were both 3, so there was no room. `append` allocated a bigger
array, copied the three values across, and returned a slice onto the new one — so the
address of the first element changed, and capacity went from 3 to 6.

:::warning
Comparing element addresses is used here only to make the reallocation visible. Do not
write code that depends on it: the runtime is free to reuse the old memory, and
`&s[0]` on an empty slice panics. **Capacity** is the thing to reason about.
:::

## Why it matters: the aliasing bug

```go main.go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3, 4, 5}

	b := a[1:3]
	fmt.Println("b:", b, "len", len(b), "cap", cap(b))

	b = append(b, 777)

	fmt.Println("b:", b)
	fmt.Println("a:", a)
}
```

```output
b: [2 3] len 2 cap 4
b: [2 3 777]
a: [1 2 3 777 5]
```

Appending to `b` changed `a`.

`b` has length 2 and **capacity 4** — the capacity runs from where the slice starts to
the end of the parent's array. So `append` found room, wrote into the shared array at
the position just past `b`'s end, and overwrote `a`'s **fourth** element.

Now the same code where the parent is full:

```go main.go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3}

	b := a[1:3]
	fmt.Println("cap(b):", cap(b))

	b = append(b, 777)

	fmt.Println("b:", b)
	fmt.Println("a:", a)
}
```

```output
cap(b): 2
b: [2 3 777]
a: [1 2 3]
```

Identical code, and `a` is untouched — because this time `cap(b)` was 2, there was no
room, and `append` allocated.

**The same line of code is destructive or safe depending on a number you cannot see at
the call site.** That is the whole reason this bug is so hard to find.

## The fix: cap the capacity

```go main.go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3, 4, 5}

	b := a[1:3:3]
	fmt.Println("cap(b):", cap(b))

	b = append(b, 777)

	fmt.Println("b:", b)
	fmt.Println("a:", a)
}
```

```output
cap(b): 2
b: [2 3 777]
a: [1 2 3 4 5]
```

`a[1:3:3]` is the three-index form: low, high, and **max**. It sets capacity to
`3 - 1`, leaving no spare room, so `append` must allocate and the parent is safe.

Use it whenever you hand a sub-slice to code that might append.

## Growth, and why not to rely on it

```go main.go
package main

import "fmt"

func main() {
	var s []int
	last := 0

	for i := range 20 {
		s = append(s, i)
		if cap(s) != last {
			fmt.Printf("len %2d  cap %2d\n", len(s), cap(s))
			last = cap(s)
		}
	}
}
```

```output
len  1  cap  4
len  5  cap  8
len  9  cap 16
len 17  cap 32
```

Capacity doubles each time it runs out, so appending one at a time costs about one
copy per element overall rather than one per append.

Note the first line: appending once to a nil slice gives capacity **4**, not 1. Go
rounds a small allocation up to a size class, so the first few appends are free. This
is exactly the kind of detail to read and then not depend on — the doubling also
tapers for large slices, and the thresholds have changed between releases. Treat the
pattern as "grows geometrically" and nothing more precise.

When you know the final size, skip the regrowth:

```go main.go
package main

import "fmt"

func main() {
	s := make([]int, 0, 20)

	for i := range 20 {
		s = append(s, i)
	}

	fmt.Println(len(s), cap(s))
}
```

```output
20 20
```

One allocation instead of six, and `cap` ends exactly where you asked.

## The three rules

| Situation | `append` does | Other slices on the array |
|---|---|---|
| `len < cap` | writes in place | **see the change** |
| `len == cap` | allocates and copies | unaffected |
| Capped with `a[i:j:j]` | always allocates | always safe |

Always assign the result. Always assume sharing unless you capped it or copied it.
