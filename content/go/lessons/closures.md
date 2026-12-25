---
title: Anonymous functions and closures in Go
description: Functions with no name, how a closure captures the variables around it, and why the famous loop-variable bug stopped happening in Go 1.22.
kind: lesson
track: go
block: D · Functions
order: 28
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: An anonymous function is written like a normal one with the name left out, and can be called immediately or stored in a variable. It captures the variables around it by reference, not by value, so it sees their later changes.
faq:
  - question: What does capture by reference mean?
    answer: The closure holds the variable itself, not a snapshot of its value. If the variable changes after the closure is created, the closure sees the new value.
  - question: Is the loop-variable bug really gone?
    answer: Yes, for loop variables. Go 1.22 made them fresh on every pass, so closures in a loop capture separate variables. Any other shared variable still behaves as before.
  - question: Do I still need the v := v line?
    answer: Not for loop variables on Go 1.22 or later. Plenty of older code and older articles still have it, and it is harmless, just redundant.
  - question: What is a closure used for in real Go?
    answer: Callbacks, deferred cleanup, sort comparators, HTTP handlers that need access to a database handle, and functional options. It is one of the most-used features in the language.
---

An anonymous function is a function without a name. You can call it straight away,
store it in a variable, or return it.

:::syntax
```go
func(a int) int { return a * 2 }          // the value
f := func(a int) int { return a * 2 }     // stored
func() { fmt.Println("hi") }()            // called immediately
```
:::

## Writing one

```go main.go
package main

import "fmt"

func main() {
	double := func(n int) int {
		return n * 2
	}

	fmt.Println(double(21))

	func(name string) {
		fmt.Println("hello", name)
	}("Ada")
}
```

```output
42
hello Ada
```

The second one is called immediately — note the `("Ada")` after the closing brace.

## Capturing variables

A closure is an anonymous function that **uses a variable from around it**:

```go main.go
package main

import "fmt"

func main() {
	message := "first"

	show := func() {
		fmt.Println(message)
	}

	show()

	message = "second"
	show()
}
```

```output
first
second
```

`show` printed different things from identical calls. It did not copy `message` when
it was created — it captured the **variable**, so it sees whatever that variable
holds at the moment it runs.

## A closure that keeps state

Because the variable outlives the function that declared it, a closure can hold
state:

```go main.go
package main

import "fmt"

func counter() func() int {
	n := 0
	return func() int {
		n++
		return n
	}
}

func main() {
	next := counter()
	fmt.Println(next(), next(), next())

	other := counter()
	fmt.Println(other())
}
```

```output
1 2 3
1
```

`counter` returned and its local `n` did **not** disappear, because the returned
function still refers to it. Each call to `counter` makes a fresh `n`, which is why
`other` starts again at 1.

## The loop-variable bug, and its fix

This is the most famous Go gotcha, and on a modern Go it no longer bites:

```go main.go
package main

import "fmt"

func main() {
	funcs := []func(){}

	for i := range 3 {
		funcs = append(funcs, func() {
			fmt.Print(i, " ")
		})
	}

	for _, f := range funcs {
		f()
	}
	fmt.Println()
}
```

```output
0 1 2
```

On **Go 1.21 and earlier this printed `3 3 3`.** There was one `i` for the whole
loop, all three closures captured that same variable, and by the time they ran it
had finished at 3.

Go 1.22 made the loop variable **fresh on every pass**, so each closure captures its
own. The old workaround was to write `i := i` at the top of the body, which you will
still see in older code.

:::warning
The fix applies to **loop variables only**. Any other variable shared by several
closures is still shared, and still sees later changes.
:::

Here is that still-biting case:

```go main.go
package main

import "fmt"

func main() {
	total := 0
	funcs := []func(){}

	for i := range 3 {
		total += i
		funcs = append(funcs, func() {
			fmt.Print(total, " ")
		})
	}

	for _, f := range funcs {
		f()
	}
	fmt.Println()
}
```

```output
3 3 3
```

Every closure captured the one `total`, which finished at 3. Nothing about Go 1.22
changes this, because `total` is not a loop variable.

## Why it works

A closure holds a **reference to the variable**, not a copy of its value. That one
sentence explains every example above.

It also explains something that looks impossible: `n` in `counter` is a local
variable of a function that has already returned. Go notices at compile time that the
variable escapes — that something outlives the function and still refers to it — and
allocates it on the heap instead of the stack. The garbage collector keeps it alive
as long as the closure does.

This is why Go needs no `static` keyword and no special syntax for any of it. You do
not say where a variable lives; the compiler works it out. `go build -gcflags=-m`
will print those decisions if you are curious.

The loop-variable change in Go 1.22 is worth understanding as a scope change rather
than a closure change. Before, `for i := ...` declared `i` once for the whole loop;
now it declares a new `i` per pass, as if the body began with `i := i`. The closures
behave differently because there are now three variables where there used to be one.

:::keypoints
- An anonymous function is a `func` with no name, usable as a value.
- A closure captures the **variable**, so it sees later changes.
- Captured locals outlive their function — Go moves them to the heap.
- Loop variables are per-pass since Go 1.22, so `3 3 3` is now `0 1 2`.
- Other shared variables are still shared.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a closure to snapshot a value | It sees later changes | Pass the value as a parameter |
| Copying `i := i` from an old article | Redundant on Go 1.22+ | Delete it |
| Assuming 1.22 fixed every capture bug | Only loop variables changed | Pass non-loop values in explicitly |
| Forgetting the `()` on an immediate call | You get a function value, not a result | `func(){}()` |
| A closure capturing a loop's `err` | All of them see the last error | Capture by parameter |

## Practice

```go main.go
package main

import "fmt"

func main() {
	x := 1
	f := func() int { return x * 10 }
	x = 5
	fmt.Println(f())
}
```

<details><summary>What is printed?</summary>

`50`. The closure captured the variable `x`, not the value `1`, so by the time `f`
runs `x` is 5 and the result is 50.

To capture the value instead, take it as a parameter:
`f := func(n int) int { return n * 10 }` and call `f(x)` while `x` is still 1.

</details>

```go main.go
package main

import "fmt"

func multiplier(by int) func(int) int {
	return func(n int) int {
		return n * by
	}
}

func main() {
	triple := multiplier(3)
	fmt.Println(triple(7))
}
```

<details><summary>How does triple remember 3?</summary>

It prints `21`. The returned closure captured `by`, which was the parameter of the
`multiplier` call that created it. That call has returned, but `by` is still alive
because the closure refers to it — Go put it on the heap.

Calling `multiplier(4)` would produce a separate closure with its own `by`.

</details>
