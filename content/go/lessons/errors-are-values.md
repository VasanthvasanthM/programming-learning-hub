---
title: Errors are values in Go, not exceptions
description: Go has no try or catch. A function that can fail returns an error beside its result, and you check it on the next line — here is why that is the whole design.
kind: lesson
track: go
block: E · Errors and files
order: 30
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go has no exceptions. A function that can fail returns an error as its last value, and you check it with if err != nil immediately after the call. The error is an ordinary value you can store, pass and compare.
faq:
  - question: Where is try and catch?
    answer: Go does not have them. Failure is returned, not thrown, so there is nothing to catch. panic and recover exist but are for programmer mistakes and unrecoverable states, not for ordinary failure.
  - question: Is error a special type?
    answer: No, it is an ordinary interface with one method, Error() string. Anything with that method is an error, which is why you can define your own in three lines.
  - question: Why is all this if err != nil worth it?
    answer: Because every place that can fail is visible on the page. With exceptions you cannot tell from a call site whether it can throw, so the failure path is invisible until it happens in production.
  - question: Can I ignore an error?
    answer: Yes, with the blank identifier, and that is the point — it has to be written. v, _ := f() is a visible, greppable statement that you chose to ignore a failure.
---

Go has no `try`, no `catch`, and no `throw`. A function that can fail returns the
failure as a value.

:::syntax
```go
value, err := doSomething()
if err != nil {
    return err          // or handle it
}
// use value here, and only here
```
:::

## The shape of every Go program

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, err := strconv.Atoi("42")
	if err != nil {
		fmt.Println("could not parse:", err)
		return
	}

	fmt.Println("parsed:", n)
}
```

```output
parsed: 42
```

And when it fails:

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, err := strconv.Atoi("forty-two")
	if err != nil {
		fmt.Println("could not parse:", err)
		return
	}

	fmt.Println("parsed:", n)
}
```

```output
could not parse: strconv.Atoi: parsing "forty-two": invalid syntax
```

Same code, different input. The error is checked on the line after the call, and the
`return` stops the function before anything uses `n`.

:::warning
On failure, the other return values are **zero and meaningless**. `n` is `0` above —
not "no number", just zero. Using it without checking `err` is how a `0` lands in a
total.
:::

## error is just an interface

```go main.go
package main

import "fmt"

type tooSmall struct {
	value int
}

func (e tooSmall) Error() string {
	return fmt.Sprintf("%d is too small", e.value)
}

func check(n int) error {
	if n < 10 {
		return tooSmall{value: n}
	}
	return nil
}

func main() {
	fmt.Println(check(42))
	fmt.Println(check(3))
}
```

```output
<nil>
3 is too small
```

That is the whole of it:

```go
type error interface {
	Error() string
}
```

Anything with an `Error() string` method **is** an error. There is no special
machinery, no base class, no exception hierarchy — which is why defining your own
takes three lines.

`nil` is the zero value of the interface, so returning `nil` for success needs no
extra type. `fmt` prints a nil error as `<nil>`.

## Errors are ordinary values

Because an error is a value, you can do value things with it:

```go main.go
package main

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

func find(id int) (string, error) {
	if id != 1 {
		return "", ErrNotFound
	}
	return "Ada", nil
}

func main() {
	name, err := find(1)
	fmt.Println(name, err)

	_, err = find(99)
	fmt.Println(err == ErrNotFound)

	errs := []error{ErrNotFound, nil}
	fmt.Println(len(errs), errs[1] == nil)
}
```

```output
Ada <nil>
true
2 true
```

A package-level `ErrNotFound` declared once can be compared by callers with `==`.
That is a **sentinel error**, and it is how `os.ErrNotExist` and `io.EOF` work.

Lesson 31 covers why `errors.Is` is better than `==` once errors get wrapped.

## Handle it, or pass it up

Those are the only two options, and most functions choose the second:

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func doubleString(s string) (int, error) {
	n, err := strconv.Atoi(s)
	if err != nil {
		return 0, err
	}
	return n * 2, nil
}

func main() {
	v, err := doubleString("21")
	fmt.Println(v, err)

	_, err = doubleString("nope")
	if err != nil {
		fmt.Println("failed:", err)
	}
}
```

```output
42 <nil>
failed: strconv.Atoi: parsing "nope": invalid syntax
```

`doubleString` cannot do anything useful about a bad string, so it returns the error
to someone who can. That is the normal case — errors travel up until they reach code
that can log them, retry, or tell a user.

## Why it works

With exceptions, a function returns one value and failure travels a second, invisible
path. You cannot tell from a call site whether a call can fail, so the failure path is
untested until production finds it.

Go puts both on the same path. `(int, error)` can fail; `int` cannot. The signature
is the documentation.

The cost is real and it is the loudest complaint about the language: three
`if err != nil` blocks in a twenty-line function is noisy, and it is boilerplate in
the literal sense. Go's answer is that the noise is the point — each one marks a place
the program can go wrong, and you had to decide what to do there.

Two practical consequences:

- **Errors are data.** You can put them in a slice, send them on a channel, store one
  in a struct field, or return the same sentinel from twenty functions.
- **Ignoring one is a written act.** `v, _ := f()` cannot happen by accident, and it
  is greppable. In review, an underscore next to an error is the thing to look at.

What Go does *not* use errors for is a programmer mistake. An index out of range or a
nil dereference is a `panic`, because there is no sensible value to return and the
code is simply wrong. That distinction — failure versus bug — is the subject of the
`panic` and `recover` page.

:::keypoints
- No exceptions: failure is a returned value.
- `error` is an interface with one method, `Error() string`.
- `nil` means success; the other values are meaningless when it is not nil.
- Check with `if err != nil` on the line after the call.
- Handle it or return it — most functions return it.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using the result before checking `err` | You get the zero value | Check first, then use |
| `_` on an error you did not mean to ignore | The failure vanishes | Take the error and check it |
| Returning `err` with no context | "not found", but which thing | Wrap it — lesson 31 |
| Comparing a wrapped error with `==` | False, even for the right error | `errors.Is` |
| Using `panic` for an expected failure | Crashes instead of being handled | Return an error |

## Practice

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	total := 0
	for _, s := range []string{"1", "two", "3"} {
		n, _ := strconv.Atoi(s)
		total += n
	}
	fmt.Println(total)
}
```

<details><summary>What is printed, and what should it have been?</summary>

`4`. The middle value failed to parse and returned `0`, and the `_` hid the error, so
the loop quietly added nothing for `"two"`.

The answer should have been either `4` with a reported problem, or no answer at all.
Checking the error and returning would make the failure visible instead of producing
a plausible wrong total.

</details>

```go main.go
package main

import (
	"errors"
	"fmt"
)

func main() {
	var err error
	fmt.Println(err == nil)

	err = errors.New("something failed")
	fmt.Println(err == nil, err)
}
```

<details><summary>What is printed?</summary>

```
true
false something failed
```

`error` is an interface, so its zero value is `nil` — a declared but unassigned error
is `nil` and compares equal to it. That is why `return nil` is all a successful
function needs.

</details>
