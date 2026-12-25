---
title: "Go panic: slice bounds out of range"
description: Why a slice expression can reach further than an index can, what capacity has to do with it, and the three-index form that caps it.
kind: error
track: go
slug: slice-bounds-out-of-range
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A slice expression asked for a range the slice cannot provide. Slicing is checked against capacity rather than length, so the limits differ from indexing — and the message tells you which of the two it hit.
related:
  - index-out-of-range
  - nil-map-assignment
faq:
  - question: Why does the message sometimes say capacity and sometimes length?
    answer: Because slicing a slice is bounded by capacity, while slicing a string or an array is bounded by length. The word in the message tells you which rule applied.
  - question: Why can I slice past the length but not index past it?
    answer: Because the spare capacity is already allocated and belongs to the same array, so extending the view is safe. Indexing past the length would read memory the slice does not claim to own.
  - question: Is s[5:2] an error?
    answer: Yes. The low bound may not exceed the high bound, and the message reports it as [5:2] so you can see the two are the wrong way round.
  - question: How do I slice safely when the length is unknown?
    answer: Clamp it — if n > len(s) { n = len(s) } before slicing. For the common case of taking at most n items, that one line removes the whole class of bug.
---

```go main.go
package main

import "fmt"

func main() {
	s := []int{1, 2, 3}
	fmt.Println(s[1:5])
}
```

```output
panic: runtime error: slice bounds out of range [:5] with capacity 3

goroutine 1 [running]:
main.main()
	./main.go:7
exit status 2
```

Note **capacity**, not length. That word is the first thing to read.

## Length or capacity, depending on what you slice

```go main.go
package main

import "fmt"

func main() {
	s := make([]int, 2, 5)
	fmt.Println(len(s), cap(s))

	fmt.Println(s[:4])
	fmt.Println(len(s[:4]), cap(s[:4]))
}
```

```output
2 5
[0 0 0 0]
4 5
```

`s[:4]` works on a slice of **length 2**, because the capacity is 5. The spare
capacity is already allocated and part of the same array, so extending the view onto
it is safe.

The last line is `len` and `cap` of the result: length 4 as asked for, and capacity
still 5 — the capacity runs from where the slice starts to the end of the array, so
re-slicing does not shrink it.

`s[3]` on that same slice panics with `index out of range [3] with length 2`.

| Expression | Checked against |
|---|---|
| `s[i]` | **length** |
| `s[a:b]` on a slice | **capacity** |
| `s[a:b]` on a string or array | **length** |
| `s[a:b:c]` | capacity, and `c` sets a new one |

## Cause 1 · taking the first n of something shorter

The most common version, and the fix is one line:

```go main.go
package main

import "fmt"

func firstN(s []int, n int) []int {
	if n > len(s) {
		n = len(s)
	}
	return s[:n]
}

func main() {
	nums := []int{1, 2, 3}

	fmt.Println(firstN(nums, 2))
	fmt.Println(firstN(nums, 10))
	fmt.Println(firstN(nil, 5))
}
```

```output
[1 2]
[1 2 3]
[]
```

Clamping `n` to `len(s)` handles every case including nil. Without it,
`firstN(nums, 10)` panics.

## Cause 2 · a string sliced by bytes

```go main.go
package main

import "fmt"

func main() {
	s := "héllo"
	fmt.Println(len(s))
	fmt.Println(s[:6])
	fmt.Printf("%q\n", s[:2])
}
```

```output
6
héllo
"h\xc3"
```

`len("héllo")` is 6 because `é` takes two bytes, so `s[:6]` is the whole string and
`s[:7]` would panic with `with length 6`.

Look at the last line. `s[:2]` did **not** panic, and it produced invalid UTF-8 — it
cut `é` in half. That is the worse failure, because it is silent. Convert to `[]rune`
when the boundaries must be characters.

## Cause 3 · the bounds the wrong way round

```go main.go
package main

import "fmt"

func main() {
	s := []int{1, 2, 3, 4, 5}

	lo, hi := 1, 3
	if lo > hi {
		lo, hi = hi, lo
	}
	fmt.Println(s[lo:hi])
}
```

```output
[2 3]
```

`s[3:1]` panics with `slice bounds out of range [3:1]`, printing both numbers so you
can see the inversion. When the bounds are computed, check them.

## The three-index form

```go main.go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3, 4, 5}

	capped := a[1:3:3]
	fmt.Println(len(capped), cap(capped))

	capped = append(capped, 99)
	fmt.Println("a is untouched:", a)
}
```

```output
2 2
a is untouched: [1 2 3 4 5]
```

`a[1:3:3]` sets the capacity as well as the length, so the result cannot see past
index 3. That both prevents this panic from reaching further than intended **and**
stops `append` overwriting the parent slice.

Use it whenever you hand a sub-slice to code that might append to it.
