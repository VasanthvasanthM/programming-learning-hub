---
title: "Go error: declared and not used"
description: Why Go refuses to build when a variable is never read, what the blank identifier is for, and the three places this error actually comes from.
kind: error
track: go
slug: declared-and-not-used
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You declared a variable and never read it. Go treats that as an error rather than a warning, because it is nearly always a leftover line or a name misspelled where it was meant to be used. Delete it, or assign to the blank identifier if discarding is deliberate.
related:
  - imported-and-not-used
  - no-new-variables
faq:
  - question: Why is this an error and not a warning?
    answer: Because warnings get ignored. Go's position is that an unused variable is almost always a real mistake, so the build should stop rather than print something nobody reads.
  - question: Does it apply to constants too?
    answer: No. An unused constant is fine, because constants are often declared as a set where any one code path uses only some of them. The rule covers variables only.
  - question: What about function parameters?
    answer: They are exempt. An unused parameter is legal, because the signature may be fixed by an interface you are implementing and you cannot simply drop it.
  - question: How do I keep a variable while I am still writing the code?
    answer: Assign it to the blank identifier — _ = value — which silences the rule without deleting anything. Remove that line once the real use exists.
---

```go main.go
package main

import "fmt"

func main() {
	total := 10
	subtotal := 4
	fmt.Println(total)
}
```

```output
# command-line-arguments
./main.go:7:2: declared and not used: subtotal
```

The build fails and no executable is produced. This is the most common first error in
Go, and it is almost always telling you something true.

## Cause 1 · a leftover from an edit

The usual case. You changed what the code does and left a line behind:

```go main.go
package main

import "fmt"

func main() {
	prices := []int{100, 250}

	total := 0
	for _, p := range prices {
		total += p
	}

	fmt.Println(total)
}
```

```output
350
```

Delete the unused line and the build passes. Nothing clever is needed.

## Cause 2 · a misspelling on the line that should have used it

This is why the rule earns its place. Look carefully:

```go main.go
package main

import "fmt"

func main() {
	userName := "Ada"
	fmt.Println("Hello")
	_ = userName
}
```

```output
Hello
```

Without the `_ =` line, Go reports `declared and not used: userName` — and that
message is pointing at a real bug: the greeting was supposed to include the name.

In a language that merely warns, this ships.

## Cause 3 · you genuinely want to discard it

Use the **blank identifier**:

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	_, err := strconv.Atoi("not a number")
	fmt.Println("error was:", err != nil)

	quotient, _ := 17/5, 17%5
	fmt.Println(quotient)
}
```

```output
error was: true
3
```

`_` is not a variable. You cannot read it back, and it is exempt from the rule
precisely because writing it is an explicit statement that you do not want the value.

:::warning
`_ = value` silences the rule but does not fix anything. It is fine while you are
still writing the code, and a smell left in a commit.
:::

## What is exempt

| Thing | Exempt |
|---|---|
| Local variable | **no** — this error |
| Function parameter | yes |
| Named return value | yes |
| Constant | yes |
| Package-level variable | yes |
| Imported package | no — a different error |

Parameters are exempt because an interface may dictate the signature. Package-level
variables are exempt because another file in the package may use them.

## The one that looks the same and is not

A variable that is only ever **assigned to** still counts as unused:

```go main.go
package main

import "fmt"

func main() {
	count := 0
	count = 5
	fmt.Println("done")
	_ = count
}
```

```output
done
```

Remove the `_ = count` and Go still reports `declared and not used: count`, even
though there are two statements mentioning it. Assigning is not using — only reading
counts.

## FAQ in code

```go main.go
package main

import "fmt"

func process(id int, verbose bool) string {
	return fmt.Sprint(id)
}

func main() {
	fmt.Println(process(7, true))
}
```

```output
7
```

`verbose` is never read and the build is fine, because it is a **parameter**. Had it
been declared inside the function, it would not be.
