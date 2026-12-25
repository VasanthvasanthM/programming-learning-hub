---
title: Variadic functions in Go
description: Taking any number of arguments with three dots, spreading a slice into a call, and the aliasing trap where the function can modify the caller's slice.
kind: lesson
track: go
block: D · Functions
order: 27
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Put three dots before the type of the last parameter and it accepts any number of arguments, arriving as a slice. Spread an existing slice into such a call with three dots after it. Only the last parameter can be variadic.
faq:
  - question: Can a variadic parameter go anywhere in the list?
    answer: Only last. Anything after it could never be matched, since the variadic part swallows every remaining argument, so the compiler rejects it.
  - question: What arrives when no arguments are passed?
    answer: A nil slice. len is 0 and range does nothing, so the usual code needs no special case — but comparing it to an empty slice with == will not compile.
  - question: Does spreading a slice copy it?
    answer: No. f(s...) passes the same slice, so the function can modify the caller's elements. Passing arguments individually does create a new slice.
  - question: Can I mix spreading and individual arguments?
    answer: No. f(a, s...) does not compile — it is either all individual values or one spread slice. Build a combined slice first with append.
---

Three dots before the type of the **last** parameter makes a function take any number
of arguments.

:::syntax
```go
func sum(nums ...int) int      // declare: nums arrives as []int
sum(1, 2, 3)                   // call with individual values
sum(existingSlice...)          // spread a slice into the call
sum()                          // legal; nums is nil
```
:::

## Taking any number

```go main.go
package main

import "fmt"

func sum(nums ...int) int {
	total := 0
	for _, n := range nums {
		total += n
	}
	return total
}

func main() {
	fmt.Println(sum())
	fmt.Println(sum(1, 2, 3))
	fmt.Println(sum(4, 5))
}
```

```output
0
6
9
```

Inside the function `nums` is an ordinary `[]int`. With no arguments it is `nil`,
which `range` handles without a special case.

## With a fixed parameter first

```go main.go
package main

import "fmt"

func join(separator string, parts ...string) string {
	out := ""
	for i, p := range parts {
		if i > 0 {
			out += separator
		}
		out += p
	}
	return out
}

func main() {
	fmt.Println(join("-", "a", "b", "c"))
	fmt.Println(join("-"))
}
```

```output
a-b-c

```

Fixed parameters come first, the variadic one last. `join("-")` produced an empty
line, since there were no parts.

## Spreading a slice

```go main.go
package main

import "fmt"

func sum(nums ...int) int {
	total := 0
	for _, n := range nums {
		total += n
	}
	return total
}

func main() {
	values := []int{1, 2, 3, 4}

	fmt.Println(sum(values...))
	fmt.Println(sum(values[1:]...))
}
```

```output
10
9
```

`values...` passes the whole slice. Without the dots you get a compile error, because
a `[]int` is not an `int`.

## The trap: a spread slice is not copied

```go main.go
package main

import "fmt"

func zero(nums ...int) {
	for i := range nums {
		nums[i] = 0
	}
}

func main() {
	values := []int{1, 2, 3}

	zero(values...)
	fmt.Println("after spreading:", values)

	other := []int{1, 2, 3}
	zero(other[0], other[1], other[2])
	fmt.Println("after individual args:", other)
}
```

```output
after spreading: [0 0 0]
after individual args: [1 2 3]
```

Two calls to the same function, two different outcomes.

`zero(values...)` hands over **the caller's slice**, so writing to `nums[i]` writes
to `values`. Passing the elements individually builds a fresh slice, which the
function can scribble on harmlessly.

:::warning
`f(s...)` does not copy `s`. If the function might modify its variadic parameter,
pass `slices.Clone(s)...` instead.
:::

## Why it works

A variadic parameter *is* a slice. The dots are instructions to the compiler about
how to build it:

- `sum(1, 2, 3)` — allocate a new `[]int{1, 2, 3}` and pass it.
- `sum(values...)` — pass `values` itself, with no allocation and no copy.

That is the whole explanation for the trap. The second form is a deliberate
optimisation: spreading a million-element slice costs nothing, and the price is that
the function is holding your data rather than a copy of it.

Two rules follow from the parameter being one slice:

- **It must be last.** Anything after it could never be matched, because the variadic
  part takes every remaining argument.
- **You cannot mix forms.** `f(a, s...)` does not compile. Build the combined slice
  first: `f(append([]int{a}, s...)...)`.

`fmt.Println` is itself variadic — `func Println(a ...any)` — which is why it takes
any number of values of any type. That `any` is doing the heavy lifting, and it is
why `Println` cannot typecheck its arguments the way `Printf` cannot check its verbs.

:::keypoints
- `...T` on the last parameter accepts any number of arguments as a `[]T`.
- No arguments gives a `nil` slice, which `len` and `range` handle.
- `s...` spreads a slice and does **not** copy it.
- Only the last parameter can be variadic, and forms cannot be mixed.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Passing a slice without `...` | `cannot use values (variable of type []int) as int` | `f(values...)` |
| Modifying a spread slice | Changes the caller's data | `f(slices.Clone(s)...)` |
| Putting the variadic parameter first | Compile error | Put it last |
| Mixing `f(a, s...)` | Compile error | `append([]T{a}, s...)...` |
| Comparing the parameter to `nil` wrongly | A `nil` slice has `len` 0 — check that | `len(nums) == 0` |

## Practice

```go main.go
package main

import "fmt"

func count(items ...string) int {
	return len(items)
}

func main() {
	fmt.Println(count())
	fmt.Println(count("a"))
	fmt.Println(count([]string{"a", "b", "c"}...))
}
```

<details><summary>What is printed?</summary>

`0`, `1`, `3`. No arguments gives a nil slice with length zero, one argument gives
length one, and spreading a three-element slice gives length three.

</details>

```go main.go
package main

import "fmt"

func addAll(target []int, extra ...int) {
	target = append(target, extra...)
}

func main() {
	nums := []int{1}
	addAll(nums, 2, 3)
	fmt.Println(nums)
}
```

<details><summary>Why is nums unchanged?</summary>

It prints `[1]`. `append` returned a new slice, which was assigned to the function's
own copy of `target` and then discarded — the caller's slice header never changed.

This is lesson 22's rule: a function can change what a slice **contains** but not how
long it **is**. To grow it, return the result and have the caller assign it.

</details>
