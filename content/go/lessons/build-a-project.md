---
title: Build a small Go project end to end
description: A complete command-line tool that reads a file, counts and ranks words, and reports failures properly — using everything from the previous 44 lessons.
kind: lesson
track: go
block: G · Real code
order: 45
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: This builds a word-frequency tool end to end — reading a file, counting with a map, ranking with a sort, handling every failure as a returned error, and keeping the logic in testable functions rather than in main.
faq:
  - question: Why keep main so small?
    answer: Because anything in main cannot be tested. Keep main to reading arguments, calling one function and reporting the error, and put the real work in functions that take data and return data.
  - question: Why return errors instead of printing inside the function?
    answer: So the caller decides. A function that prints cannot be reused by anything that wants to handle the failure differently, and it cannot be tested without capturing output.
  - question: How would I test this?
    answer: The counting and ranking functions take and return plain values, so a test calls them directly with a string — no files needed. That is the point of splitting them out.
  - question: What is os.Exit(1) for?
    answer: It sets the process exit status so a shell or a CI job knows the command failed. Printing an error and exiting zero makes a failure look like a success to everything downstream.
---

One program, using most of this track: files, errors, maps, slices, sorting, structs
and functions.

The tool reads a text file and reports the most frequent words.

## The whole program

```go main.go
package main

import (
	"fmt"
	"os"
	"sort"
	"strings"
)

type wordCount struct {
	Word  string
	Count int
}

func countWords(text string) map[string]int {
	counts := map[string]int{}

	for _, field := range strings.Fields(text) {
		word := strings.ToLower(strings.Trim(field, ".,!?;:\"'()"))
		if word == "" {
			continue
		}
		counts[word]++
	}

	return counts
}

func rank(counts map[string]int, limit int) []wordCount {
	ranked := make([]wordCount, 0, len(counts))
	for word, count := range counts {
		ranked = append(ranked, wordCount{Word: word, Count: count})
	}

	sort.Slice(ranked, func(i, j int) bool {
		if ranked[i].Count != ranked[j].Count {
			return ranked[i].Count > ranked[j].Count
		}
		return ranked[i].Word < ranked[j].Word
	})

	if len(ranked) > limit {
		ranked = ranked[:limit]
	}
	return ranked
}

func report(path string, limit int) ([]wordCount, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("reading %s: %w", path, err)
	}

	counts := countWords(string(data))
	if len(counts) == 0 {
		return nil, fmt.Errorf("%s contains no words", path)
	}

	return rank(counts, limit), nil
}

func main() {
	os.WriteFile("sample.txt", []byte(
		"the quick brown fox jumps over the lazy dog. "+
			"The dog barks, and the fox runs.",
	), 0o644)

	ranked, err := report("sample.txt", 3)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}

	for i, wc := range ranked {
		fmt.Printf("%d. %-6s %d\n", i+1, wc.Word, wc.Count)
	}
}
```

```output
1. the    4
2. dog    2
3. fox    2
```

## Walking through it

**`countWords`** takes a string and returns a map. It takes no file and prints
nothing, so it can be tested with a literal.

`counts[word]++` works on a word's first appearance because a missing key reads as
zero (lesson 18). In Python the same line raises `KeyError`.

**`rank`** turns the map into a slice, because **a map has no order** (lesson 18) and
the answer needs one. The comparison sorts by count descending, then by word
alphabetically — that tie-break is what makes the output stable. Without it, `dog`
and `fox` both have 2 and either could come first.

`ranked[:limit]` takes the top few, after checking the length so the slice expression
cannot go out of range (lesson 20).

**`report`** does the file work and wraps its error with `%w` so the caller can still
use `errors.Is` (lesson 31). It returns `nil` and an error on failure — never a
half-filled result.

**`main`** does four things only: set up, call, report the error, print. That is the
shape to aim for.

## Why it works — keeping main small

```go main.go
package main

import (
	"fmt"
	"sort"
	"strings"
)

func countWords(text string) map[string]int {
	counts := map[string]int{}
	for _, field := range strings.Fields(text) {
		word := strings.ToLower(strings.Trim(field, ".,!?"))
		if word != "" {
			counts[word]++
		}
	}
	return counts
}

func main() {
	counts := countWords("Go go GO. Stop stop.")

	keys := make([]string, 0, len(counts))
	for k := range counts {
		keys = append(keys, k)
	}
	sort.Strings(keys)

	for _, k := range keys {
		fmt.Println(k, counts[k])
	}
}
```

