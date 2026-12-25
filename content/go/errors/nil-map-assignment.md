---
title: "Go panic: assignment to entry in nil map"
description: Why reading a nil map is fine and writing to one crashes, where the nil map came from, and the three places this bites in real code.
kind: error
track: go
slug: nil-map-assignment
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: You wrote to a map that was never created. A declared map is nil, and a nil map can be read but not written. Create it with make or a literal before assigning — the zero value of a map is not a usable empty map.
related:
  - nil-pointer-dereference
  - index-out-of-range
faq:
  - question: Why can I read from a nil map but not write to one?
    answer: Because reading needs no storage — it returns the zero value for the type. Writing needs somewhere to put the entry, and a nil map has no hash table behind it.
  - question: Why does the zero value not just work, like a slice?
    answer: Because append returns a new slice and can allocate, so the caller gets the result back. A map assignment returns nothing, so there would be no way to hand you the newly allocated map.
  - question: Is this a compile error?
    answer: No, it panics at runtime. The compiler cannot tell whether a map variable will have been initialised by the time that line runs.
  - question: How do I avoid it in a struct?
    answer: Initialise the map in a New function, or create it lazily in the method that writes — if m == nil { m = make(...) }. The second keeps the zero value of the struct usable.
---

```go main.go
package main

import "fmt"

func main() {
	var counts map[string]int

	fmt.Println("reading is fine:", counts["a"], len(counts))

	counts["a"] = 1
}
```

```output
reading is fine: 0 0
panic: assignment to entry in nil map

goroutine 1 [running]:
main.main()
	./main.go:10
exit status 2
```

The read worked and the write did not. That asymmetry is the whole error.

## The fix

```go main.go
package main

import "fmt"

func main() {
	counts := make(map[string]int)
	counts["a"] = 1

	literal := map[string]int{}
	literal["b"] = 2

	fmt.Println(counts, literal)
}
```

```output
map[a:1] map[b:2]
```

`make(map[string]int)` and `map[string]int{}` do the same thing. Either is fine; the
literal is shorter and more common for an empty map.

## Cause 1 · `var` instead of `make`

```go main.go
package main

import "fmt"

func main() {
	var byLetter map[string][]string

	fmt.Println(byLetter == nil, len(byLetter))

	byLetter = make(map[string][]string)
	byLetter["a"] = append(byLetter["a"], "apple")

	fmt.Println(byLetter)
}
```

```output
true 0
map[a:[apple]]
```

`var m map[K]V` gives the zero value, which for a map is `nil`. Note the second line:
`append(byLetter["a"], ...)` on a missing key works, because reading gives a nil
slice and `append` handles that — it is the **assignment back** that needs a real map.

## Cause 2 · a struct field nobody initialised

The most common real-world version:

```go main.go
package main

import "fmt"

type Cache struct {
	data map[string]string
}

func NewCache() *Cache {
	return &Cache{data: make(map[string]string)}
}

func (c *Cache) Set(k, v string) {
	if c.data == nil {
		c.data = make(map[string]string)
	}
	c.data[k] = v
}

func main() {
	c := NewCache()
	c.Set("a", "1")
	fmt.Println(c.data)

	var lazy Cache
	lazy.Set("b", "2")
	fmt.Println(lazy.data)
}
```

```output
map[a:1]
map[b:2]
```

Two approaches, both shown:

- **`NewCache`** initialises the map at construction. Callers must use it.
- **The nil check inside `Set`** means `var lazy Cache` works too, with no
  constructor.

The second is the better API, because it keeps the zero value of the struct usable —
the style `sync.Mutex` and `strings.Builder` follow.

:::warning
A struct literal fills every field with its zero value, so `Cache{}` has a **nil**
map. Adding a map field to an existing struct can introduce this panic in code that
used to work.
:::

## Cause 3 · a map returned from somewhere that failed

```go main.go
package main

import (
	"encoding/json"
	"fmt"
)

func parse(data string) map[string]any {
	var out map[string]any
	if err := json.Unmarshal([]byte(data), &out); err != nil {
		return nil
	}
	return out
}

func main() {
	good := parse(`{"a":1}`)
	fmt.Println(len(good))

	bad := parse(`not json`)
	fmt.Println(bad == nil, len(bad))
}
```

```output
1
true 0
```

`parse` returns `nil` on failure, and `len` on that is `0` rather than a crash — so
the failure is quiet until something writes to it.

The lesson is lesson 30's: when a function can fail, return an error alongside, and
check it. A bare `nil` map hands the caller something that works until it does not.

## Read, write, and what each needs

| Operation | On a nil map |
|---|---|
| `len(m)` | `0` |
| `m[k]` | the zero value |
| `v, ok := m[k]` | zero, `false` |
| `for range m` | no iterations |
| `delete(m, k)` | no effect, no panic |
| **`m[k] = v`** | **panic** |

Everything except assignment is safe. That is why the bug survives review: the map
looks like it works.
