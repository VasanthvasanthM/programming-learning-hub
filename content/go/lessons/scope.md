---
title: Scope and shadowing in Go
description: Which names are visible where, and the shadowing bug where := inside a block makes a new variable and silently leaves the outer one unchanged.
kind: lesson
track: go
block: D · Functions
order: 26
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A name is visible from where it is declared to the end of its enclosing braces. Using := inside a block creates a new variable even if that name already exists outside, which hides the outer one and is the most common silent bug in Go.
faq:
  - question: What exactly is shadowing?
    answer: Declaring a name inside a block that already exists outside it. The inner one hides the outer for the rest of the block, and the outer keeps its old value. It is legal and nothing warns you.
  - question: How do I spot a shadowing bug?
    answer: Run go vet -vettool with shadow, or look for := inside an if or a loop where the same name exists outside. The symptom is a variable that is unexpectedly zero or nil after the block.
  - question: Why does := inside if not reuse the outer variable?
    answer: Because := always declares in the current scope. To assign to the outer one, use plain = instead, and declare the new variables you need beforehand.
  - question: Are package-level variables bad?
    answer: Not inherently, but they are shared by every function in the package and by every goroutine, so they need a reason. A constant or a value passed as a parameter is usually better.
---

A name is visible from where it is declared to the closing brace of the block it is
in. Braces make scopes, and that includes the ones on `if`, `for` and `switch`.

## Block scope

```go main.go
package main

import "fmt"

var packageLevel = "visible everywhere in the package"

func main() {
	functionLevel := "visible in main"

	if true {
		blockLevel := "visible only in this if"
		fmt.Println(blockLevel)
	}

	for i := range 2 {
		fmt.Println("loop sees", i, functionLevel == "")
	}

	fmt.Println(packageLevel)
	fmt.Println(functionLevel)
}
```

```output
visible only in this if
loop sees 0 false
loop sees 1 false
visible everywhere in the package
visible in main
```

`blockLevel` and `i` do not exist after their closing braces. Referring to either one
below is a compile error, not a `nil`.

## Shadowing

Here is the bug. Watch `count`:

```go main.go
package main

import "fmt"

func main() {
	count := 1

	if true {
		count := 99
		fmt.Println("inside:", count)
	}

	fmt.Println("outside:", count)
}
```

```output
inside: 99
outside: 1
```

`count := 99` did not change `count`. It **declared a second variable** with the same
name, which hid the first for the rest of the block and then vanished.

Both are used, so there is no unused-variable error. Nothing warns you at all.

:::warning
`:=` **always declares** in the current scope. To change an outer variable from
inside a block, use `=` with no colon.
:::

## Where it actually bites

The realistic version involves an error:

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
		fmt.Println("inside:", value, err != nil)
	}

	fmt.Println("outside:", value, err == nil)
}
```

```output
inside: 0 true
outside: 0 true
```

Read the last line. Outside the block `err` is still `nil` — the parse failed, the
error was captured by a *different* `err` that no longer exists, and the code after
the block sees no error at all.

This is the single most expensive shadowing bug in Go, because the symptom is a
failure that silently never happened.

The fix is `=` rather than `:=`:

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
		fmt.Println("inside:", value, err != nil)
	}

	fmt.Println("outside:", value, err == nil)
}
```

```output
inside: 0 true
outside: 0 false
```

Now the outer `err` holds the failure, and `err == nil` is `false` where it should
be.

## The useful kind of shadowing

Not all of it is a bug. The init statement from lesson 9 shadows on purpose, to keep
a name alive for exactly as long as it is needed:

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	if n, err := strconv.Atoi("42"); err == nil {
		fmt.Println("parsed", n)
	}

	if n, err := strconv.Atoi("7"); err == nil {
		fmt.Println("parsed", n)
	}
}
```

```output
parsed 42
parsed 7
```

Two separate `n` and `err` pairs, each confined to its own `if`. Neither can leak
into the other, which is exactly what you want when the names are this generic.

## Why it works

Go resolves a name by looking outwards: the current block, then the block around it,
then the function, then the package, then the universe block where `len` and `int`
live. The first match wins.

`:=` declares in the **current** block, always. That is the whole mechanism — there
is no rule about whether the name already exists outside, because the outer name is
in a different scope and the two can coexist.

The one exception is the multi-variable case, and it is the source of the confusion:

```
value, err := f()    // inside a block where err already exists outside
```

Within **one** scope, `:=` needs at least one new name and reuses the rest — so at
the top level of a function this assigns to the existing `err`. Inside a nested
block it declares both, because neither exists *in that block*. The same two
characters do different things depending on which brace you are inside, and that is
why the bug is so easy to write.

Go ships `go vet` but shadow detection is not in the default set; it is a separate
analyser (`shadow`), which is worth enabling if you have been bitten.

:::keypoints
- Braces make scopes — including `if`, `for` and `switch`.
- `:=` always declares in the current block, hiding any outer name.
- Use `=` to assign to a variable from an outer scope.
- The classic bug is a shadowed `err` that leaves the outer one `nil`.
- Shadowing in an `if` init statement is deliberate and good.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `:=` inside a block on an outer name | Declares a second variable, outer unchanged | `=` |
| A shadowed `err` | The outer `err` stays `nil`, failure vanishes | Declare both outside, assign with `=` |
| Using a loop variable after the loop | `undefined` | Declare it before the loop |
| Assuming `go vet` catches shadowing | It is not in the default analysers | Enable the `shadow` analyser |
| Package-level variables for convenience | Shared by every function and goroutine | Pass a parameter |

## Practice

```go main.go
package main

import "fmt"

func main() {
	x := "outer"

	for range 1 {
		x := "inner"
		_ = x
	}

	fmt.Println(x)
}
```

<details><summary>What is printed?</summary>

`outer`. The `x := "inner"` declared a new variable scoped to the loop body, and the
`_ = x` is there only to stop the unused-variable error.

Note what that means: in real code the inner `x` would be used for something, and
the outer one would silently keep its old value.

</details>

```go main.go
package main

import "fmt"

func main() {
	total := 0

	if true {
		total = 5
	}

	fmt.Println(total)
}
```

<details><summary>Why does this one work?</summary>

It prints `5`. The assignment uses `=`, not `:=`, so it changes the existing `total`
rather than declaring a new one.

That single character is the whole difference between this and the shadowing bug
above.

</details>
