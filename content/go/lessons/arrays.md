---
title: Arrays in Go, and how they differ from slices
description: Go's fixed-length array is a value, not a reference — it copies on assignment, its length is part of its type, and that is why slices exist.
kind: lesson
track: go
block: C · Data structures
order: 17
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: An array has a fixed length that is part of its type, so [3]int and [4]int are different types. Assigning an array copies every element, unlike a slice, which shares. Use slices for almost everything and arrays only when the size is genuinely fixed.
faq:
  - question: When should I use an array rather than a slice?
    answer: Almost never in everyday code. Use one when the length is genuinely fixed and part of the meaning — an RGB colour, a 16-byte checksum, a chessboard — or when you want copy-on-assignment behaviour deliberately.
  - question: Why is the length part of the type?
    answer: Because the compiler has to know exactly how much space the value occupies in order to copy it. That is what makes an array a value rather than a reference, and it is why a function taking [3]int will not accept [4]int.
  - question: Does Go have tuples?
    answer: No. Multiple return values cover the common case, and a small struct covers the rest with the advantage of named fields. An array is not a tuple either, since every element must be the same type.
  - question: Can I compare arrays with ==?
    answer: Yes, if the element type is comparable — it compares element by element. Slices cannot be compared with == at all, which is one of the few places arrays are more convenient.
---

An array has a **fixed length**, and that length is part of its type. This one fact
explains everything else about it.

| | Array `[3]int` | Slice `[]int` |
| --- | --- | --- |
| Length | Part of the **type** | Not part of the type |
| `b := a` | **Copies** everything | Shares the backing array |
| Comparable with `==` | Yes | No |
| Can grow | No | `append` |
| Use in a parameter | Almost never | Almost always |

:::warning
The number inside the brackets is what makes it an array, and it changes
**everything** about the behaviour.
:::

## Declaring one

```go main.go
package main

import "fmt"

func main() {
	var grid [3]int
	fmt.Println(grid, len(grid))

	colours := [3]string{"red", "green", "blue"}
	fmt.Println(colours)

	counted := [...]int{1, 2, 3, 4}
	fmt.Println(counted, len(counted))
}
```

```output
[0 0 0] 3
[red green blue]
[1 2 3 4] 4
```

`var grid [3]int` gives three zero values immediately — no `make`, no `append`,
nothing to initialise. `[...]` lets the compiler count the literal for you.

Note the difference from a slice at a glance: `[3]int` has a number in the brackets,
`[]int` does not.

## Arrays copy

This is the behaviour that catches people:

```go main.go
package main

import "fmt"

func main() {
	a := [3]int{1, 2, 3}
	b := a

	b[0] = 100

	fmt.Println("a:", a)
	fmt.Println("b:", b)
}
```

```output
a: [1 2 3]
b: [100 2 3]
```

`b := a` copied all three elements. The same code with slices leaves both names
pointing at one array, and changing `b` changes `a`.

The same applies when you pass an array to a function — it receives a copy, so a
large array is an expensive argument.

## The length is part of the type

```go main.go
package main

import "fmt"

func total(nums [3]int) int {
	sum := 0
	for _, n := range nums {
		sum += n
	}
	return sum
}

func main() {
	fmt.Println(total([3]int{1, 2, 3}))
	fmt.Println(total([4]int{1, 2, 3, 4}))
}
```

```output
# command-line-arguments
./main.go:15:20: cannot use [4]int{…} (value of type [4]int) as [3]int value in argument to total
```

`[3]int` and `[4]int` are **different types**. A function taking one will not accept
the other, and there is no way to write "an array of any length".

That limitation is the whole reason slices exist. A function taking `[]int` accepts
any length, because a slice's length is data rather than type.

## Arrays can be compared

```go main.go
package main

import "fmt"

func main() {
	a := [3]int{1, 2, 3}
	b := [3]int{1, 2, 3}
	c := [3]int{1, 2, 4}

	fmt.Println(a == b, a == c)
}
```

```output
true false
```

`==` compares element by element. Slices cannot be compared this way at all — `s1 ==
s2` is a compile error — so this is one of the few places an array is more
convenient.

## Why it works

An array **is** its elements. A `[3]int` is twenty-four bytes holding three numbers,
with no pointer and no indirection. A slice is three words *describing* where
elements live somewhere else.

Everything follows:

| | Array | Slice |
|---|---|---|
| Length | in the type | in the value |
| Assignment | copies all elements | copies the view |
| Pass to a function | copies | shares |
| `==` | works | compile error |
| Grow it | cannot | `append` |
| Zero value | usable, all zeros | `nil`, still usable |

The reason the compiler needs the length in the type is that it must know the size
to copy it. Once the size is in the type, "array of any length" becomes
unexpressible, and you need a second construct for the common case. That second
construct is the slice, and it is built *on* an array — `make([]int, 3)` allocates an
array and hands you a view onto it.

So the practical rule is: **reach for a slice; use an array when the size is part of
the meaning.** An RGB colour is `[3]uint8`. A SHA-256 digest is `[32]byte`. A list of
users is `[]User`.

One place arrays appear without being asked for: `sha256.Sum256` returns `[32]byte`
precisely so the result is a value you can compare and use as a map key, neither of
which a slice allows.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `b := a` to share | Arrays copy; slices share | Use a slice |
| `[3]int` in a function parameter | Locks the caller to exactly three | `[]int` |
| Passing a large array to a function | Every call copies the whole thing | A slice, or a pointer |
| Confusing `[3]int{...}` with `[]int{...}` | Entirely different behaviour | The number makes it an array |
| `append` to an array | Not possible — the length cannot change | A slice |

## Practice

```go main.go
package main

import "fmt"

func main() {
	a := [2]string{"x", "y"}
	b := a
	b[0] = "z"
	fmt.Println(a[0], b[0])
}
```

<details><summary>What is printed?</summary>

`x z`. `b := a` copied both elements, so changing `b[0]` left `a` untouched. Had
these been slices — `[]string{"x", "y"}` — both would print `z`, because a slice
assignment shares the data.

</details>

```go main.go
package main

import "fmt"

func main() {
	s := []int{1, 2}
	t := []int{1, 2}
	fmt.Println(s == t)
}
```

<details><summary>Why does this not compile?</summary>

Slices cannot be compared with `==`, only against `nil`, so this is
`invalid operation: s == t (slice can only be compared to nil)`. Compare them with
`slices.Equal(s, t)` from the standard library, or convert to arrays if the length
is fixed.

</details>

:::keypoints
- An array's length is part of its type, so `[3]int` and `[4]int` are different types.
- Assigning or passing an array **copies** every element.
- Arrays are comparable with `==`; slices are not.
- Almost all Go code uses slices; arrays appear mainly as a slice's backing store.
:::
