---
title: Go modules, and installing packages
description: go mod init, go get and go.sum — how Go pins dependencies, why there is no virtual environment, and what vendoring is for.
kind: lesson
track: go
block: G · Real code
order: 42
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A module is a directory with a go.mod naming it and listing its dependencies. Create one with go mod init, add dependencies with go get, and Go downloads them to a shared cache — there is no virtual environment because every project pins its own versions.
faq:
  - question: Why does Go not need a virtual environment?
    answer: Because dependencies are never installed into the language. go.mod pins exact versions per project and the download cache is shared and read-only, so two projects on one machine cannot disturb each other.
  - question: What is go.sum for?
    answer: It records a cryptographic hash of every dependency. If a published version is ever changed, the hash will not match and the build fails rather than silently using different code.
  - question: Should I commit go.mod and go.sum?
    answer: Both, always. They are what makes the build reproducible. Never add them to .gitignore.
  - question: When should I vendor?
    answer: Rarely. go mod vendor copies dependencies into the repo so builds need no network at all, which is useful for air-gapped or heavily audited environments and is otherwise unnecessary.
---

A **module** is a directory tree with a `go.mod` file at its root. That file names the
module and lists what it depends on.

## Starting one

```bash
mkdir myapp && cd myapp
go mod init example.com/myapp
```

That writes a `go.mod`:

```text
module example.com/myapp

go 1.27
```

The module path is the name other code would import it by. It does not have to be a
real URL unless you intend to publish it — but using a domain you control is the
convention, and it avoids collisions.

:::tip
Every example on this track compiles as a single file with no module at all. You need
one as soon as you import something outside the standard library.
:::

## Adding a dependency

```bash
go get github.com/google/uuid
```

That does three things:

1. Downloads the module to the shared cache, under `$GOPATH/pkg/mod`.
2. Adds a `require` line to `go.mod` with an exact version.
3. Writes hashes to `go.sum`.

```text
module example.com/myapp

go 1.27

require github.com/google/uuid v1.6.0
```

Then the usual housekeeping command:

```bash
go mod tidy
```

`tidy` adds anything your code imports but `go.mod` does not list, and removes
anything listed but no longer imported. Run it before committing.

## The commands worth knowing

| Command | Does |
|---|---|
| `go mod init <path>` | start a module |
| `go get <path>` | add or upgrade a dependency |
| `go get -u ./...` | upgrade everything |
| `go mod tidy` | sync `go.mod` with the imports |
| `go mod download` | fetch without building |
| `go mod why <path>` | explain why something is required |
| `go mod vendor` | copy dependencies into `vendor/` |
| `go list -m all` | list the full dependency graph |

## Why it works — and why there is no virtual environment

This is the question everyone arriving from Python asks, and the answer is a design
difference rather than a missing feature.

In Python, `pip install` puts a package **into the interpreter**, so two projects
wanting different versions conflict, and `venv` exists to give each one its own
interpreter.

Go never installs anything into the language. Dependencies are:

- **Pinned per project**, by `go.mod`.
- **Stored in one shared, read-only cache**, keyed by module *and version*.
- **Resolved at build time**, from that file.

So two projects on one machine can require different versions of the same library and
both are already satisfied from the same cache. There is nothing to isolate, because
nothing was ever shared mutably in the first place.

## Versioning, and the v2 rule

```text
require (
    github.com/google/uuid v1.6.0
    gopkg.in/yaml.v3 v3.0.1
)
```

Go uses semantic versioning, with one rule that surprises people: **major version 2
and above goes in the import path.**

```
github.com/foo/bar        → v0 and v1
github.com/foo/bar/v2     → v2
```

That looks clumsy and it has a point. Because the paths differ, one program can import
`bar` and `bar/v2` at the same time, which is what lets a large dependency tree
migrate gradually instead of all at once.

Go also resolves versions by **minimal version selection**: given several requirements
for one module, it picks the *highest version anyone asked for*, and no higher. It
does not take the newest available. That is why a Go build today produces the same
result as it did last year, with no lock file beyond `go.mod` itself.

:::keypoints
- A module is a directory with `go.mod`; `go mod init` creates one.
- `go get` adds a pinned version; `go mod tidy` keeps the file honest.
- `go.sum` hashes every dependency — commit both files.
- No virtual environment is needed: versions are per project, the cache is shared.
- Major version 2 and above appears in the import path.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Working outside a module with external imports | `no required module provides package` | `go mod init` |
| Adding `go.sum` to `.gitignore` | The build is no longer reproducible | Commit both files |
| Editing `go.mod` by hand to upgrade | Easy to leave `go.sum` stale | `go get`, then `go mod tidy` |
| Importing `bar` and expecting v2 | v2 lives at `bar/v2` | Use the versioned path |
| Looking for a virtual environment | There is none to find | `go.mod` already isolates you |

## Practice

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("this file needs no module at all")
}
```

```output
this file needs no module at all
```

<details><summary>Why does this compile with no go.mod?</summary>

Because it imports only `fmt`, which is in the standard library and ships with the
toolchain. Single-file programs using only the standard library need no module, which
is how every example on this track is compiled.

Add one import of `github.com/anything` and the same file stops building until you run
`go mod init`.

</details>

```text
module example.com/app

go 1.27

require github.com/google/uuid v1.6.0
```

<details><summary>What happens if you delete the require line but keep the import?</summary>

The build fails with `no required module provides package github.com/google/uuid`, and
helpfully tells you to run `go mod tidy`.

Doing that puts the line back, because `tidy` reads your actual imports and makes
`go.mod` match them. The file is a record of what the code needs, not an independent
instruction.

</details>
