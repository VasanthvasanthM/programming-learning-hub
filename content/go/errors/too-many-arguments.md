---
title: "Go error: too many arguments in call"
description: Why Go counts arguments exactly, what the have and want lines are telling you, and the variadic spread that looks like the wrong count.
kind: error
track: go
slug: too-many-arguments
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: The call passes a different number of arguments than the function declares. Go has no default parameters and no overloading, so every parameter is required exactly once — the have and want lines in the message show both signatures.
related:
  - cannot-use-as-value
  - assignment-mismatch
faq:
  - question: Why does Go not have default parameters?
    answer: Because with no overloading they would be the only way to vary a call, and a call with arguments omitted says nothing about what it does. Pass an options struct instead.
  - question: What do the have and want lines mean?
    answer: have is the types you passed and want is the types declared. Comparing the two usually shows immediately whether you added one, missed one, or passed them in the wrong order.
  - question: Why does number appear in the have line instead of int?
    answer: Because untyped constants have no type yet at that point in checking. Go prints number for a numeric literal whose type was never settled.
  - question: How do I pass a slice to a variadic function?
    answer: With three dots after it — f(values...). Without them the slice counts as one argument of the wrong type, which is a different error.
---

```go main.go
package main

func greet(name string) {
	println(name)
}

func main() {
	greet("Ada", "extra")
}
```

```output
# command-line-arguments
./main.go:8:15: too many arguments in call to greet
	have (string, string)
	want (string)
```

The two extra lines are the useful part. **`have`** is what you passed, **`want`** is
what the function declares.

## The fix

```go main.go
package main

import "fmt"

func greet(name string) {
	fmt.Println("hello", name)
}

func greetWith(greeting, name string) {
	fmt.Println(greeting, name)
}

func main() {
	greet("Ada")
	greetWith("hi", "Ada")
}
```

```output
hello Ada
hi Ada
```

Go has **no overloading**, so one name means one signature. Two different argument
lists need two different functions.

## Too few is the same error, reversed

```go main.go
package main

import "fmt"

func rectangle(width, height int) int {
	return width * height
}

func main() {
	fmt.Println(rectangle(3, 4))
}
```

```output
12
```

`rectangle(3)` gives:

```text
not enough arguments in call to rectangle
	have (number)
	want (int, int)
```

Note `number` rather than `int` in the `have` line — an untyped constant has no
settled type at that point in checking, so Go prints what it knows.

There is no default for `height` to fall back on. Go has no default parameter values
at all.

## The options-struct substitute

```go main.go
package main

import "fmt"

type ServerOptions struct {
	Host    string
	Port    int
	Verbose bool
}

func start(opts ServerOptions) string {
	if opts.Host == "" {
		opts.Host = "localhost"
	}
	if opts.Port == 0 {
		opts.Port = 8080
	}
	return fmt.Sprintf("%s:%d verbose=%t", opts.Host, opts.Port, opts.Verbose)
}

func main() {
	fmt.Println(start(ServerOptions{}))
	fmt.Println(start(ServerOptions{Port: 9000, Verbose: true}))
}
```

```output
localhost:8080 verbose=false
localhost:9000 verbose=true
```

One parameter, any number of settings. The zero values act as defaults, the call site
names the fields, and adding a field later breaks nobody.

This is what Go code does instead of default parameters.

## Variadic: the count that is not a count

```go main.go
package main

import "fmt"

func sum(nums ...int) int {
	total := 0
	for _, n := range nums {
		total += n
	}
	return total
}

func main() {
	fmt.Println(sum())
	fmt.Println(sum(1, 2, 3))

	values := []int{4, 5, 6}
	fmt.Println(sum(values...))
}
```

```output
0
6
15
```

A variadic parameter accepts any number, so none of those is a count error.

The failure here looks different:

```go main.go
package main

func sum(nums ...int) int {
	return len(nums)
}

func main() {
	values := []int{1, 2}
	_ = sum(values)
}
```

```output
# command-line-arguments
./main.go:9:10: cannot use values (variable of type []int) as int value in argument to sum
```

Missing the `...` makes the slice **one argument of the wrong type**, so you get
`cannot use ... as int value` rather than a count error. Add the three dots.

## Methods count their receiver separately

```go main.go
package main

import "fmt"

type Rect struct{ W, H int }

func (r Rect) Scale(factor int) int {
	return r.W * r.H * factor
}

func main() {
	r := Rect{W: 2, H: 3}

	fmt.Println(r.Scale(2))
	fmt.Println(Rect.Scale(r, 2))
}
```

```output
12
12
```

Both forms are the same call. `r.Scale(2)` passes one argument; the method-expression
form `Rect.Scale(r, 2)` passes two, because the receiver becomes the first.

So a `have (Rect, number) want (int)` message means you wrote the second form by
accident — usually by typing the type's name where you meant the variable.