```output
go 3
stop 2
```

`countWords` is called here with a plain string and no file in sight. That is exactly
what a test would do:

```go
func TestCountWords(t *testing.T) {
	got := countWords("a a b")
	if got["a"] != 2 {
		t.Errorf("got %d, want 2", got["a"])
	}
}
```

Had the counting lived inside `main`, none of that would be possible. **Anything in
`main` is untestable**, which is the real argument for keeping it to a few lines.

## Reporting failure properly

```go main.go
package main

import (
	"errors"
	"fmt"
	"os"
)

func load(path string) ([]byte, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("reading %s: %w", path, err)
	}
	return data, nil
}

func main() {
	_, err := load("no-such-file.txt")

	fmt.Println("failed:", err != nil)
	fmt.Println("missing file:", errors.Is(err, os.ErrNotExist))
}
```

```output
failed: true
missing file: true
```

Two habits worth keeping:

- **Wrap with context.** `reading no-such-file.txt: ...` tells you which file. A bare
  error from `os.ReadFile` does not say who asked for it.
- **Check with `errors.Is`, not the message.** The wording differs between operating
  systems (lesson 32), and this page prints neither.

In `main`, errors go to **stderr** with `fmt.Fprintln(os.Stderr, ...)` and the process
exits non-zero with `os.Exit(1)`. A shell or a CI job reads that status; printing to
stdout and exiting zero makes a failure look like a success.

## Where to go next

| To do this | Read |
|---|---|
| Accept a filename from the command line | `flag` in the standard library |
| Write tests | `go test`, and `testing` |
| Handle huge files | `bufio.Scanner`, lesson 32 |
| Process files concurrently | goroutines and channels, lessons 43 and 44 |
| Publish it | `go mod init` with a real path, lesson 42 |

:::keypoints
- Keep `main` to setup, one call, error reporting and output.
- Put logic in functions taking and returning plain values — that is what makes it
  testable.
- A map has no order; convert to a slice and sort when the answer needs one.
- Give every sort a deterministic tie-break, or equal items swap between runs.
- Errors to stderr, and `os.Exit(1)` so the exit status is honest.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| All the logic in `main` | Nothing can be tested | Extract functions |
| Printing errors inside a helper | The caller cannot decide | Return the error |
| Ranging a map for ordered output | Different order every run | Build a slice and sort |
| Sorting on one field with ties | Equal items swap between runs | Add a tie-break |
| Printing an error and exiting zero | CI thinks it passed | `os.Exit(1)` |

## Practice

```go main.go
package main

import (
	"fmt"
	"sort"
)

type score struct {
	Name  string
	Value int
}

func main() {
	scores := []score{
		{"ana", 7},
		{"ravi", 9},
		{"mei", 7},
	}

	sort.Slice(scores, func(i, j int) bool {
		return scores[i].Value > scores[j].Value
	})

	fmt.Println(scores)
}
```

<details><summary>Why is this output not reliable?</summary>

It prints `[{ravi 9} {ana 7} {mei 7}]` — on this run.

`ana` and `mei` both score 7, and `sort.Slice` is **not stable**, so their relative
order is not guaranteed and can change between runs or between Go versions.

Fix it with a tie-break, as the `rank` function does:

```go
if scores[i].Value != scores[j].Value {
    return scores[i].Value > scores[j].Value
}
return scores[i].Name < scores[j].Name
```

Or use `sort.SliceStable`, which keeps the original order of equal items.

</details>

```go main.go
package main

import (
	"fmt"
	"os"
)

func main() {
	if _, err := os.ReadFile("missing.txt"); err != nil {
		fmt.Println("could not read it")
	}
	fmt.Println("finished")
}
```

<details><summary>What is wrong with how this reports the failure?</summary>

It prints `could not read it` then `finished`, and exits with status **zero**.

Three problems: the message goes to stdout rather than stderr, it discards `err` so
nobody learns what actually went wrong, and the exit status says success — so a shell
script or a CI step would carry on as though the file had been read.

</details>
