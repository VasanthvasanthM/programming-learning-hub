---
title: Creating and wrapping errors in Go
description: errors.New, fmt.Errorf and the %w verb, why errors.Is beats == once an error is wrapped, and when to write your own error type.
kind: lesson
track: go
block: E · Errors and files
order: 31
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Make a simple error with errors.New, and add context by wrapping with fmt.Errorf and the %w verb. Compare wrapped errors with errors.Is rather than ==, and use errors.As when you need the original error's own fields.
faq:
  - question: What is the difference between %w and %v in Errorf?
    answer: Both put the error's text in the message. Only %w records the original error inside the new one, so errors.Is and errors.As can still find it. Using %v throws that link away.
  - question: When should I write my own error type?
    answer: When callers need data from the failure, not just its text — which field was invalid, which line of the file, what the HTTP status was. If the text is all anyone needs, errors.New is enough.
  - question: Why does == stop working?
    answer: Because wrapping makes a new error that contains the old one. The new error is not the sentinel, so == is false. errors.Is walks the chain of wrapped errors and compares each one.
  - question: Can I wrap more than one error?
    answer: Yes, since Go 1.20 Errorf accepts several %w verbs, and errors.Join combines a list. errors.Is then matches if any of them match.
---

Three ways to make an error, in increasing order of effort.

:::syntax
```go
errors.New("not found")                      // a fixed message
fmt.Errorf("reading %s: %w", name, err)      // add context, keep the original
type MyErr struct{ Field string }            // your own type, with data
func (e *MyErr) Error() string { … }
```
:::

## A simple error

```go main.go
package main

import (
	"errors"
	"fmt"
)

func withdraw(balance, amount int) (int, error) {
	if amount > balance {
		return balance, errors.New("insufficient funds")
	}
	return balance - amount, nil
}

func main() {
	left, err := withdraw(100, 30)
	fmt.Println(left, err)

	_, err = withdraw(100, 500)
	fmt.Println(err)
}
```

```output
70 <nil>
insufficient funds
```

`errors.New` takes a fixed string. Use it when the message is all a caller needs.

## Adding context by wrapping

A bare error from deep in a program is often useless — "not found", but which thing?
Wrapping adds context as the error travels up:

```go main.go
package main

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

func fetchRow(id int) error {
	return ErrNotFound
}

func loadUser(id int) error {
	if err := fetchRow(id); err != nil {
		return fmt.Errorf("loading user %d: %w", id, err)
	}
	return nil
}

func main() {
	err := loadUser(42)
	fmt.Println(err)
	fmt.Println(errors.Is(err, ErrNotFound))
	fmt.Println(errors.Unwrap(err) == ErrNotFound)
}
```

```output
loading user 42: not found
true
true
```

The message reads outwards-in: `loading user 42: not found`. Each layer adds what it
knows.

The `%w` verb is what makes `errors.Is` still work. Compare:

```go main.go
package main

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

func main() {
	wrapped := fmt.Errorf("loading: %w", ErrNotFound)
	formatted := fmt.Errorf("loading: %v", ErrNotFound)

	fmt.Println(wrapped)
	fmt.Println(formatted)

	fmt.Println("wrapped   == sentinel:", wrapped == ErrNotFound)
	fmt.Println("errors.Is on wrapped:  ", errors.Is(wrapped, ErrNotFound))
	fmt.Println("errors.Is on formatted:", errors.Is(formatted, ErrNotFound))
}
```

```output
loading: not found
loading: not found
wrapped   == sentinel: false
errors.Is on wrapped:   true
errors.Is on formatted: false
```

The two messages are **identical**. The difference is invisible in the text and
decisive in behaviour: `%w` kept the original inside, `%v` only copied its words.

:::warning
`==` is `false` for a wrapped error, even when it wraps exactly the error you are
looking for. Always use `errors.Is`.
:::

## Your own error type

Write one when callers need **data** from the failure, not just text:

