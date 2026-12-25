---
title: Install Go and run your first program
description: Install Go on Windows, macOS or Linux, check it worked, and learn the difference between go run, go build and a module before you need it.
kind: lesson
track: go
block: A · Getting started
order: 2
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Install Go from go.dev/dl or a package manager, then check it with go version. Put your code in a file ending in .go, run it with go run main.go while you work, and use go build to produce the executable you ship.
faq:
  - question: Do I need to set GOPATH?
    answer: No. GOPATH mattered before modules arrived in Go 1.11, so any tutorial telling you to set one is out of date. A modern Go project lives in any directory you like.
  - question: Do I need a module to run one file?
    answer: No. go run main.go works on a single file with no go.mod, which is how every example on this track is compiled. You need a module once you import a third-party package.
  - question: Which editor should I use?
    answer: Any text editor works. VS Code with the official Go extension, or GoLand, will show the compiler's errors as you type and run gofmt when you save, which saves a lot of rebuilding to find a missing bracket.
  - question: Where does go build put the executable?
    answer: In the current directory, named after the source file — main.exe on Windows, main elsewhere. Pass -o to choose the name and location yourself.
---

Go is one download with nothing to configure. No interpreter to put on a path, no
virtual environment, and no runtime for your users to install.

| Command | Does | Output on success |
| --- | --- | --- |
| `go run .` | Compile and run, keeping nothing | Your program's output |
| `go build` | Produce an executable | **Silence** |
| `go mod init name` | Start a module | A `go.mod` file |
| `go vet` | Report likely mistakes the compiler allows | Silence if clean |

## Installing

**Windows** — the MSI from `go.dev/dl`, or:

```bash
winget install --id GoLang.Go --exact
```

**macOS** — the package from `go.dev/dl`, or:

```bash
brew install go
```

**Linux** — your distribution's package is usually several releases behind, so
prefer the official tarball from `go.dev/dl`.

Now open a **new** terminal. An old one does not know about the path change the
installer made. Then check it:

```bash
go version
```

You should see something like `go version go1.27.5 windows/amd64`. If the command
is not found, close every terminal and open a fresh one.

## Your first program

Make a directory, and in it a file called `main.go`:

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("Hello from Go.")
}
```

```output
Hello from Go.
```

Run it from that directory with `go run main.go`.

## go run and go build

| Command | What it does | Leaves behind |
|---|---|---|
| `go run main.go` | compiles, runs, deletes | nothing |
| `go build main.go` | compiles and stops | `main.exe` or `main` |
| `go vet main.go` | looks for likely bugs | nothing |

Use `go run` while writing. Use `go build` when you want the artefact.

## Why it works

`go run` is not a third thing alongside compiling and running. It is both, back to
back — it compiles to a temporary file outside your project, runs it, then deletes
it. You never see the binary.

`go build` does the first half and keeps the result. That file is
**self-contained**: the Go runtime and every package you imported are inside it.
This is why deploying Go usually means copying one file onto a machine with nothing
installed.

`go vet` is worth knowing on day one. It catches things that are legal Go and
almost certainly wrong — a `Printf` whose verbs do not match its arguments, an
unreachable return. The compiler will not stop you doing any of those.

## Modules, and why you do not need one yet

Every example here is a single file compiled on its own, which Go supports
directly. No `go.mod`, no scaffolding.

That changes the moment you import something outside the standard library. Then you
need a **module** — one file recording your project's name and its dependencies:

```bash
go mod init example.com/hello
```

After that, `go run .` builds the whole directory rather than one named file. Block
G covers this properly. It is here only so the first tutorial you read elsewhere
that opens with `go mod init` does not look like a step you missed.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Running `go run` in the wrong directory | `go: cannot find` | You are a level above or below `main.go` |
| A file not named `.go` | The compiler will not read it | Rename it |
| Keeping an old terminal open after installing | The path is only set for new processes | Open a new terminal |
| Expecting `go build` to say something | It is silent | No output means success |
| Committing the built binary | Generated and large | `.gitignore` it |

## Practice

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("one")
	fmt.Println("two")
}
```

<details><summary>What is the difference between running this with go run and go build?</summary>

None in the output — both print `one` and `two`. The difference is what is left
behind. `go run` deletes its temporary binary, so your directory is unchanged.
`go build` leaves an executable you can run later or copy to a machine with no Go
installed.

</details>

```go main.go
package main

func main() {
}
```

<details><summary>Does an empty main function compile?</summary>

Yes. It builds, runs, prints nothing and exits successfully. It is a useful thing to
compile when you want to check your installation without a typo anywhere else
getting in the way.

</details>

:::keypoints
- `go run .` compiles and runs; `go build` leaves an executable and says nothing.
- Silence from a Go tool means success.
- A module starts with `go mod init`, and `go.mod` is what makes the folder a module.
- `go vet` catches real mistakes the compiler deliberately allows.
:::
