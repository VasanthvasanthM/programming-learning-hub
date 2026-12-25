---
title: Return values in Go
description: Returning several values at once, the error-as-second-value convention that shapes all Go code, and why named returns are usually a bad idea.
kind: lesson
track: go
block: D · Functions
order: 25
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A Go function can return several values, and by convention the last one is an error. Write result, err := f() and check err on the next line. Named return values exist but make code harder to follow, so use them sparingly.
faq:
  - question: How many values can a function return?
    answer: As many as you like, though more than three is a sign you want a struct. Two is overwhelmingly the common case — a result and an error.
  - question: Must I use every returned value?
    answer: Yes, or discard it with the blank identifier. Go has no way to ignore extra returns silently, which is deliberate: it stops an error being dropped by accident.
  - question: What is a naked return?
    answer: A bare return in a function with named results, which returns whatever those variables currently hold. It is legal, it is short, and in anything longer than a few lines it is hard to read.
  - question: Should the error be first or last?
    answer: Last, always. It is a convention rather than a rule, but every function in the standard library follows it and breaking it will confuse every reader.
---

A Go function can return more than one value. This is not a curiosity — it is how
the whole language handles failure.

:::syntax
```go
func f() int                     // one value
func f() (int, error)            // the common case
func f() (sum, product int)      // named results
value, err := f()                // take both
value, _ := f()                  // discard the second
```
:::

## Several values at once

```go main.go
package main

import "fmt"

func minMax(nums []int) (int, int) {
	lo, hi := nums[0], nums[0]
	for _, n := range nums {
		if n < lo {
			lo = n
		}
		if n > hi {
			hi = n
		}
	}
	return lo, hi
}

func main() {
	low, high := minMax([]int{3, 9, 1, 7})
	fmt.Println(low, high)
}
```

```output
1 9
```

The return types go in brackets. The caller takes both with one `:=`.

## The error convention

This is the shape you will write thousands of times:

```go main.go
package main

import (
	"errors"
	"fmt"
)

func divide(a, b int) (int, error) {
	if b == 0 {
		return 0, errors.New("division by zero")
	}
	return a / b, nil
}

func main() {
	result, err := divide(10, 2)
	fmt.Println(result, err)

	result, err = divide(1, 0)
	if err != nil {
		fmt.Println("failed:", err)
		return
	}

	fmt.Println(result)
}
```

```output
5 <nil>
failed: division by zero
```

The rules of the convention:

- The error is the **last** return value.
- On success, return a useful value and `nil`.
- On failure, return the zero value and a real error.
- The caller checks `err != nil` on the line after the call.

`<nil>` is what a nil error prints as. The third `fmt.Println(result)` never ran,
because the `return` inside the error branch left `main`.

:::warning
On failure, the first value is the **zero value and meaningless**. Using it without
checking the error is how a `0` ends up in a total, as lesson 8 showed with
`strconv.Atoi`.
:::

## You must use what is returned

```go main.go
package main

import "strconv"

func main() {
	n := strconv.Atoi("42")
	_ = n
}
```

```output
# command-line-arguments
./main.go:6:7: assignment mismatch: 1 variable but strconv.Atoi returns 2 values
```

Go will not let you quietly take one of two values. Either take both, or say
explicitly that you are discarding one with `_`.

That is the point: dropping an error has to be a thing you **wrote**, not a thing you
forgot.

## Named returns, and why to avoid them

```go main.go
package main

import "fmt"

func namedReturn(a, b int) (sum int, product int) {
	sum = a + b
	product = a * b
	return
}

func main() {
	s, p := namedReturn(3, 4)
	fmt.Println(s, p)
}
```

```output
7 12
```

Naming the results declares them as variables, and a bare `return` sends back
whatever they hold. It works, and it is usually a mistake.

The problem is that `return` no longer says what it returns. In a nine-line function
with three branches you have to read the whole body to know what a bare `return`
sends back, and an assignment missed on one path silently returns a zero.

Where they genuinely earn their place: documenting which of two same-typed results
is which. `func split(path string) (dir, file string)` is clearer than
`(string, string)` — so name them in the signature, and still return explicitly:

```go main.go
package main

import "fmt"

func split(total int) (whole, remainder int) {
	return total / 60, total % 60
}

func main() {
	fmt.Println(split(135))
}
```

```output
2 15
```

## Why it works

Multiple returns exist so that errors do not need exceptions.

In a language with exceptions, a function returns one value and failure travels a
second, invisible path. You cannot see from a call site whether it can fail. Go
returns both on the same path, so the signature tells you everything: `(int, error)`
can fail and `int` cannot.

The cost is visible and real — `if err != nil` three times in a twenty-line function
is the single most common complaint about Go. The compensation is that every place a
failure can happen is marked on the page, and no failure can skip past you
invisibly.

Two mechanical details worth knowing:

- **`nil` is the zero value of `error`**, so returning `nil` for success needs no
  special type.
- **Returns are copied like arguments.** Returning a large struct copies it;
  returning a pointer does not.

This convention is also why the blank identifier matters so much in Go. `v, _ :=
f()` is a sentence that says "I know this can fail and I am choosing to ignore it",
and it is greppable. In a code review, `_` next to an error is the thing to look at.

:::keypoints
- Several return values, with the error last by convention.
- Success returns a value and `nil`; failure returns the zero value and an error.
- You must consume every returned value, or discard it with `_`.
- On failure the other values are meaningless — check the error first.
- Name results to document them, but still return explicitly.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Taking one value from a two-value function | `assignment mismatch` | Take both, or use `_` |
| Using the result before checking the error | You get the zero value | `if err != nil` first |
| Putting the error first | Compiles, confuses every reader | Error last |
| A bare `return` in a long function | Unclear what it sends back | Return the values explicitly |
| Returning `err` without context | "file not found" with no idea which file | Wrap it — lesson 31 |

## Practice

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, err := strconv.Atoi("7")
	fmt.Println(n, err)
}
```

<details><summary>What is printed?</summary>

`7 <nil>`. The parse succeeded, so `n` is 7 and `err` is `nil`, which `fmt` prints as
`<nil>`.

A `nil` error is the normal, successful case — it is not an absence of information,
it *is* the information.

</details>

```go main.go
package main

import "fmt"

func lookup(id int) (string, error) {
	if id != 1 {
		return "", fmt.Errorf("no user with id %d", id)
	}
	return "Ada", nil
}

func main() {
	name, _ := lookup(99)
	fmt.Printf("Hello, %s\n", name)
}
```

<details><summary>What is printed, and what is wrong with it?</summary>

`Hello, ` with an empty name. The lookup failed and returned `""` with an error, and
the `_` threw that error away — so the program carried on with a meaningless value
and printed a greeting to nobody.

This is exactly the bug the two-value convention is designed to make visible. The
`_` is the tell.

</details>
