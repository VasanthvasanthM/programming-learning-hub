---
title: Indexing and slicing in Go
description: Reading one item with square brackets, taking a range with a colon, what the numbers mean at each end, and the three-index form that caps capacity.
kind: lesson
track: go
block: C · Data structures
order: 20
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Use s[i] for one item, counting from zero, and s[start:end] for a range where start is included and end is not. Both ends can be left out. Slicing shares memory with the original, and the three-index form s[a:b:c] limits the capacity so append cannot reach further.
faq:
  - question: Why is the end index excluded?
    answer: So that s[:i] and s[i:] together make the whole thing with no overlap, and so that end minus start is the length. Both make off-by-one errors much less likely once you are used to it.
  - question: Can I use a negative index like Python?
    answer: No. s[-1] does not compile. Use s[len(s)-1] for the last item, which is more typing and never ambiguous.
  - question: What does the third number in s[a:b:c] do?
    answer: It sets the capacity rather than the length, so the resulting slice cannot see past c. It is how you hand out a sub-slice that append cannot use to overwrite the parent.
  - question: Does slicing copy?
    answer: No. It makes a new length and pointer onto the same memory, which is why it costs nothing however large the data, and why writing to the result changes the original.
---

Square brackets read one item. A colon takes a range.

| Written | Gives |
| --- | --- |
| `s[i]` | One item — a **byte** for a string |
| `s[a:b]` | From `a`, **excluding** `b` |
| `s[:n]` / `s[n:]` | A clean split, nothing lost or repeated |
| `s[a:b:c]` | Also caps the **capacity**, so `append` cannot reach the parent |

:::warning
No negative indexes in Go. The last item is `s[len(s)-1]`.
:::

## One item

```go main.go
package main

import "fmt"

func main() {
	items := []string{"a", "b", "c", "d"}

	fmt.Println(items[0])
	fmt.Println(items[3])
	fmt.Println(items[len(items)-1])
}
```

```output
a
d
d
```

Counting starts at zero, so the last index is `len(s)-1`. There is **no negative
indexing** — `items[-1]` does not compile.

Going past the end panics:

```go main.go
package main

import "fmt"

func main() {
	items := []string{"a", "b", "c"}
	fmt.Println(items[3])
}
```

```output
panic: runtime error: index out of range [3] with length 3

goroutine 1 [running]:
main.main()
	./main.go:7
exit status 2
```

## A range

```go main.go
package main

import "fmt"

func main() {
	items := []string{"a", "b", "c", "d", "e"}

	fmt.Println(items[1:3])
	fmt.Println(items[:2])
	fmt.Println(items[3:])
	fmt.Println(items[:])
}
```

```output
[b c]
[a b]
[d e]
[a b c d e]
```

The rules:

- **start is included, end is not.** `items[1:3]` gives indexes 1 and 2.
- Leave out the start and it means 0. Leave out the end and it means `len`.
- Leave out both and you get the whole thing.

Two properties fall out of excluding the end, and both are useful:

- `end - start` is the length. `items[1:3]` has 2 items.
- `items[:i]` and `items[i:]` together make the whole thing, with nothing repeated
  and nothing missed.

## Slicing a string

```go main.go
package main

import "fmt"

func main() {
	s := "hello world"

	fmt.Println(s[:5])
	fmt.Println(s[6:])
	fmt.Println(len(s[6:]))
}
```

```output
hello
world
5
```

Slicing a string gives a string. Remember from lesson 15 that the numbers are
**byte** offsets, so slicing text that is not ASCII can cut a character in half.

## The third index

```go main.go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3, 4, 5}

	loose := a[1:3]
	fmt.Println(len(loose), cap(loose))

	capped := a[1:3:3]
	fmt.Println(len(capped), cap(capped))

	capped = append(capped, 99)
	fmt.Println("a after append:", a)
}
```

```output
2 4
2 2
a after append: [1 2 3 4 5]
```

`a[1:3]` has capacity 4 — it can see to the end of the array, so appending to it
overwrites `a`. `a[1:3:3]` caps the capacity at 2, so `append` has no room, allocates
a fresh array, and leaves `a` completely alone.

This is the fix for the slice-aliasing bug in lesson 16. Use it whenever you hand a
sub-slice to code that might append to it.

## Why it works

Indexing is arithmetic. A slice knows where its data starts and how wide each element
is, so `items[3]` is one multiplication and one addition — the same cost whatever the
index, and the reason the bounds check is the only part that can fail.

Slicing creates a new **view**: a pointer moved forward, and a new length. Nothing is
copied, which is why `s[:]` on a megabyte of data is free.

The three numbers set three different things:

```
a[low : high : max]
        len = high - low
        cap = max  - low
```

So `a[1:3]` leaves `max` as the array's end, giving capacity 4, while `a[1:3:3]` sets
it explicitly and gives capacity 2.

Bounds are checked at runtime, which is the trade Go makes against C: an index past
the end is a panic with a clear message rather than silently reading someone else's
memory. For a slice the check is against **length**; you cannot index into spare
capacity even though it is allocated.

One asymmetry worth knowing: you can *slice* up to `cap`, but only *index* up to
`len`. So on a slice of length 2 and capacity 4, `s[3]` panics while `s[:4]` is
legal.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting the end index to be included | `s[0:2]` gives two items | The stop is excluded |
| Using `s[-1]` | Does not compile | `s[len(s)-1]` |
| Indexing an empty slice | Panics | Check `len` first |
| Handing out `a[1:3]` to something that appends | It can overwrite the parent | `a[1:3:3]` |
| Slicing non-ASCII text by byte | Cuts characters in half | Convert to `[]rune` |

## Practice

```go main.go
package main

import "fmt"

func main() {
	s := []int{10, 20, 30, 40, 50}
	fmt.Println(s[1:4], len(s[1:4]))
}
```

<details><summary>What is printed?</summary>

`[20 30 40] 3`. Index 1 is included and index 4 is not, so you get indexes 1, 2 and
3 — and the length is `4 - 1`, which is 3.

</details>

```go main.go
package main

import "fmt"

func main() {
	s := make([]int, 2, 5)
	fmt.Println(len(s), cap(s))
	fmt.Println(s[:4])
	fmt.Println(s[3])
}
```

<details><summary>Which of those two lines fails?</summary>

The last one. `s[:4]` is legal because you may slice up to the capacity of 5, and it
gives `[0 0 0 0]`. But `s[3]` panics with `index out of range [3] with length 2`,
because indexing is checked against **length**, not capacity.

Slicing reaches into spare capacity; indexing does not.

</details>

:::keypoints
- A slice expression excludes its end, so its length is `b - a`.
- Go has no negative indexes.
- A sub-slice shares the backing array — `append` through it can overwrite the parent.
- The three-index form `a[lo:hi:max]` caps the capacity and prevents that.
- String indexing gives bytes; use `[]rune` for characters.
:::
