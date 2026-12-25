---
title: How to debug Go, and how to read a panic
description: Read a stack trace from the top, find your own code in it, and use the four tools worth knowing — print, vet, the race detector and delve.
kind: lesson
track: go
block: E · Errors and files
order: 34
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Read a panic from the top — the first line says what went wrong and the first frame naming your own file says where. Then reach for printing with %+v, go vet, the race detector, and delve when printing is not enough.
faq:
  - question: Which end of a stack trace do I read first?
    answer: The top. The first line is the failure, and the frames below it are the call chain with the most recent first. Scan down to the first frame in a file you wrote.
  - question: What does the hexadecimal after a frame mean?
    answer: An instruction offset inside the function, and argument words. You can ignore both — the file and line number on the following line are what you need.
  - question: Is printing a legitimate way to debug Go?
    answer: Yes, and it is what most Go developers reach for first. fmt.Printf with %+v on a struct answers most questions, and the compile-run loop is fast enough that it is not slow going.
  - question: When do I need the race detector?
    answer: The moment more than one goroutine touches the same variable. Races are invisible in normal runs, and go run -race finds them reliably.
---

A panic prints a lot of text. Almost all of it is noise, and the useful part is
always in the same two places.

## Reading a panic

```go main.go
package main

import "fmt"

func third(nums []int) int {
	return nums[3]
}

func second(nums []int) int {
	return third(nums)
}

func main() {
	fmt.Println(second([]int{1, 2, 3}))
}
```

```output
panic: runtime error: index out of range [3] with length 3

goroutine 1 [running]:
main.third(...)
	./main.go:6
main.second(...)
	./main.go:10
main.main()
	./main.go:14
exit status 2
```

Read it top down:

- **Line 1 is what went wrong.** `index out of range [3] with length 3` — it gives
  both numbers, so you already know the slice was one too short.
- **`goroutine 1 [running]`** is which goroutine died. In a single-threaded program
  it is always goroutine 1.
- **The frames are the call chain, most recent first.** `third` panicked, `second`
  called it, `main` called that.
- **The top frame is where it broke; the cause is often further down.**
  `./main.go:6` is the bad index, `./main.go:14` is where the short slice came from.

:::tip
Scan down to the **first frame in a file you wrote**. When a panic happens inside a
library, the frames above yours are its internals and rarely the cause.
:::

## Print first

Most Go debugging is printing, and `%+v` is the verb that earns its keep:

```go main.go
package main

import "fmt"

type order struct {
	ID    int
	Items []string
	Paid  bool
}

func main() {
	o := order{ID: 7, Items: []string{"pens"}}

	fmt.Printf("%v\n", o)
	fmt.Printf("%+v\n", o)
	fmt.Printf("%#v\n", o)
	fmt.Printf("%T\n", o)
}
```

```output
{7 [pens] false}
{ID:7 Items:[pens] Paid:false}
main.order{ID:7, Items:[]string{"pens"}, Paid:false}
main.order
```

| Verb | Gives you |
|---|---|
| `%v` | values only — hard to read |
| `%+v` | **field names**, the one to use |
| `%#v` | Go syntax you could paste back |
| `%T` | the type |

## The four tools

**`go vet`** catches what compiles and is wrong — mismatched `Printf` verbs,
unreachable code, a mutex copied by value. Run it before you debug anything.

```bash
go vet ./...
```

**The race detector** finds two goroutines touching one variable. Races do not show
up in normal runs.

```bash
go run -race main.go
go test -race ./...
```

**`delve`** is the real debugger, with breakpoints and variable inspection.

```bash
go install github.com/go-delve/delve/cmd/dlv@latest
dlv debug main.go
```

**`go test -run`** isolates one failing test, which beats debugging a whole suite.

```bash
go test -run TestThatBreaks -v ./...
```

## Two panics worth recognising on sight

```go main.go
package main

import "fmt"

func main() {
	var counts map[string]int
	fmt.Println("reading is fine:", counts["a"], len(counts))

	counts["a"] = 1
}
```

