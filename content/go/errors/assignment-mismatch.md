---
title: "Go error: assignment mismatch"
description: Why taking one value from a two-value function will not compile, what the blank identifier is for, and why this rule stops errors being dropped.
kind: error
track: go
slug: assignment-mismatch
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: The number of variables on the left does not match the number of values on the right. Nearly always it is a function returning a result and an error where you took only the result — take both, or discard one with the blank identifier.
related:
  - no-new-variables
  - cannot-use-as-value
  - missing-return
faq:
  - question: Why will Go not let me ignore the extra value?
    answer: Because the extra value is usually an error, and silently dropping it is the failure the whole convention exists to prevent. Ignoring it must be something you wrote.
  - question: Can I assign a two-value call to one variable to inspect later?
    answer: No. There is no tuple type in Go, so there is nothing for one variable to hold. Take both values, or wrap the call in a function that returns one thing.
  - question: What is the comma-ok form?
    answer: The same rule applied to map lookups, type assertions and channel receives. Each can yield one or two values, and the second tells you whether the first is meaningful.
  - question: Why does my own function report this when I return two values?
    answer: Check the signature declares both. Returning two values from a function declared to return one is a different error — too many return values.
---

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

The message counts both sides for you. One variable, two values.

## The fix

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, err := strconv.Atoi("42")
	if err != nil {
		fmt.Println("failed:", err)
		return
	}
	fmt.Println(n)

	ignored, _ := strconv.Atoi("7")
	fmt.Println(ignored)
}
```

```output
42
7
```

Either take both and check the error, or discard it with `_`. There is no third
option, and that is deliberate.

:::warning
`_` on an error is a written decision to ignore a failure. It is greppable, and in
review it is the thing to look at. Use it only when you genuinely do not care.
:::

## Cause 1 · the comma-ok forms

Three operations in Go yield one or two values, and the second always means "was the
first real":

```go main.go
package main

import "fmt"

func main() {
	m := map[string]int{"a": 1}

	value, ok := m["a"]
	missing, ok2 := m["zzz"]
	fmt.Println(value, ok, missing, ok2)

	var anything any = "text"
	s, isString := anything.(string)
	n, isInt := anything.(int)
	fmt.Printf("%q %t %d %t\n", s, isString, n, isInt)

	ch := make(chan int, 1)
	ch <- 5
	close(ch)
	first, open := <-ch
	second, stillOpen := <-ch
	fmt.Println(first, open, second, stillOpen)
}
```

```output
1 true 0 false
"text" true 0 false
5 true 0 false
```

| Operation | One value | Two values |
|---|---|---|
| `m[k]` | the value | value, present |
| `v.(T)` | the value, **panics** if wrong | value, succeeded |
| `<-ch` | the value | value, channel open |

The type assertion is the important row. `v.(int)` on a string **panics**; `v, ok :=
v.(int)` returns zero and `false`. Taking two values is how you make it safe.

## Cause 2 · more returns than you remembered

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	parts := strings.SplitN("a:b:c", ":", 2)
	fmt.Println(parts, len(parts))

	before, after, found := strings.Cut("a:b:c", ":")
	fmt.Println(before, after, found)
}
```

```output
[a b:c] 2
a b:c true
```

`strings.Cut` returns **three** values. Writing `before, after := strings.Cut(...)`
gives `assignment mismatch: 2 variables but strings.Cut returns 3 values`.

When the count surprises you, the message tells you the real number — read it rather
than guessing.

## Cause 3 · the reverse, in a return

```go main.go
package main

import "fmt"

func divide(a, b int) (int, error) {
	if b == 0 {
		return 0, fmt.Errorf("cannot divide %d by zero", a)
	}
	return a / b, nil
}

func main() {
	q, err := divide(10, 2)
	fmt.Println(q, err)
}
```

```output
5 <nil>
```

A function declared `(int, error)` must return both on every path. `return a / b`
alone is `not enough return values`, and `return a / b, nil, nil` is `too many return
values` — both naming the counts, like this error does.

## Why the rule exists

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

```output
4
```

That compiles, runs, and gives the wrong answer — `"two"` returned `0` and the `_`
hid the error.

Now imagine Go had let you write `n := strconv.Atoi(s)` with the error dropped
automatically. The same bug, with nothing on the page to show it. The mismatch error
is what forces the `_` to be visible.
