---
title: defer, and closing resources properly in Go
description: defer runs a call when the function returns, whatever happens. The LIFO order, when arguments are evaluated, and the loop mistake that leaks every handle.
kind: lesson
track: go
block: E · Errors and files
order: 33
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: defer schedules a call to run when the surrounding function returns, no matter which return it takes or whether it panics. Put defer file.Close() immediately after checking the open error, and never defer inside a loop.
faq:
  - question: When exactly does a deferred call run?
    answer: When the surrounding FUNCTION returns, not when the enclosing block ends. That is why deferring inside a loop holds every resource until the whole function finishes.
  - question: In what order do several defers run?
    answer: Last in, first out. The most recently deferred call runs first, which is what you want when later resources depend on earlier ones.
  - question: Are the arguments evaluated at defer or at the call?
    answer: At the defer. fmt.Println(i) deferred inside a loop captures i's value at that moment, which is the opposite of how a closure behaves.
  - question: Should I check the error from Close?
    answer: For a file you only read, no. For a file you wrote, yes — Close can report a failed flush, and ignoring it can lose the end of your data.
---

`defer` schedules a call to run when the surrounding function returns — down any
path, including a panic.

## The pattern

```go main.go
package main

import (
	"fmt"
	"os"
)

func readIt() error {
	file, err := os.Open("data.txt")
	if err != nil {
		return err
	}
	defer file.Close()

	fmt.Println("working with the file")
	return nil
}

func main() {
	os.WriteFile("data.txt", []byte("x"), 0o644)

	if err := readIt(); err != nil {
		fmt.Println("failed:", err)
	}
	fmt.Println("done")
}
```

```output
working with the file
done
```

The shape to memorise:

1. Open the thing.
2. **Check the error** — there is nothing to close if opening failed.
3. `defer` the close, on the very next line.
4. Get on with the work.

Putting the `defer` before the error check would call `Close` on a nil file.

## Last in, first out

```go main.go
package main

import "fmt"

func main() {
	defer fmt.Println("first deferred")
	defer fmt.Println("second deferred")
	defer fmt.Println("third deferred")

	fmt.Println("body")
}
```

```output
body
third deferred
second deferred
first deferred
```

Deferred calls run in reverse. That is exactly right when things depend on each
other — if you open a file and then a reader on it, the reader is deferred second and
closes first.

## Arguments are evaluated immediately

This catches people, because it is the opposite of how a closure behaves:

```go main.go
package main

import "fmt"

func main() {
	i := 1
	defer fmt.Println("deferred value:", i)

	i = 99
	fmt.Println("final value:", i)
}
```

```output
final value: 99
deferred value: 1
```

The deferred call printed `1`. `i` was evaluated **when the defer was written**, not
when it ran.

To see the final value instead, defer a closure — which captures the variable rather
than its value:

```go main.go
package main

import "fmt"

func main() {
	i := 1
	defer func() { fmt.Println("deferred closure:", i) }()

	i = 99
	fmt.Println("final value:", i)
}
```

```output
final value: 99
deferred closure: 99
```

## The loop mistake

```go main.go
package main

import (
	"fmt"
	"os"
)

func leaky(names []string) {
	for _, name := range names {
		file, err := os.Open(name)
		if err != nil {
			continue
		}
		defer file.Close()
		fmt.Println("opened", name)
	}
	fmt.Println("loop finished, nothing closed yet")
}

func main() {
	for _, n := range []string{"a.txt", "b.txt"} {
		os.WriteFile(n, []byte("x"), 0o644)
	}

	leaky([]string{"a.txt", "b.txt"})
}
```

```output
opened a.txt
opened b.txt
loop finished, nothing closed yet
```

Every file stays open until `leaky` returns. With two files that is harmless; with
ten thousand it is a crash on the operating system's open-file limit.

`defer` is tied to the **function**, not the block. The fix is to give each iteration
its own function:

```go main.go
package main

import (
	"fmt"
	"os"
)

func handle(name string) {
	file, err := os.Open(name)
	if err != nil {
		return
	}
	defer file.Close()

	fmt.Println("opened and will close", name)
}

func main() {
	for _, n := range []string{"a.txt", "b.txt"} {
		os.WriteFile(n, []byte("x"), 0o644)
	}

	for _, name := range []string{"a.txt", "b.txt"} {
		handle(name)
	}
	fmt.Println("each file was closed at the end of its own call")
}
```

```output
opened and will close a.txt
opened and will close b.txt
each file was closed at the end of its own call
```

:::warning
`defer` fires when the **function** returns, not when the loop body ends. A `defer`
inside a loop holds every resource until the whole function finishes.
:::

## Why it works

Each `defer` pushes a call onto a list belonging to the current function call —
arguments already evaluated. When the function returns, the runtime pops that list
and runs it, which gives both the LIFO order and the immediate argument evaluation
for free.

Because it happens during the return, it also happens during a **panic** as it
unwinds. That is why `defer` is the only reliable way to release something in Go:
there is no `finally`, and an early `return` three branches deep cannot forget a
cleanup it never had to write.

The argument-evaluation rule is worth being precise about, since it is the one people
get wrong:

| Written | Captures |
|---|---|
| `defer fmt.Println(i)` | the **value** of `i` now |
| `defer func(){ fmt.Println(i) }()` | the **variable** `i` |

Both are useful. The first is what you want for `defer file.Close()`, where `file`
should be the handle you just opened. The second is what you want for logging a
result that is still being computed.

One more thing: `Close` returns an error, and `defer file.Close()` throws it away.
For a file you only read, that is fine. For a file you **wrote**, `Close` is where a
failed flush is reported, so discarding it can silently lose the end of your data. In
that case, use a deferred closure that assigns to a named return.

:::keypoints
- `defer` runs when the function returns, including during a panic.
- Open, check the error, then `defer` the close — in that order.
- Several defers run last-in-first-out.
- Arguments are evaluated at the `defer`, not at the call.
- Never `defer` inside a loop; move the body into its own function.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `defer` before the error check | `Close` on a nil handle | Check first, then defer |
| `defer` inside a loop | Every resource held until the function returns | A helper function per iteration |
| Expecting the final value in `defer f(x)` | `x` was captured at the defer | Defer a closure |
| Ignoring `Close`'s error after writing | A failed flush loses data silently | Assign it to a named return |
| Expecting `defer` at the end of a block | It is per function | Restructure |

## Practice

```go main.go
package main

import "fmt"

func main() {
	for i := range 3 {
		defer fmt.Println("deferred", i)
	}
	fmt.Println("end of main")
}
```

<details><summary>What is the order of output?</summary>

```
end of main
deferred 2
deferred 1
deferred 0
```

The loop body ending does not run the defers — they all wait for `main` to return,
then run last-in-first-out. The numbers count down because of that reversal, and each
one is the value `i` held when its `defer` was reached.

</details>

```go main.go
package main

import "fmt"

func value() (result int) {
	defer func() { result *= 2 }()
	return 5
}

func main() {
	fmt.Println(value())
}
```

<details><summary>What is returned?</summary>

`10`. `return 5` assigns 5 to the named result, *then* the deferred closure runs and
doubles it, *then* the function actually returns.

A deferred closure can modify a **named** return value. This is the one place named
returns from lesson 25 are genuinely necessary — it is also how you capture a `Close`
error into the returned error.

</details>
