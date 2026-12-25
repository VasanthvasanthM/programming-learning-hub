---
title: Comments and style in Go
description: How to write comments and doc comments in Go, why gofmt means formatting is not an argument, and the naming rules that decide what other packages can see.
kind: lesson
track: go
block: A · Getting started
order: 7
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Use double slashes for comments and start a doc comment with the name of the thing it describes. Run gofmt and accept what it does. A capital first letter makes a name visible to other packages, and a lower-case one keeps it private.
faq:
  - question: Tabs or spaces in Go?
    answer: Tabs, because gofmt uses tabs and gofmt is not configurable. This is the point of it — nobody on a Go team spends any time on formatting, because there is nothing to decide.
  - question: Why does an unused import stop the build?
    answer: For the same reason an unused variable does. It is usually a leftover from an edit, it slows the build, and Go's position is that a warning would just be ignored. Your editor will remove them on save.
  - question: What makes a name exported?
    answer: A capital first letter. Name is visible to other packages, name is not. There is no public or private keyword — the case of the first letter is the whole mechanism.
  - question: Should I write snake_case or camelCase?
    answer: Neither, strictly — Go uses MixedCaps, so camelCase for private names and PascalCase for exported ones. Underscores in Go names are rare enough to look wrong.
---

Go takes most style decisions away from you on purpose. That sounds restrictive and
is mostly a relief.

| Rule | Go's answer |
| --- | --- |
| Formatting | `gofmt` — not a preference, and not negotiable |
| Visibility | A **capital** first letter exports it; lower case keeps it package-private |
| Doc comments | A comment directly above the declaration, with **no blank line** |
| Unused imports | A **compile error**, not a warning |
| `snake_case` | Legal, and wrong to every Go reader |

## Comments

```go main.go
package main

import "fmt"

// Count returns how many items are in stock.
// A doc comment starts with the name of the thing it describes.
func Count() int {
	return 3 // a trailing comment
}

/*
A block comment.
Rare in Go outside of a package summary at the top of a file.
*/

func main() {
	fmt.Println(Count())
}
```

```output
3
```

Two forms, and in practice you will use the first almost always:

- `//` to the end of the line.
- `/* */` across lines, mostly reserved for a package summary.

## Doc comments

A comment directly above a declaration, with no blank line between, is a **doc
comment**. It becomes that item's documentation on `pkg.go.dev` and in your editor.

The convention is to start with the name:

```go main.go
// Count returns how many items are in stock.
func Count() int
```

Not "This function returns…" or "Returns…". Start with `Count`, because the tooling
prints the sentence on its own and it needs to read as one.

## gofmt is not a preference

```bash
gofmt -w main.go
```

That rewrites your file to the standard layout: tabs for indentation, one blank
line between declarations, brackets where it says.

`gofmt` has **no options**. You cannot configure the brace style or the indent
width, because the whole value of it is that every Go file in the world looks the
same. Set your editor to run it on save and never think about it again.

`go vet` is its companion — it finds code that is legal and almost certainly wrong.
Run both.

## Naming decides visibility

This is the rule that catches people, because other languages use a keyword:

| Name | Visible to other packages | Convention |
|---|---|---|
| `Count` | yes | exported |
| `count` | no | private to the package |

There is no `public` or `private` in Go. **The case of the first letter is the
entire access-control mechanism**, and it applies to functions, types, struct
fields, constants and variables alike.

Beyond that:

- `MixedCaps`, not `snake_case`. So `maxRetries`, not `max_retries`.
- Short names for short lives. `i` in a loop, `r` for a reader, `buf` for a buffer.
- Long names for long lives. A package-level export earns a full word.
- No stuttering. In package `user`, call it `user.New`, not `user.NewUser`.
- Acronyms keep their case: `ServeHTTP` and `userID`, never `ServeHttp` or
  `userId`.

## Unused imports break the build

Like unused variables, an unused import is an error:

```go main.go
package main

import (
	"fmt"
	"os"
)

func main() {
	fmt.Println("hello")
}
```

```output
# command-line-arguments
./main.go:5:2: "os" imported and not used
```

## Why it works

All of this comes from one idea: Go optimises for **reading** code, because code is
read far more often than it is written.

- `gofmt` exists so that no reader ever has to adjust to someone else's layout, and
  so that a diff shows what changed rather than what was reformatted.
- Capital-letter exporting means you can see a name's visibility **at the call
  site**, without looking up its declaration. `user.Name` is exported; `user.name`
  would not compile from outside.
- Unused imports fail for the same reason unused variables do — they are nearly
  always leftovers, and a warning would be ignored.

The doc comment convention has a mechanical reason too. `go doc` prints the comment
with no context around it, so a sentence beginning "Returns the count" reads as a
fragment, while "Count returns the count" stands on its own.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| An unused import | `"os" imported and not used` — a compile error | Remove it, or let your editor do it on save |
| Writing `snake_case` | Compiles, reads wrong to everyone | `camelCase`, or `PascalCase` to export |
| Expecting a `private` keyword | There is none | A lower-case first letter |
| A blank line between a doc comment and its declaration | It stops being a doc comment, and tooling shows nothing | Put them adjacent |
| Arguing about formatting | Wasted time | Run `gofmt` |

## Practice

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	fmt.Println("hi")
}
```

<details><summary>Does this compile?</summary>

No. `strings` is imported and never used, so the build fails with
`./main.go:5:2: "strings" imported and not used`. Delete the line.

</details>

```go main.go
package main

type config struct {
	Host string
	port int
}
```

<details><summary>Which of these fields can another package read?</summary>

`Host` only. The capital letter exports it. `port` has a lower-case first letter, so
it is visible inside this package and nowhere else — and note that the type
`config` itself is private too, so another package could not name the type at all.

</details>

:::keypoints
- `gofmt` settles every formatting question; there is nothing to configure.
- Capitalisation **is** the visibility modifier.
- A doc comment must sit directly above its declaration, with no blank line.
- An unused import or variable breaks the build, by design.
:::
