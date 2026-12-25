---
title: What Go is, and where it runs
description: What the Go compiler does with your file, why a mistake stops the build before anything runs, and what Go is a good and a poor choice for.
kind: lesson
track: go
block: A · Getting started
order: 1
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go is a compiled language. You hand your source file to the compiler, it produces a single self-contained executable, and that executable is what runs. Nothing in your program runs until the whole file has compiled without error.
faq:
  - question: Is Go compiled or interpreted?
    answer: Compiled, with no interpreter and no virtual machine. The result is a native executable for one operating system and processor, which is why a Go program needs nothing installed on the machine that runs it.
  - question: What is the difference between go run and go build?
    answer: Both compile. go build writes the executable to disk and stops. go run compiles to a temporary file, runs it straight away and deletes it. Use go run while working and go build for what you ship.
  - question: Do I need a main function?
    answer: Yes, inside package main. The compiler needs one place to start, so a program without it does not build. A library package has no main and never becomes an executable.
  - question: Is Go fast?
    answer: Close to C for most work, and far quicker than Python. The usual caveat applies — most programs spend their time waiting for a network or a disk, where the language makes no difference at all.
---

Go is a **compiled** language. You write a text file, the compiler turns it into a
**single executable**, and that file runs on its own. No interpreter, no virtual
machine, nothing to install alongside it.

Go is **compiled** to a single native executable, with no runtime to install
alongside it.

| Step | What happens | What goes wrong here |
| --- | --- | --- |
| `go build` / `go run` | Types checked, one binary produced | A compile error — **nothing** runs |
| Running it | The binary executes directly | Every runtime panic |

| | |
| --- | --- |
| Needs on the target machine | Nothing |
| Built for | One OS and processor — set `GOOS`/`GOARCH` to cross-compile |
| Headline feature | Goroutines — but learn slices, maps and errors first |

## Your first program

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("Hello.")
	fmt.Println(2 + 2)
}
```

```output
Hello.
4
```

Every line there is required:

- `package main` — build this into a program, not a library.
- `import "fmt"` — bring in the package that `Println` lives in.
- `func main()` — where the program starts.

That is more setup than Python needs. The next section is what it buys you.

## Nothing runs until everything compiles

`go run main.go` does two things, in this order:

1. **Check the whole file.** Grammar, every name, every type, and whether you used
   what you declared. Any problem, and it stops here.
2. **Run it** — but only if step 1 passed.

Break something and you can see that boundary:

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("this line would run")
	fmt.Println(undefinedName)
}
```

```output
# command-line-arguments
./main.go:7:14: undefined: undefinedName
```

Look at what is missing: `this line would run` never printed.

Python would print it, then fail — it reaches line 6, does it, and only then meets
the problem on line 7. Go never started. The misspelling was found while reading
the file, so there was no program to run.

That is the trade. You put up with a compile step, and in exchange a whole class of
mistake cannot reach production.

## Why it works

The compiler reads your file in full before producing anything. It is not
executing as it goes.

So a misspelled name in a branch nobody ever tests still fails the build, because
the compiler does not care which branches run — it resolves every name in the file.

This is also why the error names a line and column. The compiler was reading text,
not running it, and it knows exactly where it got stuck.

The `# command-line-arguments` line is just the compiler naming what it was
building. Build a real package and you see that package's name instead.

## What Go is good for

**Good at:** servers, networked services, command-line tools. One static binary
with no dependencies is easy to deploy, concurrency is built into the language, and
compiling is fast enough that it does not feel like a compiled language.

**Poor at:** anything needing manual control of memory, because Go has a garbage
collector — game engine inner loops and real-time audio are C, C++ or Rust work. It
is also a poor fit for heavy numerical work, where Python's libraries win, and for
code inside a web page, which is JavaScript's job.

Go is also a **small** language on purpose. No inheritance, no operator
overloading, usually one obvious way to write something. People who like Go like
exactly that. People who dislike Go dislike exactly that.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting earlier lines to print before an error | If it does not compile, nothing runs | Fix the compile error |
| Leaving out `package main` or `func main` | There is no program to build, and the message talks about packages | Both are required |
| Assuming the executable runs anywhere | It is built for one OS and processor | Set `GOOS` and `GOARCH` |
| Starting with goroutines | Easy to get wrong without the basics | Slices, maps and errors first |

## Practice

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("a")
	fmt.Println(b)
}
```

<details><summary>What is printed?</summary>

Nothing. `b` is undefined, so the build fails with
`./main.go:7:14: undefined: b` and no executable is produced. The line above never
runs. In Python the same code prints `a` first, then fails.

</details>

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("start")
}
```

<details><summary>Why does deleting the import line break this?</summary>

Because `fmt` becomes an undefined name, exactly like a misspelled variable. Every
package a file uses must be imported by that file.

The reverse is also an error: importing `fmt` and never using it fails the build
too. Lesson 3 covers that rule.

</details>

:::keypoints
- Go compiles to a single native binary with no runtime dependency.
- A compile error means nothing runs at all.
- `package main` plus `func main` is what makes a program rather than a library.
- The binary targets one OS and architecture; cross-compiling is one environment variable away.
:::
