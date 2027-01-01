---
title: "Go panic: index out of range"
description: What the two numbers in the message tell you, why length and capacity are checked differently, and the off-by-one that causes most of these.
kind: error
track: go
slug: index-out-of-range
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You read or wrote a position that does not exist. The message gives the index you asked for and the length available, so the fix is usually an off-by-one — the last valid index is len(s)-1, not len(s).
related:
  - slice-bounds-out-of-range
  - nil-map-assignment
  - integer-divide-by-zero
faq:
  - question: What do the two numbers mean?
    answer: The first is the index you asked for and the second is the length of the slice. index out of range [3] with length 3 means valid indexes were 0, 1 and 2.
  - question: Why does an empty slice panic on index 0?
    answer: Because length zero means there are no valid indexes at all. Check len(s) > 0 before indexing, or range over it instead.
  - question: Can I index into spare capacity?
    answer: No. Indexing is checked against length, not capacity, so a slice of length 2 and capacity 5 panics on s[3]. Slicing with s[:4] is allowed, which is the asymmetry that surprises people.
  - question: Is this a compile error for arrays?
    answer: For a constant index on a fixed-size array, yes — the compiler catches it. For a slice, or a variable index, it can only be checked while running.
---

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

The message is unusually helpful. **`[3]`** is what you asked for, **`length 3`** is
what exists — so the valid indexes were 0, 1 and 2.

## Cause 1 · the off-by-one

Counting from zero means the last index is `len(s)-1`:

```go main.go
package main

import "fmt"

func main() {
	items := []string{"a", "b", "c"}

	fmt.Println(items[len(items)-1])

	for i := 0; i < len(items); i++ {
		fmt.Print(items[i], " ")
	}
	fmt.Println()
}
```

```output
c
a b c
```

Note `i < len(items)`, not `i <= len(items)`. That single character is the most common
source of this panic.

Better still, let `range` do the counting:

```go main.go
package main

import "fmt"

func main() {
	for i, v := range []string{"a", "b", "c"} {
		fmt.Println(i, v)
	}
}
```

```output
0 a
1 b
2 c
```

`range` cannot go out of range. If you are indexing manually, ask whether you need to.

## Cause 2 · an empty slice

```go main.go
package main

import "fmt"

func first(items []string) string {
	if len(items) == 0 {
		return ""
	}
	return items[0]
}

func main() {
	fmt.Printf("%q\n", first([]string{"a"}))
	fmt.Printf("%q\n", first(nil))
	fmt.Printf("%q\n", first([]string{}))
}
```

```output
"a"
""
""
```

A nil slice and an empty slice both have length zero, and `items[0]` panics on both.
Guard with `len`.

## Cause 3 · a missing map key giving an empty slice

This one lands a line away from its cause:

```go main.go
package main

import "fmt"

func main() {
	groups := map[string][]int{"a": {1, 2}}

	fmt.Println(groups["a"][0])

	missing := groups["zzz"]
	fmt.Println("missing is nil:", missing == nil, "length:", len(missing))
}
```

```output
1
missing is nil: true length: 0
```

`groups["zzz"]` returns the zero value for `[]int`, which is nil — no error, no
warning. Then `groups["zzz"][0]` panics with `length 0`, and the message points at
the index while the real cause is the missing key.

The `length 0` in the message is the clue.

## Cause 4 · indexing into spare capacity

```go main.go
package main

import "fmt"

func main() {
	s := make([]int, 2, 5)

	fmt.Println(len(s), cap(s))
	fmt.Println(s[:4])
}
```

```output
2 5
[0 0 0 0]
```

`s[:4]` is legal — **slicing** is checked against capacity. But `s[3]` would panic
with `length 2`, because **indexing** is checked against length.

That asymmetry is deliberate: the spare capacity is allocated but not part of the
slice, so reading it would expose memory the slice does not own.

## What the compiler can and cannot catch

```go main.go
package main

func main() {
	var arr [3]int
	_ = arr[5]
}
```

```output
# command-line-arguments
./main.go:5:10: invalid argument: index 5 out of bounds [0:3]
```

For a **fixed-size array with a constant index**, this is a compile error — the
length is part of the type, so the compiler knows. For a slice, or any variable index,
it can only be checked at runtime.

## Reading the message

| Message | Means |
|---|---|
| `index out of range [3] with length 3` | asked for 3, valid are 0–2 |
| `index out of range [0] with length 0` | the slice is empty or nil |
| `index out of range [-1]` | a computed index went negative |
| `slice bounds out of range [:5] with capacity 3` | a slice expression, not an index |

A negative index usually means an arithmetic result such as `len(s)-1` on an empty
slice — which is `-1`.
