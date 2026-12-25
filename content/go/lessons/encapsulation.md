---
title: Encapsulation in Go, by capital letter
description: Go has no public or private keyword. The case of a name's first letter is the whole access-control mechanism, and the package is the only boundary.
kind: lesson
track: go
block: F · Structs and interfaces
order: 39
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A capital first letter makes a name visible outside its package and a lower-case one keeps it inside. There is no public, private or protected, and no per-type privacy — the package is the only boundary there is.
faq:
  - question: Is there any way to hide a field from the rest of my own package?
    answer: No. Everything in a package can see everything else in it, whatever the case. If you need a harder boundary, make it a separate package.
  - question: Do I need getters and setters?
    answer: Usually not. Export the field if callers should read and write it. Add a method only when there is behaviour to attach — validation, a computed value, or a lock to take.
  - question: What should a getter be called?
    answer: Name, not GetName. Go drops the Get prefix by convention; a setter does keep Set, as in SetName, because it reads as an action.
  - question: Does an unexported field get serialised to JSON?
    answer: No. encoding/json uses reflection and can only see exported fields, so an unexported one is silently skipped on both marshal and unmarshal. This surprises people regularly.
---

Go has no `public`, `private` or `protected`. The **case of the first letter** is the
entire mechanism.

| Name | Visible outside the package |
|---|---|
| `Name`, `Count`, `ServeHTTP` | yes — exported |
| `name`, `count`, `serveHTTP` | no — package-private |

It applies to everything with a name: functions, types, struct fields, methods,
constants and package-level variables.

## Inside one package, everything is visible

```go main.go
package main

import "fmt"

type account struct {
	Owner   string
	balance int
}

func (a *account) Deposit(amount int) {
	a.balance += amount
}

func (a account) Balance() int {
	return a.balance
}

func main() {
	acc := account{Owner: "Ada"}

	acc.Deposit(100)
	fmt.Println(acc.Owner, acc.Balance())

	acc.balance = 999
	fmt.Println("reached directly from the same package:", acc.balance)
}
```

```output
Ada 100
reached directly from the same package: 999
```

Note the last two lines. `balance` is unexported, and `main` read and wrote it
anyway — because it is **in the same package**.

:::warning
Unexported does not mean private to the type. Everything in a package can see
everything else in that package. If you want a boundary that holds inside your own
code, you need a separate package.
:::

## What unexported actually buys you

The boundary is real as soon as another package is involved, and it is what lets a
type guarantee something:

```go main.go
package main

import (
	"errors"
	"fmt"
)

type Account struct {
	Owner   string
	balance int
}

func NewAccount(owner string) *Account {
	return &Account{Owner: owner}
}

func (a *Account) Deposit(amount int) error {
	if amount <= 0 {
		return errors.New("deposit must be positive")
	}
	a.balance += amount
	return nil
}

func (a *Account) Withdraw(amount int) error {
	if amount > a.balance {
		return fmt.Errorf("balance is %d, cannot withdraw %d", a.balance, amount)
	}
	a.balance -= amount
	return nil
}

func (a *Account) Balance() int {
	return a.balance
}

func main() {
	acc := NewAccount("Ada")

	fmt.Println(acc.Deposit(100))
	fmt.Println(acc.Deposit(-5))
	fmt.Println(acc.Withdraw(500))
	fmt.Println(acc.Balance())
}
```

```output
<nil>
deposit must be positive
balance is 100, cannot withdraw 500
100
```

From another package, `balance` cannot be set to a negative number or changed without
going through `Deposit` and `Withdraw`. That is the invariant the unexported field
protects.

## Getters do not say Get

```go main.go
package main

import "fmt"

type Config struct {
	path string
}

func (c Config) Path() string {
	return c.path
}

func (c *Config) SetPath(p string) {
	c.path = p
}

func main() {
	var c Config
	c.SetPath("/etc/app.conf")
	fmt.Println(c.Path())
}
```

