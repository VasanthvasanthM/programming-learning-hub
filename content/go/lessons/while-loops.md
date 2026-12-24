---
title: Looping while a condition holds
description: Go has no while keyword — for with a single condition does the job. How to write one, how to write an infinite loop, and how to fake a do-while.
kind: lesson
track: go
block: B · Control flow
order: 11
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go has no while. Write for condition with no semicolons and it loops while that condition is true. Write for on its own for an infinite loop, and break out of it yourself.
faq:
  - question: Why did Go drop while?
    answer: Because for with one condition already does exactly that. A second keyword for the same behaviour would be one more thing to learn and one more decision to make, which is the opposite of what Go is for.
  - question: How do I write a do-while?
    answer: There is no such thing in Go. Use an infinite for with the test at the bottom and a break, which makes the "run at least once" behaviour visible rather than implied by the keyword.
  - question: Is an infinite loop bad practice?
    answer: No, it is normal Go. A server's accept loop and a worker reading a channel are both infinite by design. What matters is that something inside can end it — a break, a return, or a closed channel.
  - question: How do I stop a loop from outside?
    answer: With a channel or a context, which block G covers. There is no way to kill a goroutine from outside, so a long-running loop has to agree to stop by checking something.
---

Go has no `while` keyword. Give `for` a single condition and you have one.

## The while loop

```go main.go
package main

import "fmt"

func main() {
	n := 3

	for n > 0 {
		fmt.Print(n, " ")
		n--
	}

	fmt.Println()
}
```

```output
3 2 1
```

No semicolons, just the condition. Compare it to the counted form:

| Go | The same thing elsewhere |
|---|---|
| `for n > 0 {` | `while (n > 0) {` |
| `for i := 0; i < 3; i++ {` | `for (int i = 0; i < 3; i++) {` |
| `for {` | `while (true) {` |

The condition is tested **before** each pass, so a loop whose condition is false at
the start never runs at all:

```go main.go
package main

import "fmt"

func main() {
	n := 0

	for n > 0 {
		fmt.Println("never printed")
		n--
	}

	fmt.Println("done, n =", n)
}
```

```output
done, n = 0
```

## The infinite loop

```go main.go
package main

import "fmt"

func main() {
	count := 0

	for {
		count++
		if count == 3 {
			break
		}
	}

	fmt.Println("stopped at", count)
}
```

```output
stopped at 3
```

Bare `for` with no condition loops forever. This is ordinary Go, not a mistake —
a server waiting for connections and a worker reading from a channel are both
written this way. What matters is that something inside can end it.

## Faking a do-while

Go has no `do { } while ( )`, so when the body must run at least once, put the test
at the bottom:

```go main.go
package main

import "fmt"

func main() {
	attempts := 0

	for {
		attempts++
		fmt.Println("attempt", attempts)

		if attempts >= 2 {
			break
		}
	}
}
```

```output
attempt 1
attempt 2
```

## Why it works

`for` takes three optional pieces — setup, test, step. Leave out the ones you do not
need and you get a different kind of loop from the same keyword:

```
for setup; test; step { }    all three
for test { }                 test only, which is "while"
for { }                      none, which is "while true"
```

So `while` would be a second keyword for a case `for` already covers. Go left it
out for the same reason it left out the ternary: one obvious way to write
something, rather than two.

The absence of `do-while` is a stronger opinion. A `do-while` hides the fact that
the body runs before the test is ever evaluated — you have to know the keyword to
know the order. Writing `for { ... if done { break } }` puts the order on the page.

One practical consequence: because the test sits in the body, **you are responsible
for making progress towards it.** Forgetting `n--` above gives you a loop that never
ends, and Go will not warn you. That is the trade for the flexibility.

## Common mistakes

**Writing `while`.** It is not a keyword. `syntax error: unexpected while`.

**Forgetting to change the condition's variable.** `for n > 0` with no `n--` runs
forever. There is no warning.

**Putting semicolons in by habit.** `for ; n > 0 ; {` compiles and `gofmt` will cut
it back to `for n > 0 {`.

**Expecting a bare `for` to be an error.** It is valid and common.

**Breaking out of a `switch` and expecting to leave the loop.** `break` inside a
`switch` only leaves the switch. Lesson 12 covers that.

## Practice

```go main.go
package main

import "fmt"

func main() {
	i := 5
	for i > 0 {
		i -= 2
	}
	fmt.Println(i)
}
```

<details><summary>What is printed?</summary>

`-1`. The values go 5, 3, 1, then `-1`. The test runs before each pass, so when `i`
is 1 the loop runs once more and takes it to `-1`, at which point `i > 0` is false
and the loop ends.

</details>

```go main.go
package main

import "fmt"

func main() {
	n := 10
	for n > 0 {
		fmt.Println(n)
	}
}
```

<details><summary>What is wrong with this?</summary>

Nothing changes `n`, so `n > 0` is true forever and it prints `10` until you stop
it. The compiler is happy — making progress towards the condition is your job.

This example is deliberately not run on this page, for obvious reasons.

</details>