```go main.go
package main

import (
	"errors"
	"fmt"
)

type ValidationError struct {
	Field string
}

func (e *ValidationError) Error() string {
	return "invalid field: " + e.Field
}

func save(email string) error {
	if email == "" {
		return &ValidationError{Field: "email"}
	}
	return nil
}

func main() {
	err := fmt.Errorf("saving record: %w", save(""))
	fmt.Println(err)

	var ve *ValidationError
	if errors.As(err, &ve) {
		fmt.Println("the bad field was:", ve.Field)
	}
}
```

```output
saving record: invalid field: email
the bad field was: email
```

`errors.As` is `errors.Is` for types: it walks the chain looking for an error of the
type you pass a pointer to, and fills it in. That is how the caller recovered
`ve.Field` through a layer of wrapping.

| Want to know | Use |
|---|---|
| Is this a particular error? | `errors.Is(err, ErrNotFound)` |
| Is this a particular error *type*? | `errors.As(err, &target)` |
| What did it wrap? | `errors.Unwrap(err)` |

## Why it works

An error that supports wrapping has one extra method:

```go
func (e *wrapError) Unwrap() error
```

That is all. `fmt.Errorf` with `%w` returns a value holding both your message and the
original error, and exposing it through `Unwrap`.

`errors.Is` then does something very simple: compare, call `Unwrap`, compare again,
until there is nothing left to unwrap. `errors.As` does the same walk with a type
assertion instead of a comparison.

So the chain is built by `%w` and walked by `Is` and `As`. Use `%v` and the chain
stops there — which is the single most common error-handling mistake in Go, and one
that no test will catch unless it specifically checks `errors.Is`.

Two habits that follow:

- **Wrap when you add information, return bare when you do not.** A function that
  cannot say anything useful about a failure should just `return err`.
- **Do not put the word "failed to" in every layer.** The messages concatenate, and
  `failed to load user: failed to fetch row: failed to query: not found` is what that
  habit produces. Name the operation, not the failure.

:::keypoints
- `errors.New` for a fixed message; `fmt.Errorf` with `%w` to add context.
- `%w` keeps the original reachable; `%v` discards it, invisibly.
- Compare with `errors.Is`, never `==`, once wrapping is involved.
- `errors.As` recovers a custom error type through the wrapping.
- Write your own type only when callers need data, not just text.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `%v` where you meant `%w` | The chain breaks; `errors.Is` returns false | `%w` |
| `err == ErrNotFound` on a wrapped error | Always false | `errors.Is(err, ErrNotFound)` |
| Wrapping at every level with no new information | Message turns into a sentence of nothing | Return bare `err` |
| "failed to" in each layer | `failed to x: failed to y: ...` | Name the operation |
| Returning a nil `*MyError` as `error` | The interface is non-nil and `err != nil` is true | Return a literal `nil` |

## Practice

```go main.go
package main

import (
	"errors"
	"fmt"
)

var ErrGone = errors.New("gone")

func main() {
	a := fmt.Errorf("layer one: %w", ErrGone)
	b := fmt.Errorf("layer two: %w", a)

	fmt.Println(b)
	fmt.Println(errors.Is(b, ErrGone))
}
```

<details><summary>Does errors.Is see through two layers?</summary>

Yes, it prints `layer two: layer one: gone` then `true`. `errors.Is` unwraps
repeatedly, so any depth of wrapping is fine as long as every layer used `%w`.

One `%v` anywhere in that chain would break it at that point.

</details>

```go main.go
package main

import (
	"errors"
	"fmt"
)

type NotFound struct{ Name string }

func (e *NotFound) Error() string { return e.Name + " not found" }

func main() {
	var err error = fmt.Errorf("wrapped: %w", &NotFound{Name: "config"})

	var nf *NotFound
	fmt.Println(errors.As(err, &nf))
	fmt.Println(errors.Is(err, nf))
}
```

<details><summary>Why does errors.As find it but the second line also print true?</summary>

Both print `true`. `errors.As` walks the chain, finds the `*NotFound` and assigns it
to `nf`. The second line then works because `nf` now holds that exact pointer, so
`errors.Is` finds the identical value in the chain.

That second line only works *because* the first one ran. Before `errors.As`, `nf` was
nil and the comparison would have been false.

</details>
