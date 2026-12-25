---
title: for loops in Go
description: Go has one loop keyword and four ways to use it — the counted loop, range over a collection, range over an integer, and the infinite loop.
kind: lesson
track: go
block: B · Control flow
order: 10
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go has only for. Use for i := 0; i < n; i++ to count, for i, v := range items to walk a collection, for i := range n to repeat n times, and for on its own for a loop you break out of yourself.
faq:
  - question: Where are while and do-while?
    answer: Go does not have them. for with just a condition is the while loop, and there is no do-while at all — write an infinite for with the test and a break at the bottom.
  - question: What does range give me?
    answer: Two values for a slice or array, the index and a copy of the element. For a map it is the key and value, for a string the byte offset and the character, and for a channel just the value.
  - question: Can I leave out the index I do not use?
    answer: Yes. Write for _, v := range items to discard the index, or for i := range items to take only the index. Taking both and ignoring one fails the unused-variable rule.
  - question: Is for i := range 10 new?
    answer: Ranging over an integer arrived in Go 1.22. Before that you wrote the three-part form, which still works and is still common in code written earlier.
---

Go has one loop keyword: `for`. There is no `while` and no `do`. The same keyword
covers every case by changing what you put after it.

| Form | Use |
|---|---|
| `for i := 0; i < n; i++` | count |
| `for i, v := range items` | walk a collection |
| `for i := range n` | repeat n times |
| `for condition` | loop while true |
| `for` | loop until you break |

:::syntax
```go main.go
for i := 0; i < n; i++ { }      // counted
for condition { }                // Go's "while"
for { }                          // forever
for i, v := range items { }      // over a collection
for range 10 { }                 // over a number (Go 1.22+)
```
:::

:::note
Go has **one** loop keyword. There is no `while` and no `do-while` — `for
condition` is the while loop.
:::

## The counted loop

```go main.go
package main

import "fmt"

func main() {
	for i := 0; i < 3; i++ {
		fmt.Println("i =", i)
	}
}
```

```output
i = 0
i = 1
i = 2
```

Three parts separated by semicolons: set up, test before each pass, and do after
each pass. No brackets around them, and the braces are compulsory.

`i` belongs to the loop and does not exist after it.

## Range over a collection

```go main.go
package main

import "fmt"

func main() {
	items := []string{"pens", "pads", "ink"}

	for i, v := range items {
		fmt.Println(i, v)
	}
}
```

```output
0 pens
1 pads
2 ink
```

`range` hands you **two** values: the index and the element. If you only want one,
say so — taking both and using one breaks the unused-variable rule:

```go main.go
package main

import "fmt"

func main() {
	items := []string{"pens", "pads"}

	for _, v := range items {
		fmt.Println(v)
	}

	for i := range items {
		fmt.Println(i)
	}
}
```

```output
pens
pads
0
1
```

`for _, v` discards the index. `for i` takes only the index — there is no need for a
`_` on the right.

## Range over a number

```go main.go
package main

import "fmt"

func main() {
	for i := range 3 {
		fmt.Print(i, " ")
	}
	fmt.Println()
}
```

```output
0 1 2
```

This is the shortest way to repeat something a fixed number of times. It arrived in
Go 1.22, so older code uses the three-part form instead.

## Why it works

Having one keyword is not a gimmick. `for`, `while` and `do-while` differ only in
where the test goes, so Go provides the pieces — setup, test, step — and lets you
leave out the ones you do not need.

`for i := 0; i < n; i++` is all three. `for condition` is the test alone. `for` is
none of them.

The part that matters for correctness is what `range` gives you: **a copy of the
element, not the element itself.**

```go main.go
package main

import "fmt"

func main() {
	nums := []int{1, 2, 3}

	for _, v := range nums {
		v *= 10
	}
	fmt.Println(nums)

	for i := range nums {
		nums[i] *= 10
	}
	fmt.Println(nums)
}
```

```output
[1 2 3]
[10 20 30]
```

The first loop changes a copy and throws it away, so the slice is untouched. The
second writes through the index and works. This is the single most common `range`
mistake, and nothing warns you about it.

One more thing worth knowing early: since Go 1.22 the loop variable is **new on
every pass**, so taking its address or capturing it in a closure behaves the way you
would expect. In Go 1.21 and earlier there was one variable reused for the whole
loop, which is why older articles tell you to write `v := v` inside the body. You do
not need that any more.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Looking for `while` | There is none | `for condition` |
| Modifying `v` from `range` | You have a **copy** | Write through `items[i]` |
| Taking both `range` values and using one | `declared and not used` | `_` for the one you do not want |
| Expecting `i` to survive the loop | It is scoped to the loop | Declare it above |
| Copying `v := v` from an old article | Unnecessary since Go 1.22 | Each pass has its own variable now |

## Practice

```go main.go
package main

import "fmt"

func main() {
	total := 0
	for i := 1; i <= 4; i++ {
		total += i
	}
	fmt.Println(total)
}
```

<details><summary>What is printed?</summary>

`10`. The loop runs with `i` as 1, 2, 3 and 4 — the test is `i <= 4`, so 4 is
included — and `1+2+3+4` is `10`.

</details>

```go main.go
package main

import "fmt"

func main() {
	words := []string{"a", "b"}
	for i, w := range words {
		fmt.Println(i)
	}
}
```

<details><summary>Why does this not compile?</summary>

`declared and not used: w`. `range` gave you both values and the body only reads
the index. Either use `w` or write `for i := range words` to ask for the index
alone.

</details>

:::keypoints
- `for` is Go's only loop keyword, in four forms.
- `range` gives an index and a **copy** of the value — write through the index to change it.
- An unused variable is a compile error, so use `_` for the half you do not want.
- Since Go 1.22 each pass gets its own loop variable, so the old `v := v` is obsolete.
:::