```output
/etc/app.conf
```

`Path()`, not `GetPath()`. Go drops the `Get` prefix — the standard library has
`Request.URL` and `Time.Year()`, never `GetURL`.

Setters keep `Set`, because `SetPath` reads as an instruction while `Path(x)` would
not.

And the first question to ask is whether you need either. If callers should be able to
read and write the value freely, **export the field** and skip both methods. Go code
does not write getters by default the way Java does.

## The JSON trap

```go main.go
package main

import (
	"encoding/json"
	"fmt"
)

type User struct {
	Name  string
	Email string
	token string
}

func main() {
	u := User{Name: "Ada", Email: "ada@example.com", token: "secret"}

	data, _ := json.Marshal(u)
	fmt.Println(string(data))

	var back User
	json.Unmarshal([]byte(`{"Name":"Bob","token":"hack"}`), &back)
	fmt.Printf("%+v\n", back)
}
```

```output
{"Name":"Ada","Email":"ada@example.com"}
{Name:Bob Email: token:}
```

`token` is absent from the output and ignored on the way back in. `encoding/json`
works by reflection and **cannot see unexported fields at all**.

Half the time this is what you want — a secret that cannot leak into a response. The
other half it is a bug that takes an hour to find, because nothing reports it.

## Why it works

Putting visibility in the spelling means you can see it **at the call site**.

`user.Name` is exported; `user.name` would not compile from outside. You do not have
to open the declaration to know, which is the same reasoning behind types after names
and behind `gofmt`: Go optimises for the reader.

The package being the only boundary is the deliberate part. There is no per-type or
per-file privacy, because Go's unit of encapsulation is the package — the thing you
publish, version and import. Within it, the code is assumed to be written by one team
that can be trusted with its own internals.

That has a design consequence worth knowing: **if two types must not see each other's
internals, they belong in different packages.** A `internal/` directory is the usual
tool — anything under it is importable only by code rooted in the same parent, which
the compiler enforces.

One asymmetry to remember: a struct can be unexported while having exported fields,
as `account` did above. That is useful for a type you return from `New` as an
interface — callers can read the fields of what they get, but cannot name the type to
construct one.

:::keypoints
- Capital first letter exports; lower case does not. That is the whole mechanism.
- The **package** is the only boundary — everything inside it sees everything else.
- Name getters `Path()`, not `GetPath()`; setters keep `Set`.
- Export the field instead of writing a pass-through getter.
- `encoding/json` cannot see unexported fields, in either direction.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting unexported to be private to the type | The whole package can reach it | A separate package |
| `GetName()` | Compiles, reads as non-Go | `Name()` |
| A getter that only returns the field | Noise for nothing | Export the field |
| An unexported field you expected in JSON | Silently absent | Export it, add a `json:` tag |
| Exporting a field you meant to protect | Anyone can set it to anything | Lower case plus a method |

## Practice

```go main.go
package main

import "fmt"

type counter struct {
	n int
}

func main() {
	c := counter{}
	c.n = 5
	fmt.Println(c.n)
}
```

<details><summary>Why does this compile, when n is unexported?</summary>

It prints `5`. Both `counter` and `n` are unexported, and `main` is in the same
package — so there is no boundary between them.

Unexported means "not visible to importers", not "not visible to me". Move this
`main` into another package and neither the type nor the field could be named.

</details>

```go main.go
package main

import (
	"encoding/json"
	"fmt"
)

type Point struct {
	X int
	y int
}

func main() {
	data, _ := json.Marshal(Point{X: 1, y: 2})
	fmt.Println(string(data))
}
```

<details><summary>What is in the JSON?</summary>

`{"X":1}`. The `y` field is unexported, so `encoding/json` cannot see it and quietly
leaves it out.

No error, no warning. If you expected `y` in the output, the only clue is its absence
— which is why this is one of the most common Go-and-JSON surprises.

</details>
