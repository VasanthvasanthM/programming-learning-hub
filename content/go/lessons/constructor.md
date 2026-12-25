---
title: Constructors in Go, and the New function
description: Go has no constructors. The convention is a function called New that returns the type, and the zero value is designed to be useful so you often need neither.
kind: lesson
track: go
block: F · Structs and interfaces
order: 37
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go has no constructors. Write an ordinary function named New, or NewThing, that builds the value and returns it. Better still, design the type so its zero value already works and no constructor is needed.
faq:
  - question: Why does Go not have constructors?
    answer: Because a struct literal already builds one, and a constructor would be a second way to do the same thing that could be skipped. A plain function is explicit, can validate, and can return an error.
  - question: Should New return a value or a pointer?
    answer: A pointer if the type has methods that modify it, is large, or holds a mutex. A value for small immutable types. Whichever you pick, be consistent with the receivers.
  - question: Why is it called New and not NewUser in package user?
    answer: Because the caller writes user.New, and user.NewUser stutters. Use NewX only when the package exports several constructible types.
  - question: What is a useful zero value?
    answer: A type you can declare with var and use immediately, with no setup. sync.Mutex, bytes.Buffer and strings.Builder are all designed this way, and it is the best outcome for your own types too.
---

Go has no `constructor` keyword, no `__init__` and no `new Thing()`. A struct literal
already makes one.

```go main.go
package main

import "fmt"

type User struct {
	Name  string
	Email string
}

func main() {
	u := User{Name: "Ada", Email: "ada@example.com"}
	fmt.Printf("%+v\n", u)
}
```

```output
{Name:Ada Email:ada@example.com}
```

That is construction. Nothing else is needed — until you need to validate, to set a
default that is not a zero value, or to hide the struct's internals.

## The New convention

```go main.go
package main

import (
	"errors"
	"fmt"
)

type Server struct {
	host    string
	port    int
	retries int
}

func NewServer(host string, port int) (*Server, error) {
	if host == "" {
		return nil, errors.New("host is required")
	}
	if port <= 0 {
		return nil, fmt.Errorf("invalid port %d", port)
	}

	return &Server{
		host:    host,
		port:    port,
		retries: 3,
	}, nil
}

func (s *Server) Address() string {
	return fmt.Sprintf("%s:%d (retries %d)", s.host, s.port, s.retries)
}

func main() {
	srv, err := NewServer("example.com", 443)
	if err != nil {
		fmt.Println("failed:", err)
		return
	}
	fmt.Println(srv.Address())

	_, err = NewServer("", 80)
	fmt.Println("second attempt:", err)
}
```

```output
example.com:443 (retries 3)
second attempt: host is required
```

What the function buys that a literal cannot:

- **Validation**, with an error returned the normal Go way.
- **A default that is not a zero value** — `retries: 3`, which `Server{}` could never
  give you.
- **Unexported fields**, so callers outside the package cannot build one at all and
  must come through here.

It is an ordinary function. There is nothing special about the name except that
everyone uses it.

:::tip
In package `user`, call it `user.New`, not `user.NewUser`. The package name is already
in the call. Use `NewX` only when a package constructs several types.
:::

## Better: make the zero value work

The best constructor is the one you did not need:

```go main.go
package main

import (
	"fmt"
	"strings"
)

type Counter struct {
	counts map[string]int
}

func (c *Counter) Add(name string) {
	if c.counts == nil {
		c.counts = make(map[string]int)
	}
	c.counts[name]++
}

func (c *Counter) Get(name string) int {
	return c.counts[name]
}

func main() {
	var c Counter
	c.Add("a")
	c.Add("a")
	c.Add("b")

	fmt.Println(c.Get("a"), c.Get("b"), c.Get("missing"))

	var sb strings.Builder
	sb.WriteString("no constructor needed here either")
	fmt.Println(sb.String())
}
```

```output
2 1 0
no constructor needed here either
```

`var c Counter` was usable with no initialisation. The nil map check inside `Add`
does the lazy setup, and `Get` works because reading a nil map returns zero.

This is a deliberate design style in the standard library. `var mu sync.Mutex`,
`var buf bytes.Buffer` and `var sb strings.Builder` all work straight away, and it is
the nicest API a Go type can have.

## Why it works

A struct literal is complete construction: every field is set, explicitly or to its
zero value. There is nothing a constructor must do to make the value valid, so Go has
no reason to require one.

Making it a plain function rather than a language feature has three consequences,
all of them useful:

- **It can fail.** `NewServer` returns `(*Server, error)`, which no constructor syntax
  in another language does cleanly.
- **It can return an interface.** `New` can hand back a `Store` interface while the
  concrete struct stays unexported.
- **It can return nothing special.** It is just a function, so it can be wrapped,
  passed around, or have several variants — `New`, `NewWithTimeout`, `NewFromConfig`.

The thing to design *for* is the zero value. Ask whether `var x MyType` can be made to
work, because if it can, callers need no constructor, no error check and no
documentation. The lazy-nil-map trick above is how most of the standard library does
it.

Where that is impossible — a type that needs a database handle, or a default that
must not be zero — write `New` and make the fields unexported so there is only one
way in.

One warning about returning a pointer: if `New` returns `*Server` and a method has a
value receiver, you have mixed receivers, which lesson 36 says not to do. Decide the
receiver kind first and let `New` match it.

:::keypoints
- No constructors: a struct literal already builds the value.
- Convention is a function called `New`, returning the type and maybe an error.
- `user.New`, not `user.NewUser`.
- Design the zero value to be usable and you need no constructor at all.
- Keep `New`'s return kind consistent with your method receivers.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Looking for a constructor keyword | There is none | A `New` function, or a literal |
| `NewUser` in package `user` | `user.NewUser` stutters | `user.New` |
| `New` returning `*T` while methods take `T` | Mixed receivers | Pick one kind |
| Forgetting to initialise a map or slice field | `assignment to entry in nil map` | Initialise in `New`, or lazily |
| Writing `New` when the zero value would do | Extra API for nothing | Make the zero value work |

## Practice

```go main.go
package main

import "fmt"

type Cache struct {
	data map[string]string
}

func main() {
	var c Cache
	c.data["key"] = "value"
	fmt.Println(c.data["key"])
}
```

<details><summary>What goes wrong, and what are the two fixes?</summary>

It panics with `assignment to entry in nil map`. `var c Cache` set `data` to its zero
value, which for a map is `nil`, and writing to a nil map is not allowed.

Two fixes:

- A `New` function: `func NewCache() *Cache { return &Cache{data: make(map[string]string)} }`
- Lazily, inside the method that writes: `if c.data == nil { c.data = make(...) }`

The second keeps the zero value usable, which is the better API.

</details>

```go main.go
package main

import "fmt"

type Config struct {
	Retries int
	Debug   bool
}

func NewConfig() Config {
	return Config{Retries: 3}
}

func main() {
	a := Config{}
	b := NewConfig()

	fmt.Printf("%+v %+v\n", a, b)
}
```

<details><summary>What is the difference between the two?</summary>

`{Retries:0 Debug:false} {Retries:3 Debug:false}`.

The literal gives every field its zero value. `NewConfig` is the only way to get
`Retries: 3` as a default, because zero is a perfectly valid number of retries and the
type cannot distinguish "unset" from "zero".

That is exactly when a `New` function earns its place.

</details>
