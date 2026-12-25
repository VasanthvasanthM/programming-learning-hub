---
title: Printing and reading input in Go
description: Println, Printf and Sprintf, the formatting verbs worth memorising, and how to read a line of typed input with bufio.Scanner.
kind: lesson
track: go
block: A · Getting started
order: 5
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Use fmt.Println for quick output, fmt.Printf when you want control over the format, and fmt.Sprintf to build a string instead of printing it. Read typed input with a bufio.Scanner wrapped round os.Stdin.
faq:
  - question: What is the difference between Print and Println?
    answer: Println adds a newline at the end and a space between every argument. Print adds neither, except between two arguments that are both values rather than strings. Println is what you want nearly always.
  - question: Which verb should I use when I am not sure?
    answer: Use %v. It prints any value in a sensible default form, and %+v adds field names when the value is a struct. Both are the ones you will reach for most while debugging.
  - question: Why does my Printf output run together?
    answer: Because Printf adds no newline of its own. You have to end the format string with \n yourself, which is the most common surprise when moving from Println.
  - question: Why does Scanner only read one line at a time?
    answer: Because that is its default split function. Call Scan in a loop to read every line, and check Text after each call. For very long lines you can raise its buffer with Buffer.
---

Three functions cover almost all printing in Go, and they all live in `fmt`.

| Function | Use it for |
|---|---|
| `fmt.Println` | quick output, spaces and a newline added |
| `fmt.Printf` | exact control over the format |
| `fmt.Sprintf` | the same, but returns a string instead of printing |

**The verbs worth knowing**

| Verb | Prints |
| --- | --- |
| `%v` | The value, default format |
| `%+v` | A struct **with field names** |
| `%#v` | Go syntax for the value |
| `%T` | The type |
| `%d` / `%s` / `%f` | Number / string / float |
| `%q` | Quoted — shows whitespace |
| `%.2f` | Two decimal places |

:::warning
`Printf` adds **no** newline. End the format with `\n`.
:::

## Println and Print

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("a", "b", 1, 2, "c")
	fmt.Print("a", "b", 1, 2, "c\n")
}
```

```output
a b 1 2 c
ab1 2c
```

`Println` puts a space between every argument and a newline at the end.

`Print` does neither — look at `ab1` on the second line. It only inserts a space
between two neighbouring values when **neither** is a string, which is why `1 2`
has one and `ab` does not. This is a rule nobody remembers; use `Println`.

## Printf and its verbs

`Printf` takes a format string with **verbs** marking where values go:

```go main.go
package main

import "fmt"

func main() {
	fmt.Printf("%d|%s|%q|%t\n", 42, "hi", "hi", true)
	fmt.Printf("%f|%.2f|%6.2f\n", 3.5, 3.14159, 3.14159)
}
```

```output
42|hi|"hi"|true
3.500000|3.14|  3.14
```

The ones worth memorising:

| Verb | Prints | Example output |
|---|---|---|
| `%v` | any value, default form | `{3 4}` |
| `%+v` | same, with struct field names | `{X:3 Y:4}` |
| `%T` | the type | `main.point` |
| `%d` | whole number | `42` |
| `%s` | string | `hi` |
| `%q` | quoted string | `"hi"` |
| `%t` | boolean | `true` |
| `%f` | decimal | `3.500000` |
| `%.2f` | decimal, 2 places | `3.14` |

Note `%f` defaults to six decimal places. Use `%.2f` for money-like output, and
`%6.2f` to pad to a width of six for a column.

## %v and %+v on a struct

```go main.go
package main

import "fmt"

type point struct {
	X, Y int
}

func main() {
	p := point{3, 4}
	fmt.Printf("%v\n", p)
	fmt.Printf("%+v\n", p)
	fmt.Printf("%T\n", p)
}
```

```output
{3 4}
{X:3 Y:4}
main.point
```

`%+v` is the one to use while debugging. `{X:3 Y:4}` tells you which number is
which, and `{3 4}` does not.

## Building a string instead of printing

```go main.go
package main

import "fmt"

func main() {
	id := fmt.Sprintf("user-%d", 7)
	fmt.Println(id, len(id))
}
```

```output
user-7 6
```

`Sprintf` is the same formatting, returned rather than printed. Use it for log
messages, file names and anything you want to pass on.

## Reading input

Reading typed input needs `bufio.Scanner` around `os.Stdin`:

```go main.go
package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	scanner := bufio.NewScanner(os.Stdin)

	fmt.Print("Your name: ")
	if scanner.Scan() {
		fmt.Println("Hello,", scanner.Text())
	}
}
```

That one has no output block, because there is nobody here to type at it. The same
code reading from a fixed string instead can be run and checked:

```go main.go
package main

import (
	"bufio"
	"fmt"
	"strings"
)

func main() {
	input := strings.NewReader("Ada\nGrace\n")
	scanner := bufio.NewScanner(input)

	for scanner.Scan() {
		fmt.Println("Hello,", scanner.Text())
	}
}
```

```output
Hello, Ada
Hello, Grace
```

`Scan` reads one line and reports whether it got one. `Text` returns that line
**without** the newline. When input runs out, `Scan` returns false and the loop
ends.

## Why it works

`Scanner` wraps anything that can be read from, which is why swapping `os.Stdin`
for a `strings.Reader` changed nothing else. Both satisfy `io.Reader`, the
interface meaning "bytes can be read from me".

That is a pattern you will meet constantly in Go: a function takes an interface
describing what it needs, so a file, a network connection, a string and a test
fixture are all interchangeable. Block F covers interfaces properly.

Two practical consequences:

- `Scan` returning false means **either** end of input **or** an error. Call
  `scanner.Err()` afterwards if you need to tell them apart.
- `Text` reuses its buffer, so keep a copy if you store the line rather than using
  it immediately.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Forgetting `\n` in a `Printf` | The next output runs straight on | End the format with `\n` |
| Mismatching verbs and arguments | `%!d(string=hi)` rather than a failure | `go vet` catches it; the compiler does not |
| `Print` expecting spaces | It only separates two neighbouring non-strings | `Println` |
| Expecting `Text` to include the newline | It strips it | Nothing to do |
| Reading a number with `Scan` and using it as one | `Text` returns a string | `strconv.Atoi` |

## Practice

```go main.go
package main

import "fmt"

func main() {
	fmt.Printf("%d items", 3)
	fmt.Printf("%d more", 4)
}
```

<details><summary>What does this print?</summary>

`3 items4 more`, on one line with no newline at the end. Neither `Printf` adds one,
so the second runs straight on from the first. End the format string with `\n`.

</details>

```go main.go
package main

import "fmt"

func main() {
	fmt.Printf("%s is %d\n", 42, "Ada")
}
```

<details><summary>What goes wrong here?</summary>

The arguments are the wrong way round, so you get
`%!s(int=42) is %!d(string=Ada)`. Go prints a complaint in place of each value
rather than refusing to run. It compiles fine — `go vet` is what catches this.

</details>

:::keypoints
- `Println` adds a newline and spaces; `Printf` adds neither.
- `%v` is the general verb, and `%+v` shows struct field names — the debugging default.
- A mismatched verb prints an error **into** your output rather than failing.
- `go vet` catches format mistakes the compiler allows.
- Input arrives as text; convert it with `strconv`.
:::
