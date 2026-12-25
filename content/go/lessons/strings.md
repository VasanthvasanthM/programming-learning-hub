---
title: Strings in Go
description: The strings package functions you will actually use, why len counts bytes rather than characters, and how to build a string without creating rubbish.
kind: lesson
track: go
block: C · Data structures
order: 15
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A Go string is a read-only sequence of bytes holding UTF-8 text. The strings package has the functions you need, len gives you bytes rather than characters, and strings.Builder is how you join many pieces efficiently.
faq:
  - question: Why does len give the wrong answer for accented text?
    answer: It is not wrong, it is counting bytes. UTF-8 stores most accented characters in two bytes and emoji in four, so len("héllo") is 6. Use len([]rune(s)) when you want characters.
  - question: Can I change one character in a string?
    answer: No. Strings are immutable, so s[0] = 'J' does not compile. Convert to []byte or []rune, change that, and convert back.
  - question: Why use strings.Builder instead of +=?
    answer: Because += makes a whole new string every time, so joining a thousand pieces allocates a thousand strings. Builder writes into one growing buffer and produces the string once.
  - question: Is comparing strings with == safe?
    answer: Yes, and it compares contents rather than addresses. There is no equals method to remember, and no trap like Java's string interning.
---

A Go string is a read-only sequence of **bytes** that normally holds UTF-8 text.
That last word is where the surprises come from.

| | |
| --- | --- |
| A string is | Immutable **bytes**, conventionally UTF-8 |
| `len(s)` | Counts **bytes**, not characters |
| `s[0]` | A `byte` — a number |
| Characters | `len([]rune(s))`, or `for _, r := range s` |
| Building in a loop | `strings.Builder` |

:::warning
`accented[0:2]` can cut a character in half and produce invalid UTF-8.
:::

## The functions you will use

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	s := "Hello, Go"

	fmt.Println(strings.ToUpper(s))
	fmt.Println(strings.Contains(s, "Go"))
	fmt.Println(strings.HasPrefix(s, "Hello"))
	fmt.Println(strings.Index(s, "Go"))
	fmt.Println(strings.ReplaceAll("aaa", "a", "b"))
}
```

```output
HELLO, GO
true
true
7
bbb
```

| Function | Does |
|---|---|
| `ToUpper` / `ToLower` | change case |
| `Contains` | is this substring in there |
| `HasPrefix` / `HasSuffix` | starts or ends with |
| `Index` | position, or `-1` if absent |
| `ReplaceAll` | swap every occurrence |
| `TrimSpace` | strip surrounding whitespace |
| `Split` / `Join` | string to slice and back |
| `Fields` | split on any run of whitespace |

## Splitting and joining

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	fmt.Println(strings.Split("a,b,c", ","))
	fmt.Println(strings.Join([]string{"x", "y"}, "-"))
	fmt.Println(strings.Fields("  a  b   c "))
	fmt.Println(strings.TrimSpace("  pad  ") + "|")
}
```

```output
[a b c]
x-y
[a b c]
pad|
```

`Split` wants an exact separator. `Fields` splits on any run of whitespace, which is
what you usually want for text typed by a person.

## len counts bytes

```go main.go
package main

import "fmt"

func main() {
	plain := "hello"
	accented := "héllo"

	fmt.Println(len(plain), len(accented))
	fmt.Println(len([]rune(accented)))
}
```

```output
5 6
5
```

Both words have five characters. `len` says 6 for the second, because `é` takes two
bytes in UTF-8.

This matters the moment you index:

```go main.go
package main

import "fmt"

func main() {
	s := "Hello"
	fmt.Println(s[0])
	fmt.Println(string(s[0]))
	fmt.Println(s[0:5])
}
```

```output
72
H
Hello
```

`s[0]` is a **byte**, so it prints as the number 72. `string(s[0])` turns it back
into `H`. Slicing with `s[0:5]` gives a string, not a byte.

For ASCII text this is all harmless. For anything else, index by rune:

```go main.go
package main

import "fmt"

func main() {
	for i, r := range "héllo" {
		fmt.Println(i, string(r))
	}
}
```

```output
0 h
1 é
3 l
4 l
5 o
```

Look at the indexes: 0, 1, then **3**. `é` occupied positions 1 and 2, so ranging a
string gives you byte offsets with characters, skipping the continuation bytes.

## Building a string

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	var sb strings.Builder

	for i := range 3 {
		fmt.Fprintf(&sb, "%d,", i)
	}

	fmt.Println(sb.String())
}
```

```output
0,1,2,
```

Use `strings.Builder` when joining many pieces. Joining with `+=` in a loop makes a
brand new string on every pass, so a thousand pieces means a thousand throwaway
strings.

## Why it works

A string value is two things: a pointer to some bytes, and a length. That is all.

Two consequences follow directly.

**Strings are immutable.** `s[0] = 'J'` does not compile. Since the bytes may be
shared by several strings, letting you write to them would change all of them. To
modify, convert to `[]byte` or `[]rune`, change that, and convert back.

**Slicing is free.** `s[0:5]` makes a new pointer and length aimed at the *same*
bytes — nothing is copied, however long the string. This is why `strings.Split` on a
large document is cheaper than it looks.

As for UTF-8: Go chose to store text as UTF-8 bytes rather than as fixed-width
characters, which is why `len` is a byte count. The upside is that a Go string
holds any text in the world with no encoding setting anywhere. The cost is that
"the fifth character" is not a thing you can ask for in constant time, because you
do not know where it starts without reading from the beginning.

So the rule is: **`len` and `s[i]` are about bytes; `range` and `[]rune` are about
characters.** Reach for the second pair whenever the text might not be English.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `len` to count characters | It counts bytes | `len([]rune(s))` |
| Indexing a string and printing it | `s[0]` is a number | `string(s[0])` |
| Assigning to `s[0]` | Strings are immutable | Build a new one |
| Slicing in the middle of a character | Invalid UTF-8 | `range`, or convert to runes |
| `+=` in a big loop | A new string every pass | `strings.Builder` |

## Practice

```go main.go
package main

import "fmt"

func main() {
	s := "日本"
	fmt.Println(len(s), len([]rune(s)))
}
```

<details><summary>What is printed?</summary>

`6 2`. Each character takes three bytes in UTF-8, so `len` is 6 while the rune count
is 2. This is exactly the case where using `len` as a character count produces a
wrong answer that looks plausible.

</details>

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	fmt.Println(strings.Split("a b  c", " "))
}
```

<details><summary>Why are there four items, not three?</summary>

`Split` uses the separator exactly, and there are two spaces between `b` and `c`, so
it finds an empty string between them: `[a b  c]` prints as four items where one is
blank. `strings.Fields` splits on runs of whitespace and gives the three you wanted.

</details>

:::keypoints
- A Go string is immutable bytes; `len` counts bytes, not characters.
- Indexing gives a `byte`; ranging gives runes with their byte offsets.
- Slicing by byte can split a multi-byte character and produce invalid UTF-8.
- `strings.Builder` is how you build a string in a loop.
- The `strings` package, not methods, holds the operations.
:::
