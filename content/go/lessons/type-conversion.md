---
title: Type conversion in Go
description: Why Go never converts types for you, how to convert numbers with T(v) and strings with strconv, and why string(65) gives you a letter instead of digits.
kind: lesson
track: go
block: A · Getting started
order: 8
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go never converts between types on its own. Write the target type as a function — float64(i) or int(f) — to convert between numbers, and use the strconv package to convert between numbers and strings. Converting a float to an int cuts the decimals off.
faq:
  - question: Why will Go not convert int to float64 for me?
    answer: Because every automatic conversion is a place where precision can be lost without anyone noticing. Go makes you write it so the loss is visible in the code and shows up in review.
  - question: Does int(f) round or truncate?
    answer: It truncates towards zero, so 3.9 becomes 3 and -3.9 becomes -3. That is not the same as rounding down. Use math.Round first if you want nearest.
  - question: Why does string(65) give me A?
    answer: Because converting a number to a string treats it as a Unicode character, not as digits. 65 is the code for A. For the digits, use strconv.Itoa, and go vet will warn you about the other form.
  - question: What happens if Atoi cannot parse the string?
    answer: It returns zero and an error. The zero is a real value you will happily use by mistake, so check the error — this is the first place on this track where ignoring one bites.
---

Go never converts a type for you. Not even between two kinds of number. You write
every conversion out, and the compiler stops you when you forget.

| Conversion | Written |
| --- | --- |
| Between numbers | `float64(n)`, `int(f)` — always **explicit** |
| Number → text | `strconv.Itoa(n)`, `fmt.Sprintf` |
| Text → number | `strconv.Atoi(s)` — returns a value **and an error** |
| Rounding | `math.Round(f)` first, then `int(...)` |

:::warning
`string(65)` gives `"A"`, not `"65"`. It converts a code point to a character.
For digits use `strconv.Itoa`.
:::

## Converting between numbers

Write the target type as though it were a function:

```go main.go
package main

import "fmt"

func main() {
	i := 7
	fmt.Println(float64(i) / 2)

	pos, neg := 3.9, -3.9
	fmt.Println(int(pos), int(neg))
}
```

```output
3.5
3 -3
```

Two things there:

- `float64(i)` is what makes the division produce `3.5` instead of `3`.
- `int(pos)` **truncates towards zero**. `3.9` becomes `3`, and `-3.9` becomes
  `-3`, not `-4`. This is not rounding down.

## Constants are different

This looks like it should work the same way, and does not:

```go main.go
package main

import "fmt"

func main() {
	fmt.Println(int(3.9))
}
```

```output
# command-line-arguments
./main.go:6:18: cannot convert 3.9 (untyped float constant) to type int
```

A constant has to fit its target **exactly**, so the compiler refuses rather than
quietly discarding the `.9`. Through a variable the same conversion is allowed,
because then it is a runtime operation on a `float64`.

It is a small inconsistency with a sensible reason: a constant you wrote by hand is
something you can fix, so Go tells you.

## Numbers and strings

`string(i)` and `int(s)` are **not** how you do this. Use `strconv`:

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	fmt.Println(strconv.Itoa(42) + "!")

	n, err := strconv.Atoi("42")
	fmt.Println(n, err)

	g, err := strconv.ParseFloat("3.5", 64)
	fmt.Println(g, err)
}
```

```output
42!
42 <nil>
3.5 <nil>
```

The ones to remember:

| Going | Function |
|---|---|
| `int` to `string` | `strconv.Itoa(n)` |
| `string` to `int` | `strconv.Atoi(s)` |
| `string` to `float64` | `strconv.ParseFloat(s, 64)` |
| anything to text | `fmt.Sprintf("%v", x)` |

## When the string is not a number

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, err := strconv.Atoi("abc")
	fmt.Println(n, err)
}
```

```output
0 strconv.Atoi: parsing "abc": invalid syntax
```

Note the `0`. `Atoi` returns a usable-looking zero **and** an error, so ignoring
the error leaves you with a number you will cheerfully add to a total.

Write it like this instead:

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, err := strconv.Atoi("abc")
	if err != nil {
		fmt.Println("not a number:", err)
		return
	}
	fmt.Println(n * 2)
}
```

```output
not a number: strconv.Atoi: parsing "abc": invalid syntax
```

That `if err != nil` shape is how all of Go handles failure. Block E is built on
it.

## The string(65) trap

```go main.go
package main

import "fmt"

func main() {
	n := 65
	fmt.Println(string(n))
}
```

```output
A
```

Not `65`. Converting a number to a string treats the number as a **Unicode
character**, and 65 is the code for `A`.

This compiles, so the compiler will not save you. `go vet` will, which is a good
reason to run it. If you really do want a character from a code point, say so with
`string(rune(n))` — then the intent is readable.

## Why it works

Go's rule is that conversions are **explicit because they lose things**.

`int` to `float64` can lose precision for very large numbers. `float64` to `int`
loses the decimals. `int64` to `int32` loses the top bits. A language that does
these silently turns each one into a bug you find in production; Go turns it into a
line you can see in review.

That is also why `int` and `int64` will not mix, even where both are 64 bits. They
are different types, and Go compares types, not sizes.

Numbers and strings are a separate case, because that is not a conversion at all —
it is parsing and formatting. `"42"` is text that happens to look like a number,
and turning it into `42` can fail. A conversion cannot fail, so it would have
nowhere to report the problem. That is why `strconv` returns an error and `T(v)`
does not.

The one exception is a string and a byte slice: `[]byte(s)` and `string(b)` are
real conversions, because a string *is* bytes. Block C covers that.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Converting too late | `float64(total / count)` truncates first | `float64(total) / float64(count)` |
| `string(n)` for digits | Gives a character | `strconv.Itoa(n)` |
| Ignoring the error from `Atoi` | You get `0`, which looks like data | Check the error |
| Expecting `int(f)` to round | It truncates towards zero | `math.Round(f)` first |
| Mixing `int` and `int64` | Different types | Convert one side |

## Practice

```go main.go
package main

import "fmt"

func main() {
	total := 7
	count := 2
	fmt.Println(float64(total / count))
}
```

<details><summary>What is printed, and what was intended?</summary>

`3`. The division happens first on two `int` values and truncates to `3`, and only
then becomes `3.0`, which prints as `3`. The intended answer is `3.5`, from
`float64(total) / float64(count)`.

</details>

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, _ := strconv.Atoi("12abc")
	fmt.Println(n + 1)
}
```

<details><summary>What is printed?</summary>

`1`. `Atoi` is all-or-nothing — `"12abc"` is not a valid number, so it returns `0`
and an error, and the discarded `_` hides it. Adding one gives `1`, which looks
like a real answer and is not. Check the error.

</details>

:::keypoints
- Go converts nothing implicitly — every numeric conversion is written out.
- Untyped constants are the exception, and adapt to the context.
- `int(f)` truncates; round first with `math.Round`.
- `string(n)` is a code point, not digits — use `strconv.Itoa`.
- `strconv.Atoi` returns an error, and ignoring it hands you a plausible-looking `0`.
:::
