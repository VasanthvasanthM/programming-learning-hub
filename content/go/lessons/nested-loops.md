---
title: Nested loops and labels in Go
description: Putting one loop inside another, and the labels that let break and continue act on the outer loop instead of the inner one.
kind: lesson
track: go
block: B · Control flow
order: 13
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A loop inside a loop runs the inner one in full on every pass of the outer one. break and continue only affect the innermost loop, so to act on an outer loop you put a label before it and write break outer or continue outer.
faq:
  - question: How do I break out of two loops at once?
    answer: Label the outer loop and write break outer. There is no break 2 in Go, and no way to leave more than one level without a label.
  - question: Where does the label go?
    answer: On its own line immediately before the for. gofmt indents a label one level to the left of the code it marks, which looks odd at first and is correct.
  - question: Is continue outer the same as break on the inner loop?
    answer: Almost, and not quite. Both abandon the rest of the inner loop, but continue outer also runs the outer loop's step and next test, while a plain break drops to the code after the inner loop in the same outer pass.
  - question: Are labels the same as goto?
    answer: No. Go has goto as well, but a labelled break or continue can only act on a loop that encloses it, so it cannot produce the tangle goto can.
---

Put a loop inside a loop and the inner one runs completely on every pass of the
outer one.

:::syntax
```go main.go
outer:
for i := range rows {        // the label sits immediately before the for
    for j := range cols {
        break outer          // leaves BOTH loops
        continue outer       // abandons the inner, advances the outer
    }
}
```
:::

| Statement | Effect |
| --- | --- |
| `break` | The inner loop only |
| `break outer` | Both loops |
| `continue outer` | Abandons the inner, moves the outer on |

## A grid

```go main.go
package main

import "fmt"

func main() {
	for i := 1; i <= 3; i++ {
		for j := 1; j <= 2; j++ {
			fmt.Println(i, j)
		}
	}
}
```

```output
1 1
1 2
2 1
2 2
3 1
3 2
```

Three passes of the outer loop, two of the inner one each time, so six lines. The
total is the product, which is worth remembering when the numbers are large.

## break only leaves the inner loop

```go main.go
package main

import "fmt"

func main() {
	for i := 1; i <= 3; i++ {
		for j := 1; j <= 3; j++ {
			if j == 2 {
				break
			}
			fmt.Println(i, j)
		}
	}
}
```

```output
1 1
2 1
3 1
```

The `break` ended the inner loop each time, and the outer loop carried on. That is
usually what you want. When it is not, you need a label.

## Labels

```go main.go
package main

import "fmt"

func main() {
outer:
	for i := 1; i <= 3; i++ {
		for j := 1; j <= 3; j++ {
			if j == 2 {
				continue outer
			}
			if i == 3 {
				break outer
			}
			fmt.Println(i, j)
		}
	}

	fmt.Println("done")
}
```

```output
1 1
2 1
done
```

Follow it through:

- `i = 1`: prints `1 1`, then `j == 2` triggers `continue outer`, abandoning the
  inner loop and moving to `i = 2`.
- `i = 2`: prints `2 1`, then `continue outer` again.
- `i = 3`: `j` is 1, so the `i == 3` test fires and `break outer` leaves both loops.

The label sits on its own line before the `for`, and `gofmt` indents it one level to
the **left** of the loop it marks.

## Why it works

A label names a loop so `break` and `continue` can say which one they mean. Without
one they always mean the innermost, and there is no `break 2`.

| Statement | Effect |
|---|---|
| `break` | leave the inner loop |
| `break outer` | leave the outer loop, and everything inside it |
| `continue` | next pass of the inner loop |
| `continue outer` | next pass of the **outer** loop |

`continue outer` is the one people misread. It does not continue the inner loop — it
abandons the inner loop entirely, runs the outer loop's step, and tests the outer
condition again.

Labels are restricted on purpose. A labelled `break` or `continue` can only refer to
a loop that **encloses** it, so it cannot jump sideways or into unrelated code. That
is what separates it from `goto`, which Go also has and which you will almost never
need.

One note on cost: nested loops multiply. Two loops over the same thousand-item slice
is a million passes, which is the difference between instant and noticeable. The
usual fix is a map — one pass to build it, one pass to look things up — which block
C covers.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `break` to leave both loops | It leaves one | Label the outer loop |
| Reading `continue outer` as "continue the inner loop" | It abandons the inner and advances the outer | That is the point of it |
| The label in the wrong place | Does not compile | Immediately before the `for`, nothing between |
| An unused label | A compile error, like an unused variable | Remove it |
| Nested loops where a map would do | Quadratic over large data | A map lookup |

## Practice

```go main.go
package main

import "fmt"

func main() {
	count := 0
	for i := 0; i < 4; i++ {
		for j := 0; j < 3; j++ {
			count++
		}
	}
	fmt.Println(count)
}
```

<details><summary>What is printed?</summary>

`12`. The inner loop runs three times for each of the outer loop's four passes, and
4 times 3 is 12.

</details>

```go main.go
package main

import "fmt"

func main() {
	grid := [][]int{{1, 2}, {3, 4}}
	target := 3

found:
	for i, row := range grid {
		for j, v := range row {
			if v == target {
				fmt.Println("found at", i, j)
				break found
			}
		}
	}
}
```

<details><summary>Why use break found rather than break?</summary>

Because a plain `break` would only leave the inner loop, and the outer loop would
carry on searching the remaining rows after the value had already been found. With a
labelled break the search stops the moment it succeeds, which is the point of
searching.

</details>

:::keypoints
- The inner loop runs in full for every pass of the outer one, so passes multiply.
- `break` leaves one loop; a label leaves both.
- `continue outer` abandons the inner loop and advances the outer.
- A label must sit immediately before its `for`, and an unused one is an error.
- A nested scan over large data usually wants a map.
:::
