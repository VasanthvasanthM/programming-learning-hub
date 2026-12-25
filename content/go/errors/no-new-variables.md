---
title: "Go error: no new variables on left side of :="
description: The difference between declaring with := and assigning with =, why one new name on the left is enough, and the shadowing bug hiding behind the same rule.
kind: error
track: go
slug: no-new-variables
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You used := on names that all already exist in this scope. := declares, so it needs at least one new name; to change existing variables use = with no colon. In a nested block the same line declares new variables instead, which is the shadowing trap.
related:
  - assignment-mismatch
  - undefined
faq:
  - question: Why does value, err := f() work twice in a row?
    answer: Because := needs only ONE new name on the left. The second call introduces a new value variable and reuses the existing err, which is why the pattern reads so cleanly.
  - question: When do I use var instead?
    answer: When you want the zero value with nothing to assign, or you need a type inference would get wrong, or you are outside a function where := is not allowed at all.
  - question: Why did my := inside an if not change the outer variable?
    answer: Because it declared a new one scoped to that block. The outer variable keeps its old value and nothing warns you — the most expensive quiet bug in Go.
  - question: Does this rule apply across scopes?
    answer: No, and that is the problem. It only considers names in the CURRENT block, so the same line is an error at the top of a function and legal inside an if.
---

```go main.go
package main

func main() {
	count := 1
	count := 2
	_ = count
}
```

```output
# command-line-arguments
./main.go:5:8: no new variables on left side of :=
```

`:=` **declares**. Declaring `count` twice in one scope is the error.

## The fix

```go main.go
package main

import "fmt"

func main() {
	count := 1
	count = 2
	fmt.Println(count)
}
```

```output
2
```

One character. `:=` declares and assigns; `=` assigns to something that exists.

| Written | Means |
|---|---|
| `x := 1` | declare `x` and set it |
| `x = 2` | set the existing `x` |
| `var x int` | declare `x` as zero |
| `var x int = 1` | declare with a type and a value |

## One new name is enough

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	first, err := strconv.Atoi("1")
	if err != nil {
		return
	}

	second, err := strconv.Atoi("2")
	if err != nil {
		return
	}

	fmt.Println(first, second)
}
```

```output
1 2
```

The second `:=` is fine. `second` is new, so the rule is satisfied, and `err` is
**reused** rather than redeclared.

This is why Go code reads the way it does — you can write `x, err := f()` repeatedly
down a function without inventing `err2` and `err3`.

:::tip
In one scope, `:=` declares the new names on the left and assigns to the rest. That
is the whole rule, and it is what makes the repeated-`err` pattern legal.
:::

## The trap: the same line inside a block

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	var err error
	value := 0

	if true {
		value, err := strconv.Atoi("not a number")
		fmt.Println("inside the block:", value, err != nil)
	}

	fmt.Println("after the block:", value, "err is nil:", err == nil)
}
```

```output
inside the block: 0 true
after the block: 0 err is nil: true
```

No error this time — and that is worse.

Inside the `if`, neither `value` nor `err` exists **in that block**, so `:=` declared
both. The outer `err` never received the failure, and the last line proves it:
`err is nil: true`, after a parse that definitely failed.

The fix is `=`:

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	var err error
	var value int

	if true {
		value, err = strconv.Atoi("not a number")
		fmt.Println("inside the block:", value, err != nil)
	}

	fmt.Println("after the block:", value, "err is nil:", err == nil)
}
```

```output
inside the block: 0 true
after the block: 0 err is nil: false
```

:::warning
`no new variables` and the silent shadowing bug are the **same rule** seen from two
sides. At the top of a function it is a helpful error; one brace deeper it compiles
and loses your error. `go vet` does not catch the second by default — the `shadow`
analyser does.
:::

## Outside a function, := is not allowed at all

```go main.go
package main

import "fmt"

var greeting = "hello"

func main() {
	fmt.Println(greeting)
}
```

```output
hello
```

Writing `greeting := "hello"` at package level gives
`syntax error: non-declaration statement outside function body` — a different error
for the same confusion, because `:=` is a statement and only declarations live at
package level.
