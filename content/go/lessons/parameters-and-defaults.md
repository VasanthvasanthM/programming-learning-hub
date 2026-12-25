---
title: Parameters in Go, and why there are no defaults
description: Go has no default parameter values and no named arguments. What to write instead — an options struct, or the functional options pattern.
kind: lesson
track: go
block: D · Functions
order: 24
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go has no default parameter values and no named arguments. For a few optional settings pass a struct and let its zero values be the defaults. For a library API that must stay compatible, use functional options.
faq:
  - question: Why did Go leave out default parameters?
    answer: Because they interact badly with the lack of overloading, and because a call with three defaults omitted does not say what it is doing. Go prefers one explicit signature, or a struct whose fields are named at the call site.
  - question: What is the simplest substitute?
    answer: An options struct. Its zero values are your defaults for free, the caller names only the fields they care about, and adding a field later breaks nobody.
  - question: When are functional options worth the extra code?
    answer: For a package other people import, where you need to add settings for years without breaking callers. For code inside one project, a struct is simpler and does the same job.
  - question: Can I just write two functions instead?
    answer: Yes, and often you should. Connect and ConnectWithTimeout is clearer than either pattern when there is exactly one optional thing.
---

Go has no default parameter values, and no named arguments. Every parameter is
required, every time.

```go main.go
package main

import "fmt"

func greet(name string, polite bool) string {
	if polite {
		return "Good morning, " + name
	}
	return "Oi, " + name
}

func main() {
	fmt.Println(greet("Ada", true))
	fmt.Println(greet("Ada", false))
}
```

```output
Good morning, Ada
Oi, Ada
```

There is no way to make `polite` default to `true` and write `greet("Ada")`.

:::warning
`greet("Ada")` is a compile error: `not enough arguments in call to greet`. Go will
not fill a parameter in for you.
:::

## Substitute one: an options struct

This is the right answer most of the time.

```go main.go
package main

import "fmt"

type ServerOptions struct {
	Host    string
	Port    int
	Verbose bool
}

func startServer(opts ServerOptions) string {
	if opts.Host == "" {
		opts.Host = "localhost"
	}
	if opts.Port == 0 {
		opts.Port = 8080
	}
	return fmt.Sprintf("%s:%d verbose=%t", opts.Host, opts.Port, opts.Verbose)
}

func main() {
	fmt.Println(startServer(ServerOptions{}))
	fmt.Println(startServer(ServerOptions{Port: 9000}))
	fmt.Println(startServer(ServerOptions{Host: "example.com", Verbose: true}))
}
```

```output
localhost:8080 verbose=false
localhost:9000 verbose=false
example.com:8080 verbose=true
```

What this buys you:

- **Zero values are the defaults.** An empty `ServerOptions{}` means "everything
  standard".
- **The call site names the fields.** `startServer(ServerOptions{Port: 9000})` says
  what 9000 is. A positional `startServer("", 9000, false)` does not.
- **Adding a field breaks nobody**, because callers construct the struct by name.

The one wrinkle: you cannot tell "not set" from "deliberately zero". If `Port: 0`
must be meaningful, use a pointer field or a separate flag.

## Substitute two: functional options

For a package other people import, where you will keep adding settings for years:

```go main.go
package main

import "fmt"

type server struct {
	host string
	port int
}

type Option func(*server)

func WithHost(h string) Option {
	return func(s *server) { s.host = h }
}

func WithPort(p int) Option {
	return func(s *server) { s.port = p }
}

func New(opts ...Option) string {
	s := &server{host: "localhost", port: 8080}
	for _, apply := range opts {
		apply(s)
	}
	return fmt.Sprintf("%s:%d", s.host, s.port)
}

func main() {
	fmt.Println(New())
	fmt.Println(New(WithPort(9000)))
	fmt.Println(New(WithHost("example.com"), WithPort(443)))
}
```

```output
localhost:8080
localhost:9000
example.com:443
```

Each `WithX` returns a function that modifies the struct. `New` starts from real
defaults — written once, in one place — and applies whatever it was given.

This is more machinery than the struct, and it buys two things the struct cannot:
genuine defaults that are not zero values, and the freedom to keep the struct
unexported so callers can never construct one directly.

## Why it works

Default parameters look harmless and interact badly with the rest of Go.

Without overloading, one name means one function, so defaults would be the *only*
way to vary a call — and a call site with three arguments omitted tells the reader
nothing about what it is actually doing. Go's position is that the call should say
what it means, and that a struct literal naming its fields says it better than
positional defaults ever could.

There is also a compatibility argument, which is the real reason libraries use
functional options. Adding a parameter to an exported function breaks every caller.
Adding a field to an options struct breaks none. Adding a `WithX` function breaks
none either, and keeps the defaults under the package's control rather than tied to
whatever the zero value happens to be.

So the decision is about audience:

| Situation | Use |
|---|---|
| One optional thing | Two functions: `Connect`, `ConnectWithTimeout` |
| A few settings, inside your own project | An options struct |
| A package others import, settings growing over time | Functional options |

Reach for the struct first. Functional options are a real pattern with a real cost,
and plenty of Go code uses them where three named fields would have done.

:::keypoints
- Every parameter is required; there are no defaults and no named arguments.
- An options struct makes zero values the defaults and names fields at the call
  site.
- Functional options give real non-zero defaults and keep the type unexported.
- Two separate functions is often the clearest answer of the three.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Omitting an argument | `not enough arguments in call` | Pass every parameter |
| Expecting named arguments at a call | Not a Go feature | Pass a struct and name its fields |
| Using zero as a meaningful value in an options struct | Cannot tell unset from zero | A pointer field, or a separate flag |
| Reaching for functional options inside one project | Lots of code for no gain | A plain struct |
| Adding a parameter to an exported function | Breaks every caller | Add a struct field or a `WithX` |

## Practice

```go main.go
package main

import "fmt"

type Config struct {
	Retries int
	Debug   bool
}

func run(c Config) string {
	return fmt.Sprintf("retries=%d debug=%t", c.Retries, c.Debug)
}

func main() {
	fmt.Println(run(Config{}))
	fmt.Println(run(Config{Debug: true}))
}
```

<details><summary>What is printed, and where did the defaults come from?</summary>

```
retries=0 debug=false
retries=0 debug=true
```

From the zero values. `Config{}` fills every field with its type's zero value, so an
empty literal is "all defaults" with no code written to make it so.

If zero is not the default you want — say three retries — you have to apply it
inside `run`, as the `startServer` example does.

</details>

```go main.go
package main

func greet(name string, polite bool) string {
	return name
}

func main() {
	println(greet("Ada"))
}
```

<details><summary>What does the compiler say?</summary>

`not enough arguments in call to greet`, and it names what is missing: it has
`(string)` and wants `(string, bool)`. There is no default for `polite` to fall back
on.

</details>
