---
title: Recursion in Go
description: A function that calls itself, the base case that stops it, what Go does when recursion runs away, and why Go has no tail-call optimisation.
kind: lesson
track: go
block: D · Functions
order: 29
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A recursive function calls itself on a smaller version of the problem and stops at a base case. Go grows the stack as needed rather than fixing it, so deep recursion is safe up to about a gigabyte — but it is still a crash with no recovery.
faq:
  - question: How deep can Go recurse?
    answer: Far deeper than most languages, because goroutine stacks start at a few kilobytes and grow on demand to a 1 GB default limit. Millions of simple frames are fine; the limit is memory, not a fixed frame count.
  - question: Does Go optimise tail calls?
    answer: No, deliberately. Keeping real frames means a panic gives you a real stack trace, which Go values more than the optimisation. A tail-recursive function still consumes stack.
  - question: Can I recover from a stack overflow?
    answer: No. It is a fatal runtime error, not a panic, so recover cannot catch it and no deferred function runs. This is different from almost every other Go failure.
  - question: Should I prefer recursion or a loop?
    answer: A loop, unless the data is genuinely a tree. Trees, directory walks and parsers read far better recursively; counting and summing do not.
---

A recursive function calls itself on a smaller piece of the problem, and stops at a
**base case**.

## The shape

```go main.go
package main

import "fmt"

func factorial(n int) int {
	if n <= 1 {
		return 1
	}
	return n * factorial(n-1)
}

func main() {
	fmt.Println(factorial(5))
	fmt.Println(factorial(1))
}
```

```output
120
1
```

Two parts, and both are required:

- **The base case.** `n <= 1` returns without calling again.
- **The step towards it.** `factorial(n-1)` is strictly closer to the base case.

Leave out either and you get infinite recursion.

## Where recursion actually pays

Counting down is better as a loop. A **tree** is where recursion earns its place,
because the structure of the code matches the structure of the data:

```go main.go
package main

import "fmt"

type node struct {
	Value    int
	Children []*node
}

func total(n *node) int {
	if n == nil {
		return 0
	}

	sum := n.Value
	for _, child := range n.Children {
		sum += total(child)
	}
	return sum
}

func main() {
	tree := &node{
		Value: 1,
		Children: []*node{
			{Value: 2, Children: []*node{{Value: 4}}},
			{Value: 3},
		},
	}

	fmt.Println(total(tree))
}
```

```output
10
```

Try writing that with a loop and you end up managing your own stack of pending
nodes — which is what the recursion was doing for you.

Note the base case here is `n == nil`, which is also what makes the function safe to
call on a missing child.

## When it runs away

```go main.go
package main

func forever(n int) int {
	return forever(n + 1)
}

func main() {
	forever(1)
}
```

This is the one example on this page with **no captured output**, because the real
thing is 269 lines of repeated runtime frames and the elided-frame count is not
reproducible. Here are its first three lines, quoted rather than verified:

```text
runtime: goroutine stack exceeds 1000000000-byte limit
runtime: sp=0xc020160380 stack=[0xc020160000, 0xc040160000]
fatal error: stack overflow
```

Three things to take from that message.

It says **fatal error**, not `panic`. A stack overflow is not recoverable — `recover`
cannot catch it and deferred functions do not run. That makes it unlike almost every
other failure in Go.

The limit is **one gigabyte of stack**, not a fixed number of frames. How deep you
get depends on how much each frame holds.

The dump is long — 269 lines for that two-line function — because it prints the
repeating frames before eliding the rest. There is nothing useful in the middle of
it; the first three lines tell you everything.

## Why it works

Each call gets a **stack frame** holding its parameters and locals. `factorial(5)`
builds five frames, and they unwind as each returns.

Go does this differently from C and from the JVM in a way that matters here. A
goroutine's stack starts at a few kilobytes and **grows on demand** — when a call
would not fit, the runtime allocates a bigger stack, copies the frames across and
carries on. So there is no small fixed limit to hit, and recursion thousands of
levels deep is routine where in other languages it would overflow.

The ceiling is a default **1 GB** per goroutine, which you can change with
`debug.SetMaxStack`. Reaching it means a runaway, not a legitimately deep tree.

**Go does not do tail-call optimisation, and will not.** A function whose last act is
to call itself still gets a new frame, so writing it "tail recursively" saves nothing.
That is a deliberate trade: real frames mean a panic produces a real stack trace, and
Go consistently chooses debuggability over this class of optimisation.

So the practical guidance:

| Shape of the data | Write it as |
|---|---|
| A count, a sum, a scan | A loop |
| A tree, a directory, nested JSON | Recursion |
| A graph that may have cycles | Recursion plus a visited set |

That last row matters: recursion on a graph with a cycle never reaches a base case.
Track what you have already seen, with the set from lesson 19.

:::keypoints
- A recursive function needs a base case and a step towards it.
- Go grows goroutine stacks on demand, so deep recursion is usually fine.
- A stack overflow is a **fatal error**: `recover` cannot catch it.
- There is no tail-call optimisation, on purpose.
- Prefer a loop unless the data is genuinely a tree.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No base case | `fatal error: stack overflow` | Return without recursing on the smallest input |
| A step that does not shrink | Same overflow | Make sure the argument moves towards the base case |
| Expecting `recover` to catch an overflow | It cannot — it is fatal, not a panic | Fix the recursion |
| Writing tail recursion for speed | Go does not optimise it | Use a loop |
| Recursing over a graph with cycles | Never terminates | Keep a visited set |

## Practice

```go main.go
package main

import "fmt"

func sum(n int) int {
	if n == 0 {
		return 0
	}
	return n + sum(n-1)
}

func main() {
	fmt.Println(sum(4))
}
```

<details><summary>What is printed, and how many calls happen?</summary>

`10`. Five calls in total: `sum(4)` through `sum(0)`. The last one hits the base case
and returns 0, then the additions unwind — `0`, `1`, `3`, `6`, `10`.

</details>

```go main.go
package main

import "fmt"

func countdown(n int) {
	fmt.Println(n)
	countdown(n - 1)
}

func main() {
	countdown(3)
}
```

<details><summary>What is wrong with this?</summary>

There is no base case, so it never stops. It prints 3, 2, 1, 0, then keeps going
negative until the stack hits its 1 GB limit and the program dies with
`fatal error: stack overflow`.

Adding `if n < 0 { return }` at the top fixes it. This example is deliberately not
run on this page, since its output is several thousand lines of repeated frames.

</details>
