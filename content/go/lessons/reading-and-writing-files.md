---
title: Reading and writing files in Go
description: os.ReadFile and os.WriteFile for whole files, bufio.Scanner for line by line, and why you check for a missing file with errors.Is rather than its message.
kind: lesson
track: go
block: E · Errors and files
order: 32
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Use os.ReadFile and os.WriteFile for a whole file in one call, and os.Open with a bufio.Scanner when the file is large or you want it line by line. Test for a missing file with errors.Is and os.ErrNotExist, never by reading the message.
faq:
  - question: When should I not use os.ReadFile?
    answer: When the file might be large, because it loads the whole thing into memory at once. Open it and read in chunks or by line instead, which also lets you start work before the end arrives.
  - question: What is the 0o644 in WriteFile?
    answer: Unix file permissions — owner reads and writes, everyone else reads. Windows mostly ignores it. It is only used when the file is created, not when an existing one is overwritten.
  - question: Why not compare the error message to check for a missing file?
    answer: Because the wording is operating-system specific. Linux says "no such file or directory" and Windows says "The system cannot find the file specified", so any code matching the text is broken on one of them.
  - question: Does bufio.Scanner have a line length limit?
    answer: Yes, 64 KB per line by default, and it stops with an error rather than truncating. Raise it with scanner.Buffer, or use bufio.Reader for lines that may be arbitrarily long.
---

For most files, two functions are all you need.

:::syntax
```go
data, err := os.ReadFile("in.txt")             // whole file into []byte
err := os.WriteFile("out.txt", data, 0o644)    // whole file from []byte
f, err := os.Open("in.txt")                    // a handle, for large files
defer f.Close()
```
:::

## Whole file in, whole file out

```go main.go
package main

import (
	"fmt"
	"os"
)

func main() {
	err := os.WriteFile("notes.txt", []byte("first line\nsecond line\n"), 0o644)
	if err != nil {
		fmt.Println("write failed:", err)
		return
	}

	data, err := os.ReadFile("notes.txt")
	if err != nil {
		fmt.Println("read failed:", err)
		return
	}

	fmt.Println(len(data), "bytes")
	fmt.Print(string(data))
}
```

```output
23 bytes
first line
second line
```

`os.ReadFile` gives a `[]byte`, which `string(...)` turns into text.
`os.WriteFile` **replaces** the file if it exists and creates it if not.

The `0o644` is Unix permissions, used only when the file is created. Windows largely
ignores it.

## Line by line

For a large file, or when you want to work line by line:

```go main.go
package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	os.WriteFile("lines.txt", []byte("alpha\nbeta\ngamma\n"), 0o644)

	file, err := os.Open("lines.txt")
	if err != nil {
		fmt.Println("open failed:", err)
		return
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		fmt.Println("got:", scanner.Text())
	}

	if err := scanner.Err(); err != nil {
		fmt.Println("scan failed:", err)
	}
}
```

```output
got: alpha
got: beta
got: gamma
```

Three things here matter:

- **`defer file.Close()`** right after the error check. Lesson 33 is about why.
- **`scanner.Text()`** has the newline stripped.
- **`scanner.Err()`** after the loop. `Scan` returning false means end of file *or* a
  read error, and this is how you tell them apart.

## Appending

```go main.go
package main

import (
	"fmt"
	"os"
)

func main() {
	os.WriteFile("log.txt", []byte("one\n"), 0o644)

	file, err := os.OpenFile("log.txt", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		fmt.Println("open failed:", err)
		return
	}
	defer file.Close()

	if _, err := file.WriteString("two\n"); err != nil {
		fmt.Println("write failed:", err)
		return
	}

	data, _ := os.ReadFile("log.txt")
	fmt.Print(string(data))
}
```

```output
one
two
```

`os.OpenFile` takes flags combined with `|`. `O_APPEND` writes at the end,
`O_CREATE` makes the file if absent, `O_WRONLY` opens it for writing only.

## Checking for a missing file

```go main.go
package main

import (
	"errors"
	"fmt"
	"os"
)

func main() {
	_, err := os.ReadFile("does-not-exist.txt")

	fmt.Println("got an error:", err != nil)
	fmt.Println("is it a missing file:", errors.Is(err, os.ErrNotExist))
}
```

```output
got an error: true
is it a missing file: true
```

Notice what this page does **not** print: the error's message.

That is deliberate. On Linux and macOS it reads `no such file or directory`; on
Windows it reads `The system cannot find the file specified.` Any code — or any
page — that matches on those words is wrong on one of the two.

`errors.Is(err, os.ErrNotExist)` is portable, and it is the reason the sentinel
exists.

:::warning
Never test for a missing file by comparing the error text. The wording is
operating-system specific. Use `errors.Is(err, os.ErrNotExist)`.
:::

## Why it works

`os.ReadFile` is a convenience wrapper: open, read until the end, close, return the
bytes. It is the right default because most files are small and the code is one line.

What it cannot do is start work before the file ends, and it needs memory for the
whole thing. A one-gigabyte log read this way needs a gigabyte of memory, which is
why the line-by-line form exists.

`bufio.Scanner` wraps any `io.Reader` — the same interface from lesson 5, which is why
swapping `os.Stdin` for a file changed nothing but the first line. It reads a block at
a time and hands you one line per `Scan`, so memory use stays flat whatever the file
size.

Its one sharp edge: a default maximum of **64 KB per line**. A longer line stops the
scan with an error rather than truncating, which is why `scanner.Err()` matters.
`scanner.Buffer` raises it.

On error values: the `os` package returns `*PathError`, which wraps the underlying
system error and adds the operation and the filename — that is where `open
does-not-exist.txt:` in the message comes from. Because it wraps, `errors.Is` sees
through to the portable sentinel underneath, and `errors.As` can recover the path.

:::keypoints
- `os.ReadFile` and `os.WriteFile` handle a whole file in one call.
- `os.Open` plus `bufio.Scanner` for large files or line-by-line work.
- Always `defer file.Close()` straight after checking the open error.
- Check `scanner.Err()` after the loop — false does not only mean end of file.
- Detect a missing file with `errors.Is(err, os.ErrNotExist)`, never the message.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting `Close` | The handle leaks; on Windows the file stays locked | `defer file.Close()` |
| `os.ReadFile` on a huge file | Loads all of it into memory | Open and scan |
| Comparing the error text | Breaks on another operating system | `errors.Is(err, os.ErrNotExist)` |
| Ignoring `scanner.Err()` | A read failure looks like end of file | Check it after the loop |
| Expecting `WriteFile` to append | It replaces the file | `os.OpenFile` with `O_APPEND` |

## Practice

```go main.go
package main

import (
	"fmt"
	"os"
)

func main() {
	os.WriteFile("a.txt", []byte("one\n"), 0o644)
	os.WriteFile("a.txt", []byte("two\n"), 0o644)

	data, _ := os.ReadFile("a.txt")
	fmt.Print(string(data))
}
```

<details><summary>What does the file contain?</summary>

Just `two`. `os.WriteFile` replaces the whole file, so the second call discarded the
first write entirely — it does not append.

To add to a file, open it with `os.O_APPEND` as the appending example does.

</details>

```go main.go
package main

import (
	"fmt"
	"os"
)

func main() {
	data, err := os.ReadFile("nowhere.txt")
	fmt.Println(len(data), err != nil)
}
```

<details><summary>What is in data when the read fails?</summary>

`0 true` — `data` is a nil slice.

This is the general rule from lesson 25 applied to files: when the error is non-nil,
the other return value is the zero value. `len` of a nil slice is 0 and ranging it
does nothing, so the mistake here is quiet rather than loud.

</details>
