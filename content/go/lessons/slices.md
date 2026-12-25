---
title: Slices in Go
description: Go's everyday list type — how append grows a slice, what capacity means, and why two slices can share the same memory without you noticing.
kind: lesson
track: go
block: C · Data structures
order: 16
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A slice is Go's growable list. Make one with a literal or with make, add to it with append, and read its size with len. A slice is a view onto an array, so two slices can share memory and changing one can change the other.
faq:
  - question: What is the difference between len and cap?
    answer: len is how many items the slice holds; cap is how many it can hold before append has to allocate a bigger array. You rarely read cap, but it explains why append sometimes copies and sometimes does not.
  - question: Why must I write s = append(s, x)?
    answer: Because append may allocate a new array and return a different slice. Discarding the return value loses the result, which is why the compiler rejects append as a standalone statement.
  - question: How do I copy a slice properly?
    answer: With copy(dst, src) into a slice you made yourself, or append([]int(nil), src...). Plain assignment copies only the view, so both names still point at the same data.
  - question: Is a nil slice usable?
    answer: Yes. len and range both work on it and append grows it, so there is no need to initialise a slice before using it. Only indexing a nil slice fails.
---

A slice is Go's everyday list. It grows, it has a length, and it is what you reach
for whenever you would reach for an array in another language.

| | `len` | `cap` |
| --- | --- | --- |
| Means | How many are in there | How many fit before a reallocation |

:::warning
`append` returns a new slice header — you **must** assign it:
`s = append(s, x)`. And when capacity is exceeded it copies to a new array, so
the old shared view stops seeing your changes.
:::

## Making and growing

```go main.go
package main

import "fmt"

func main() {
	items := []string{"pens", "pads"}
	items = append(items, "ink")

	fmt.Println(items, len(items))

	var empty []int
	fmt.Println(empty == nil, len(empty))

	empty = append(empty, 1)
	fmt.Println(empty)
}
```

```output
[pens pads ink] 3
true 0
[1]
```

Two things worth noticing:

- `append` **returns** the new slice, so you assign it back. Writing
  `append(items, "ink")` on its own is a compile error.
- A `nil` slice works. `len`, `range` and `append` all accept it, so you never have
  to initialise one first.

## Capacity, and why append sometimes copies

```go main.go
package main

import "fmt"

func main() {
	s := []int{1, 2, 3}
	fmt.Println(len(s), cap(s))

	s = append(s, 4)
	fmt.Println(len(s), cap(s), s)
}
```

```output
3 3
4 6 [1 2 3 4]
```

The slice held 3 and could hold 3. Appending a fourth meant there was no room, so Go
allocated a **bigger array**, copied everything across, and returned a slice onto the
new one. Capacity went from 3 to 6.

That reallocation is the thing to understand, because it decides whether two slices
still share memory.

## Two slices, one array

```go main.go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3, 4, 5}
	b := a[1:3]

	fmt.Println(b, len(b), cap(b))

	b[0] = 99
	fmt.Println("a is now", a)
}
```

```output
[2 3] 2 4
a is now [1 99 3 4 5]
```

`b` is a **view** onto `a`, not a copy. Writing `b[0]` wrote into `a`.

Note `cap(b)` is 4, not 2 — the capacity runs from where the slice starts to the end
of the underlying array. Which sets up the real trap:

```go main.go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3, 4, 5}
	c := a[1:3]

	c = append(c, 777)

	fmt.Println("c:", c)
	fmt.Println("a:", a)
}
```

```output
c: [2 3 777]
a: [1 2 3 777 5]
```

Appending to `c` overwrote element 3 of `a`. There was spare capacity, so `append`
did not allocate — it wrote into the array both slices share, and `a`'s fourth item
was collateral damage.

This is the single most expensive Go bug for newcomers, because nothing warns you
and the symptom appears far away from the cause.

## Copying properly

```go main.go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3}

	shallow := a
	shallow[0] = 99
	fmt.Println("after assignment:", a)

	proper := make([]int, len(a))
	copy(proper, a)
	proper[1] = -1

	fmt.Println("a:", a, "proper:", proper)
}
```

```output
after assignment: [99 2 3]
a: [99 2 3] proper: [99 -1 3]
```

Plain assignment copies the **view**: three words describing where the data is. Both
names then point at the same items.

`copy` into a slice you allocated yourself is a real copy. `append([]int(nil), a...)`
does the same in one line.

## Why it works

A slice is three words: a pointer to an array, a length, and a capacity.

```
a := []int{1,2,3,4,5}     ptr -> [1 2 3 4 5]   len 5   cap 5
b := a[1:3]               ptr -> ....[2 3]     len 2   cap 4
```

Everything above follows from that:

- **Assignment copies the three words, not the array.** So two names, one array.
- **Slicing makes a new pointer and length onto the same array.** Free, whatever the
  size.
- **`append` checks capacity.** Room left, and it writes in place, visible to
  everything sharing that array. No room, and it allocates a new array and copies —
  after which the two slices are independent.

That last point is why the bug is so slippery: **whether `append` affects another
slice depends on capacity**, which is invisible at the call site. The same code is
safe with a full slice and destructive with a slice that has room.

Two habits that avoid it entirely:

- Always use the result: `s = append(s, x)`.
- When you hand a sub-slice to something that might append, give it a copy, or use
  the three-index form `a[1:3:3]` which caps the capacity so `append` is forced to
  allocate.

Growth itself is amortised: Go roughly doubles capacity for small slices, so
appending one at a time costs about one copy per item overall rather than one per
append. When you know the final size, `make([]int, 0, n)` skips the regrowing
altogether.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `append` without assigning the result | Does not compile, or silently changes nothing useful | `s = append(s, x)` |
| Assuming assignment copies | `b := a` shares the data | `copy(b, a)` |
| Appending to a sub-slice | It can overwrite the parent | Cap it: `a[1:3:3]` |
| Indexing a nil slice | `len` and `range` are fine; `s[0]` panics | Check `len` |
| Reading `cap` as "how many are in there" | That is `len` | `cap` is the allocated room |

## Practice

```go main.go
package main

import "fmt"

func main() {
	s := make([]int, 3)
	s = append(s, 1)
	fmt.Println(s, len(s))
}
```

<details><summary>What is printed?</summary>

`[0 0 0 1] 4`. `make([]int, 3)` creates three items already set to the zero value,
and `append` adds a fourth after them. To get `[1]` you want
`make([]int, 0, 3)` — length zero, capacity three.

This is the most common `make` mistake.

</details>

```go main.go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3, 4}
	b := a[:2]
	b = append(b, 99)
	fmt.Println(a, b)
}
```

<details><summary>What happens to a?</summary>

`a` becomes `[1 2 99 4]` and `b` is `[1 2 99]`. `b` had capacity 4, so `append` had
room and wrote into the shared array, replacing `a`'s third item. Writing
`b := a[:2:2]` would have forced a fresh array and left `a` alone.

</details>

:::keypoints
- A slice is a header — pointer, length, capacity — over a backing array.
- `append` may reallocate, so always assign its result back.
- Two slices can share one array, which is both the power and the trap.
- `copy(dst, src)` is the explicit way to get independent data.
- The three-index slice caps capacity so `append` cannot reach the parent.
:::