```output
reading is fine: 0 0
panic: assignment to entry in nil map

goroutine 1 [running]:
main.main()
	./main.go:9
exit status 2
```

Reading the nil map was fine and writing to it was not, which is lesson 18's rule
producing a panic one line after the part that looked safe.

```go main.go
package main

import "fmt"

type user struct{ Name string }

func find() *user {
	return nil
}

func main() {
	u := find()
	fmt.Println(u == nil)
	fmt.Println(u.Name)
}
```

This one carries **no captured output**, and the reason is the lesson. Its first two
lines, quoted rather than verified:

```text
true
panic: runtime error: invalid memory address or nil pointer dereference
```

Note that the first line printed `true` and the code carried on regardless — a nil
check was done and then ignored.

:::warning
The next line of that panic is `[signal ...]`, and it is **operating-system
specific**: Windows reports an access-violation code, Linux and macOS report
`SIGSEGV`. That is why this example is quoted instead of being checked against a
recorded run — a verified block here would be correct on one platform and wrong on
the others. Match on the first line, never on the signal.
:::

## Why it works

Go builds the trace by walking the frames of the dying goroutine, so the order is
mechanical: most recent call first, down to whatever started the goroutine.

That is why reading top down works. The failure is at the top because the top is
where execution was, and your own code appears as soon as the library frames above it
run out.

Compiled Go is unusually good at this, for a reason worth knowing: Go does **no
tail-call optimisation and no aggressive inlining of large functions**, so the trace
shows real frames in the real order. Lesson 29 called that a trade, and this is the
side of it you get paid on — a language that optimised those frames away would hand
you a shorter trace that no longer matches your source.

One distinction decides which tool you reach for:

| Kind of failure | What you get | Covered in |
|---|---|---|
| Expected — missing file, bad input | an `error` value | lesson 30 |
| Programmer mistake — bad index, nil map | a `panic` with a trace | this lesson |
| Unrecoverable — stack overflow | `fatal error`, no recovery | lesson 29 |

Only the middle one gives you a trace to read, and only the first is something your
program should be handling.

:::keypoints
- Read a panic from the top: line one is what, the first frame of yours is where.
- Hexadecimal offsets and `[signal ...]` lines are noise and not portable.
- `%+v` is the printing verb worth memorising.
- `go vet` before debugging; `-race` the moment goroutines share anything.
- A `fatal error` is not a panic and cannot be recovered.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading the trace from the bottom | You start at `main`, far from the fault | Read top down |
| Fixing the top frame only | The bad value came from further down | Follow the chain |
| Using `%v` on a struct | No field names, easy to misread | `%+v` |
| Debugging a goroutine bug without `-race` | Races do not reproduce | `go run -race` |
| Expecting `recover` to catch a `fatal error` | It cannot | Fix the cause |

## Practice

```go main.go
package main

import "fmt"

func main() {
	data := map[string][]int{"a": {1, 2}}
	fmt.Println(data["b"][0])
}
```

<details><summary>Which operation panics, and why not the other one?</summary>

The indexing does. `data["b"]` on a missing key returns the zero value for `[]int`,
which is `nil` — legal and quiet. Then `[0]` on a nil slice panics with
`index out of range [0] with length 0`.

The clue is in the message: length 0. A missing key gave an empty slice rather than
an error, which is lesson 18's zero-value behaviour turning into a panic one line
later.

</details>

```go main.go
package main

import "fmt"

func main() {
	defer fmt.Println("this still runs")
	var p *int
	fmt.Println(*p)
}
```

<details><summary>Does the deferred line print?</summary>

Yes. A panic unwinds the stack and runs deferred calls on the way, so
`this still runs` appears before the panic message.

That is why `defer` is reliable for cleanup, and it is the mechanism `recover` hooks
into. A `fatal error` such as a stack overflow does **not** do this.

</details>
