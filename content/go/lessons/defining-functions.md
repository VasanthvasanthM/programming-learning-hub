---
title: Defining and calling functions in Go
description: How to declare a function, where the types go, why the capital letter on its name matters, and how functions are values you can pass around.
kind: lesson
track: go
block: D · Functions
order: 23
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Write func, the name, the parameters with their types, then the return type, then the body. Types come after names in Go, not before. A capital first letter makes the function visible to other packages, and a function is a value you can store and pass.
faq:
  - question: Why does the type come after the name?
    answer: Because it reads left to right and nests far better. func f(x int) int is unambiguous, while C's declaration syntax becomes unreadable for function pointers and arrays of them.
  - question: Can two parameters share one type?
    answer: Yes. func add(a, b int) means both are int. The type applies to every name up to it, which is why a, b int is shorter than a int, b int.
  - question: Does the order of functions in a file matter?
    answer: No. Go resolves names across the whole package, so main can call a function declared below it. This differs from a script language where definitions must come first.
  - question: What makes a function exported?
    answer: A capital first letter, exactly like a variable or a struct field. There is no export keyword — Count is visible to other packages and count is not.
---

A function declaration is `func`, a name, parameters with their types, the return
type, then the body.

:::syntax
```go
func add(a int, b int) int { return a + b }
func add(a, b int) int     { return a + b }   // same thing, shorter
func greet(name string)    { }                // no return
func (r Receiver) method() { }                // a method, block F
```
:::

:::warning
Types come **after** names in Go: `a int`, not `int a`. Getting this the wrong way
round is the most common first syntax error.
:::

## Declaring and calling

```go main.go
package main

import "fmt"

func add(a int, b int) int {
	return a + b
}

func shout(message string) {
	fmt.Println(message + "!")
}

func main() {
	fmt.Println(add(2, 3))
	shout("hello")
}
```

```output
5
hello!
```

`add` takes two `int` values and returns an `int`. `shout` returns nothing, so there
is no type before the opening brace.

## Sharing a type

```go main.go
package main

import "fmt"

func add(a, b int) int {
	return a + b
}

func describe(name, role string, age int) string {
	return fmt.Sprintf("%s (%s), %d", name, role, age)
}

func main() {
	fmt.Println(add(2, 3))
	fmt.Println(describe("Ada", "engineer", 36))
}
```

```output
5
Ada (engineer), 36
```

`a, b int` gives both the same type. In `describe`, `name, role string` covers the
first two and `age int` the third — the type applies to every name up to it.

## Order does not matter

```go main.go
package main

import "fmt"

func main() {
	fmt.Println(double(21))
}

func double(n int) int {
	return n * 2
}
```

```output
42
```

`main` calls `double` before it is declared. Go resolves names across the whole
package, so there is no need to order declarations or to forward-declare anything.

## Functions are values

```go main.go
package main

import (
	"fmt"
	"strings"
)

func apply(words []string, f func(string) string) []string {
	out := make([]string, 0, len(words))
	for _, w := range words {
		out = append(out, f(w))
	}
	return out
}

func main() {
	upper := strings.ToUpper
	fmt.Println(upper("hello"))

	fmt.Println(apply([]string{"a", "b"}, strings.ToUpper))
}
```

```output
HELLO
[A B]
```

A function can be assigned to a variable and passed to another function. The type of
`strings.ToUpper` is `func(string) string` — written exactly as the declaration is,
with the names left out.

## Why it works

Putting the type after the name is not a style choice, it is a readability fix.

C declares things by writing an expression that would produce the base type, which
works for `int x` and collapses for anything nested. A pointer to a function
returning a pointer to an array is famously unreadable in C. Go reads strictly left
to right: `func(string) string` is "a function taking a string, returning a string",
and it nests without becoming a puzzle.

Two other properties are worth knowing early.

**There is no overloading.** One name, one function. You cannot declare `add(int,
int)` and `add(float64, float64)` in the same package — the second is a redeclaration
error. Give them different names, or use generics.

**Arguments are copied.** Every call copies each argument, which is lesson 22's rule
applied to parameters. A struct parameter is a copy the function cannot change; a
slice parameter is a copy of the view, so the function can change the elements but
cannot make it longer.

The capital letter rule from lesson 7 applies here too, and it is worth saying again
because it is the whole of Go's access control: `Add` is visible to other packages,
`add` is not.

:::keypoints
- `func name(params) returnType { }` — types after names.
- `a, b int` gives both the same type.
- Declaration order within a package is irrelevant.
- A function is a value with a type like `func(string) string`.
- No overloading, and arguments are always copied.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Writing `int a` | `syntax error` | `a int` |
| Forgetting the return type | `too many return values` | Declare it before the brace |
| Declaring two functions with one name | Redeclaration error | Rename, or use generics |
| Expecting a struct parameter to be modified | The function got a copy | Pass a pointer |
| Putting the opening brace on its own line | `syntax error: unexpected semicolon` | Keep `{` on the same line |

## Practice

```go main.go
package main

import "fmt"

func mystery(a, b int) int {
	return a * b
}

func main() {
	fmt.Println(mystery(3, 4))
}
```

<details><summary>What are the parameter types?</summary>

Both are `int`. `a, b int` applies the single type to both names, so this is the same
as `a int, b int`. It prints `12`.

</details>

```go main.go
package main

func greet(name string) string {
	println("hello " + name)
}
```

<details><summary>Why does this not compile?</summary>

The function declares a `string` return type and never returns anything, so the
compiler reports `missing return`. Either return a value, or drop the `string` before
the brace since the function only prints.

Go will not let a function with a declared return type fall off the end — unlike C,
where it is merely a warning.

</details>
