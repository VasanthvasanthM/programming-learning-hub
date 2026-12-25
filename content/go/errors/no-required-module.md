---
title: "Go error: no required module provides package"
description: Why an import of a third-party package fails before it is downloaded, what go mod init and go mod tidy actually fix, and when the package simply does not exist.
kind: error
track: go
slug: no-required-module
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You imported a package from outside the standard library and nothing in go.mod provides it. Either you are not in a module at all, or the dependency is missing from go.mod — run go mod init, then go mod tidy.
related:
  - imported-and-not-used
  - undefined
faq:
  - question: What is the difference between the two halves of this message?
    answer: The first half names the package it could not resolve. The second half says why — no go.mod found at all, or a go.mod that does not require it. The fix differs.
  - question: Does go get still work in Go 1.27?
    answer: Yes, for adding a dependency to the current module. What it no longer does is install programs; that is go install, with an @version suffix.
  - question: Why does go mod tidy sometimes remove a dependency I need?
    answer: Because nothing imports it any more. tidy reads your actual imports, so a dependency used only in a file you deleted is genuinely unused.
  - question: Can I use a package without the network?
    answer: Once it is in the module cache, yes. Set GOFLAGS=-mod=mod and GOPROXY=off to work offline, or vendor it with go mod vendor so the source lives in the repository.
---

```go main.go
package main

import "github.com/google/uuid"

func main() {
	_ = uuid.New()
}
```

```output
main.go:3:8: no required module provides package github.com/google/uuid: go.mod file not found in current directory or any parent directory; see 'go help modules'
```

The message has two halves, and the second one is the diagnosis.

| Second half | Means | Fix |
|---|---|---|
| `go.mod file not found` | not in a module at all | `go mod init <path>` |
| `to add it: go get ...` | in a module, dependency missing | `go get`, or `go mod tidy` |

## Cause 1 · no module

A single `.go` file in a bare directory is not a module. That is fine for the standard
library — every example on this track compiles that way:

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	fmt.Println(strings.ToUpper("no module needed"))
}
```

```output
NO MODULE NEEDED
```

The moment one import has a **dot in its first element**, you need a module:

```bash
go mod init example.com/myapp
go get github.com/google/uuid
```

That is the whole fix. The module path need not be a real URL unless you publish it.

## Cause 2 · in a module, but go.mod does not list it

```text
module example.com/myapp

go 1.27
```

With that `go.mod` and an import of `github.com/google/uuid`, the message changes to
name the fix directly:

```text
no required module provides package github.com/google/uuid;
to add it:
	go get github.com/google/uuid
```

Run that, or run `go mod tidy`, which reads every import in your code and reconciles
`go.mod` with reality:

```bash
go mod tidy
```

`tidy` is the one to reach for, because it also removes requirements nothing imports
any more.

## Cause 3 · the package path is wrong

```text
module example.com/myapp

go 1.27

require github.com/google/uuid v1.6.0
```

A path that does not exist gives a different, network-level failure — a 404 from the
proxy, or `unrecognized import path`. Three things to check:

- **Spelling and case.** Import paths are case-sensitive.
- **The major version.** From v2 onwards the version is part of the path, so it is
  `github.com/foo/bar/v2`, not `github.com/foo/bar`.
- **A subdirectory.** `github.com/foo/bar/client` is a different package from
  `github.com/foo/bar`, and only some repositories have it.

## Cause 4 · it is in the standard library and you mistyped it

```go main.go
package main

import (
	"fmt"
	"math/rand"
)

func main() {
	r := rand.New(rand.NewSource(1))
	fmt.Println(r.Intn(6) < 6)
}
```

```output
true
```

Standard library paths have **no dot** in their first element — `math/rand`,
`net/http`, `encoding/json`. If a path you believe is standard produces this error,
check for a typo: `encoding/jsom` is not standard, so Go assumes it is a module and
tries to fetch it.

:::tip
The quickest tell: a dot in the first element means a module and a download; no dot
means the standard library and no network at all.
:::

## go get versus go install

```bash
go get github.com/google/uuid          # add a dependency to this module
go install golang.org/x/tools/cmd/stringer@latest   # install a program
```

These were once the same command and are now distinct, which is why older articles
mislead. `go get` adds a library to the current module. `go install` with an
`@version` builds a program into your `$GOBIN` and touches no `go.mod`.

Using `go get` to install a tool is the most common out-of-date instruction on the
internet.
