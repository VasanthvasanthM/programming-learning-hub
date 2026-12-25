---
title: Packages and imports in Go
description: How a Go program is split into packages, what the import path really points at, and why the directory name and the package name are not the same thing.
kind: lesson
track: go
block: G · Real code
order: 41
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Every Go file starts with a package declaration, and one directory is one package. You import by path, not by file, and refer to what you imported by the package's name — which is usually but not always the last part of the path.
faq:
  - question: Is one file one package?
    answer: No, one DIRECTORY is one package. Every .go file in a directory must declare the same package name, and they share everything — a function in one file can call an unexported function in another.
  - question: What is the blank import for?
    answer: Importing for a side effect only, written as an underscore before the path. A database driver registers itself in its init function, so you import it without naming it.
  - question: Why can I not import a package that imports mine?
    answer: Because Go forbids import cycles outright, at compile time. The fix is usually to move the shared types into a third package that both can import.
  - question: Does the directory name have to match the package name?
    answer: No, but it should. Go takes the package name from the declaration in the files, not the folder, so a mismatch compiles and confuses everyone including your editor.
---

Every Go file begins with a `package` line. One **directory** is one package, and
every file in it must agree on the name.

:::syntax
```go
package main                 // this directory's package name

import "fmt"                 // one import
import (                     // several
    "os"
    "strings"
)

import _ "database/sql/driver"   // for side effects only
import str "strings"             // renamed
```
:::

## What you can import

```go main.go
package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

func main() {
	fmt.Println(strings.ToUpper("hello"))
	fmt.Println(filepath.Base("/tmp/data/notes.txt"))
	fmt.Println(len(os.Args) > 0)
}
```

```output
HELLO
notes.txt
true
```

Three things worth noticing:

- The import path is `path/filepath`, and the name you use is `filepath` — **the last
  element**, not the whole path.
- `gofmt` sorts the import block alphabetically. Do not do it by hand.
- Standard library paths have no domain in them. Anything with a dot in the first
  element — `github.com/...` — is external and needs a module.

## The name comes from the declaration, not the folder

This catches people, because it is the one place Go does not follow the path:

| Import path | Name you write | Why |
|---|---|---|
| `strings` | `strings` | matches |
| `path/filepath` | `filepath` | last element |
| `math/rand` | `rand` | last element |
| `gopkg.in/yaml.v3` | `yaml` | the package **declares** `package yaml` |

The last row is the important one. The path ends in `yaml.v3`, and the name is
`yaml`, because the files in it say `package yaml`. Go reads the declaration, not the
directory.

When a path and a name disagree confusingly, rename it at the import:

```go main.go
package main

import (
	"fmt"
	str "strings"
)

func main() {
	fmt.Println(str.Contains("hello", "ell"))
}
```

```output
true
```

## The blank import

```go main.go
package main

import (
	"fmt"
	_ "strings"
)

func main() {
	fmt.Println("strings is imported but never named")
}
```

```output
strings is imported but never named
```

`_` imports a package **for its side effects** and exempts it from the
unused-import rule from lesson 7.

This is not a trick to silence the compiler — it has one real use. A package whose
`init` function registers something needs to be loaded without being called:

```go
import _ "github.com/lib/pq"       // registers itself as a "postgres" driver
```

The driver adds itself to `database/sql`'s registry when it loads, and your code then
asks for it by name. Using `_` for anything else is a smell.

## init, and what runs before main

```go main.go
package main

import "fmt"

var ready = setup()

func setup() string {
	fmt.Println("1. package variable")
	return "ready"
}

func init() {
	fmt.Println("2. init")
}

func main() {
	fmt.Println("3. main, and ready is", ready)
}
```

```output
1. package variable
2. init
3. main, and ready is ready
```

The order is fixed: package-level variables are initialised, then every `init`
function runs, then `main`.

A package can have several `init` functions, even in one file, and you cannot call
one yourself. Use them sparingly — code that runs before `main` is code that runs
before anyone can configure it.

## Why it works

An import path identifies a **directory**, and the compiler reads every `.go` file in
it. Those files share one namespace, so a function in `a.go` can call an unexported
function in `b.go` with no ceremony. That is why the package, not the file, is the
unit of encapsulation from lesson 39.

Two rules follow from compiling a package as a unit.

**Import cycles are forbidden.** If `a` imports `b`, then `b` cannot import `a` — not
even indirectly. The compiler rejects it rather than resolving it lazily, which keeps
compilation fast and dependency graphs honest. When you hit one, the fix is nearly
always to move the shared types into a third package both can import.

**The whole package is compiled together.** This is why Go builds are fast: the
compiler reads each dependency's exported interface once, not its source, and caches
the result.

One convention worth adopting early: `internal/`. Any directory named `internal`, and
everything below it, can only be imported by code rooted at its parent. The compiler
enforces it, which makes it the one way to say "this is implementation detail" and be
believed.

:::keypoints
- One directory is one package; every file in it declares the same name.
- The name comes from the `package` declaration, not the folder.
- `_` imports for side effects — used for drivers that self-register.
- Order before `main`: package variables, then `init` functions.
- Import cycles are a compile error; `internal/` is enforced privacy.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Importing a package and not using it | `imported and not used` | Delete it, or `_` if deliberate |
| Assuming the name is the last path element | Wrong for `yaml.v3` and friends | Read the `package` declaration |
| Creating an import cycle | Compile error | Move shared types to a third package |
| Several package names in one directory | `found packages x and y` | One name per directory |
| Putting real work in `init` | Runs before anything can configure it | Do it in `main` or in `New` |

## Practice

```go main.go
package main

import (
	"fmt"
	"math/rand"
)

func main() {
	r := rand.New(rand.NewSource(1))
	fmt.Println(r.Intn(100))
}
```

<details><summary>Why is the package called rand and not math/rand?</summary>

It prints a number from a fixed sequence. The import **path** is `math/rand`, and the
**name** is `rand`, the last element — so every reference is `rand.New`, never
`math/rand.New`.

The fixed seed is deliberate: `rand.Intn` on the global source is seeded randomly
since Go 1.20, so a page could not claim its output. Seeding explicitly makes it
reproducible.

</details>

```go main.go
package main

import "fmt"

func init() {
	fmt.Println("first init")
}

func init() {
	fmt.Println("second init")
}

func main() {
	fmt.Println("main")
}
```

<details><summary>Are two init functions in one file allowed?</summary>

Yes. It prints `first init`, `second init`, `main` — in declaration order.

`init` is the one function name you can declare more than once in a package, because
you never call it; the runtime does. You cannot refer to it at all, which is why
redeclaring it is not an error.

</details>
