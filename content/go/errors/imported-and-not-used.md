---
title: "Go error: imported and not used"
description: Why an unused import stops the build, when the blank identifier is the right answer, and why your editor should be fixing this for you.
kind: error
track: go
slug: imported-and-not-used
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You imported a package and never referred to it. Go makes this an error rather than a warning, for the same reason it rejects unused variables. Delete the import, or write an underscore before it if you need it loaded for its side effects.
related:
  - declared-and-not-used
  - no-required-module
faq:
  - question: Why does an unused import matter at all?
    answer: It slows the build, misleads the reader about what the file touches, and is nearly always a leftover. Go's position is that a warning would be ignored, so the build stops instead.
  - question: What does the underscore before an import do?
    answer: It imports the package for its side effects only and exempts it from this rule. The real use is a database driver that registers itself in an init function.
  - question: Can my editor fix this automatically?
    answer: Yes. goimports adds and removes imports as you type, and both the VS Code Go extension and GoLand run it on save. Almost nobody hits this error twice.
  - question: Does this apply to the standard library too?
    answer: Yes, to every import equally. There is no exemption for fmt or for anything else.
---

```go main.go
package main

import (
	"fmt"
	"os"
)

func main() {
	fmt.Println("hello")
}
```

```output
# command-line-arguments
./main.go:5:2: "os" imported and not used
```

The message names the package and the line. Delete it and the build passes.

## Cause 1 · a leftover from an edit

You removed the code that used it and left the import. This is nearly every case, and
the fix is to delete the line.

```go main.go
package main

import "fmt"

func main() {
	fmt.Println("hello")
}
```

```output
hello
```

:::tip
Set your editor to run **goimports** on save. It adds imports you start using and
removes ones you stop using, and this error then stops happening at all.
:::

## Cause 2 · you need it loaded, not called

Some packages do their work in an `init` function and are never named. A database
driver registers itself with `database/sql` when it loads:

```go
import _ "github.com/lib/pq"
```

The underscore imports for **side effects only** and is exempt from the rule:

```go main.go
package main

import (
	"fmt"
	_ "strings"
)

func main() {
	fmt.Println("strings is loaded but never named")
}
```

```output
strings is loaded but never named
```

:::warning
`_` is not a way to silence the error while you work out what you meant. Its one real
use is a package that registers something on load. Anywhere else, delete the import.
:::

## Cause 3 · the name is not what you expected

Sometimes the import *is* used, and the compiler disagrees because you referred to it
by the wrong name:

| Import path | Name to use |
|---|---|
| `math/rand` | `rand` |
| `path/filepath` | `filepath` |
| `encoding/json` | `json` |
| `gopkg.in/yaml.v3` | `yaml` |

The name is the **last element** of the path, not the whole path — and for the last
row it is not even that, because the package declares itself as `yaml`.

```go main.go
package main

import (
	"fmt"
	"math/rand"
)

func main() {
	r := rand.New(rand.NewSource(1))
	fmt.Println(r.Intn(10) >= 0)
}
```

```output
true
```

Writing `math/rand.New(...)` is a syntax error, not a working reference, so the import
would read as unused.

## Rename it when the name collides

```go main.go
package main

import (
	"fmt"
	str "strings"
)

func main() {
	fmt.Println(str.ToUpper("shout"))
}
```

```output
SHOUT
```

An import alias counts as a use of the package under the new name. This is how you
handle two packages whose last path element is the same.

## Related rules

| Rule | Applies to |
|---|---|
| `imported and not used` | packages |
| `declared and not used` | local variables |
| no error | constants, parameters, package-level variables |

Both exist for the same stated reason: Go has no warnings, because warnings are
ignored.
