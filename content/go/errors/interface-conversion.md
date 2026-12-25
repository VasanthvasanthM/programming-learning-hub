---
title: "Go panic: interface conversion"
description: Why a type assertion crashes when the value is a different type, how the comma-ok form makes it safe, and when a type switch is the better answer.
kind: error
track: go
slug: interface-conversion
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You asserted an interface value to a type it does not hold. The single-value form v.(T) panics when wrong — use v, ok := v.(T) to get a zero value and false instead, or a type switch when there are several possibilities.
related:
  - nil-pointer-dereference
  - cannot-use-as-value
faq:
  - question: What is a type assertion for?
    answer: Getting the concrete value back out of an interface. Once something is stored as any or as an interface, the compiler no longer knows its type, so you ask at runtime.
  - question: Should I ever use the single-value form?
    answer: Only when a wrong type is a programmer error you want to crash on. Anywhere the value comes from outside your code — JSON, a plugin, user input — use the comma-ok form.
  - question: Why does the message name interface {} rather than any?
    answer: Because any is a type alias for interface{}, added in Go 1.18 for readability. The runtime still reports the original spelling.
  - question: How do I assert to an interface rather than a concrete type?
    answer: The same way. v.(io.Reader) succeeds if the dynamic type has those methods, which is how you probe for an optional capability such as io.Closer.
---

```go main.go
package main

import "fmt"

func main() {
	var value any = "hello"

	n := value.(int)
	fmt.Println(n)
}
```

```output
panic: interface conversion: interface {} is string, not int

goroutine 1 [running]:
main.main()
	./main.go:8
exit status 2
```

The message names both types: what is actually in there, and what you asked for.

## The fix: comma-ok

```go main.go
package main

import "fmt"

func main() {
	var value any = "hello"

	if n, ok := value.(int); ok {
		fmt.Println("it was an int:", n)
	} else {
		fmt.Println("not an int; n is the zero value:", n)
	}

	s, ok := value.(string)
	fmt.Printf("%q %t\n", s, ok)
}
```

```output
not an int; n is the zero value: 0
"hello" true
```

Two forms, one of which cannot panic:

| Written | On the wrong type |
|---|---|
| `v.(T)` | **panics** |
| `v, ok := v.(T)` | zero value, `ok == false` |

Use the second whenever the value came from outside your own code.

## Cause 1 · JSON gives you any

The most common source, because `encoding/json` decodes into `map[string]any`:

```go main.go
package main

import (
	"encoding/json"
	"fmt"
)

func main() {
	var data map[string]any
	json.Unmarshal([]byte(`{"name":"Ada","age":36}`), &data)

	name, _ := data["name"].(string)
	fmt.Printf("name: %q\n", name)

	age, ok := data["age"].(int)
	fmt.Println("age as int:", age, ok)

	ageFloat, ok := data["age"].(float64)
	fmt.Println("age as float64:", ageFloat, ok)
}
```

```output
name: "Ada"
age as int: 0 false
age as float64: 36 true
```

Read the last two lines. **Every JSON number decodes as `float64`**, never as `int`,
whatever it looks like in the document. `data["age"].(int)` panics with the
single-value form and quietly gives `0` with comma-ok.

This is the single most common cause of this panic in real code.

## Cause 2 · a missing map key

```go main.go
package main

import "fmt"

func main() {
	data := map[string]any{"a": 1}

	v, ok := data["missing"]
	fmt.Println(v, ok)

	s, ok2 := data["missing"].(string)
	fmt.Printf("%q %t\n", s, ok2)
}
```

```output
<nil> false
"" false
```

A missing key gives a **nil interface**, and asserting a nil interface to anything
fails. With the single-value form the message reads
`interface conversion: interface {} is nil, not string` — the word `nil` where a type
should be is the clue.

## A type switch, when there are several

```go main.go
package main

import "fmt"

func describe(v any) string {
	switch value := v.(type) {
	case nil:
		return "nothing"
	case int:
		return fmt.Sprintf("int %d", value)
	case string:
		return fmt.Sprintf("string %q", value)
	case []int:
		return fmt.Sprintf("slice of %d ints", len(value))
	default:
		return fmt.Sprintf("something else: %T", value)
	}
}

func main() {
	for _, v := range []any{nil, 42, "text", []int{1, 2}, 3.5} {
		fmt.Println(describe(v))
	}
}
```

```output
nothing
int 42
string "text"
slice of 2 ints
something else: float64
```

`switch v := v.(type)` tests several types in one statement, and `value` has the right
concrete type inside each case. It cannot panic, and it handles `nil` as a case of its
own.

Reach for this whenever you would otherwise chain comma-ok assertions.

## Asserting to an interface

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	var r any = strings.NewReader("some text")

	if _, ok := r.(interface{ Len() int }); ok {
		fmt.Println("it has a Len method")
	}

	if _, ok := r.(interface{ Close() error }); ok {
		fmt.Println("it is closeable")
	} else {
		fmt.Println("not closeable")
	}
}
```

```output
it has a Len method
not closeable
```

An assertion to an **interface** asks whether the dynamic type has those methods. This
is how the standard library probes for optional capabilities — checking for
`io.Closer` before closing, or for `fmt.Stringer` before printing.
