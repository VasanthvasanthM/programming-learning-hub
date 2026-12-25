---
title: Go cheat sheet
description: The Go syntax you look up most often — slices, maps, structs, errors, goroutines and the fmt verbs — on one page, with output you can check.
kind: reference
track: go
slug: go-cheat-sheet
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: One page of the Go you look up most often. Every block here was compiled and run against Go 1.27, so the output below each one is what it really printed rather than what it ought to.
faq:
  - question: Is this everything in Go?
    answer: No, deliberately. It is the subset you reach for weekly. Anything you use once a year is better looked up in the official documentation than half-remembered from a sheet.
  - question: Why are some outputs sorted explicitly?
    answer: Because ranging a map gives a different order each run. Any example here whose order matters sorts the keys first, which is also what your own code should do.
  - question: Can I paste these straight into a file?
    answer: Each block is a complete program with its package and imports, so yes. That is also how they are verified — each one is compiled and run exactly as printed.
  - question: Which version is this for?
    answer: Go 1.27. Two things here are newer than much of the material online: ranging over an integer arrived in 1.22, and per-iteration loop variables in the same release.
---

Every block below is a complete program, compiled and run against Go 1.27.

## Declaring things

```go main.go
package main

import "fmt"

const Pi = 3.14159

type Celsius float64

func main() {
	short := 42
	var explicit int = 42
	var inferred = 42
	var zero int

	a, b := 1, 2

	fmt.Println(short, explicit, inferred, zero, a, b, Pi, Celsius(100))
}
```

```output
42 42 42 0 1 2 3.14159 100
```

| Form | Where |
|---|---|
| `x := 1` | inside a function only |
| `var x = 1` | anywhere |
| `var x int` | anywhere, gives the zero value |
| `const X = 1` | anywhere, compile time |

## Zero values

```go main.go
package main

import "fmt"

type point struct{ X, Y int }

func main() {
	var (
		i int
		f float64
		s string
		b bool
		p *int
		sl []int
		m map[string]int
		st point
	)

	fmt.Printf("%d %v %q %t %v %v %v %v\n", i, f, s, b, p, sl, m, st)
	fmt.Println(sl == nil, m == nil, p == nil)
}
```

```output
0 0 "" false <nil> [] map[] {0 0}
true true true
```

## Strings

```go main.go
package main

import (
	"fmt"
	"strings"
)

func main() {
	s := "Hello, Go"

	fmt.Println(strings.ToUpper(s))
	fmt.Println(strings.Contains(s, "Go"), strings.HasPrefix(s, "He"))
	fmt.Println(strings.Index(s, "Go"), strings.ReplaceAll("aaa", "a", "b"))
	fmt.Println(strings.Split("a,b,c", ","), strings.Join([]string{"x", "y"}, "-"))
	fmt.Printf("%q %q\n", strings.TrimSpace("  pad  "), strings.Fields(" a  b "))
	fmt.Println(len("héllo"), len([]rune("héllo")))
}
```

```output
HELLO, GO
true true
7 bbb
[a b c] x-y
"pad" ["a" "b"]
6 5
```

:::warning
`len` counts **bytes**, not characters. Use `len([]rune(s))` for characters, and
`range` to walk them.
:::

## Slices

```go main.go
package main

import (
	"fmt"
	"slices"
)

func main() {
	s := []int{3, 1, 2}

	s = append(s, 4)
	fmt.Println(s, len(s), cap(s))

	slices.Sort(s)
	fmt.Println(s, slices.Contains(s, 3), slices.Index(s, 3))

	fmt.Println(s[1:3], s[:2], s[2:])

	clone := slices.Clone(s)
	clone[0] = 99
	fmt.Println(s, clone)

	empty := make([]int, 0, 5)
	fmt.Println(len(empty), cap(empty))
}
```

```output
[3 1 2 4] 4 6
[1 2 3 4] true 2
[2 3] [1 2] [3 4]
[1 2 3 4] [99 2 3 4]
0 5
```

| Want | Write |
|---|---|
| Empty with room | `make([]T, 0, n)` |
| n zero elements | `make([]T, n)` |
| A real copy | `slices.Clone(s)` |
| Stop `append` touching the parent | `s[a:b:b]` |

## Maps

```go main.go
package main

import (
	"fmt"
	"sort"
)

func main() {
	m := map[string]int{"b": 2, "a": 1}

	m["c"] = 3
	delete(m, "b")

	value, ok := m["a"]
	_, missing := m["zzz"]
	fmt.Println(value, ok, missing, len(m))

	fmt.Println(m)

	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	fmt.Println(keys)
}
```

```output
1 true false 2
map[a:1 c:3]
[a c]
```

:::warning
`fmt.Println(m)` sorts keys and is stable. `for k := range m` is **randomised**. Sort
the keys yourself whenever order is visible.
:::

## Structs and methods

```go main.go
package main

import "fmt"

type User struct {
	Name  string
	Email string
	admin bool
}

func NewUser(name string) *User {
	return &User{Name: name}
}

func (u User) Label() string    { return u.Name + " <" + u.Email + ">" }
func (u *User) Promote()        { u.admin = true }
func (u User) String() string   { return "User(" + u.Name + ")" }

func main() {
	u := NewUser("Ada")
	u.Email = "ada@example.com"
	u.Promote()

	fmt.Println(u.Label())
	fmt.Println(u)
	fmt.Printf("%+v\n", *u)
}
```

```output
Ada <ada@example.com>
User(Ada)
User(Ada)
```

:::warning
Look at the third line. `%+v` printed `User(Ada)`, **not** the fields — a `String()`
method wins over `%+v`, `%v` and `%s` alike. To see the fields on a type that has
`String()`, convert it to a type that does not: `fmt.Printf("%+v", struct{…}(u))`, or
print the fields individually.
:::

| Receiver | Can modify | In the method set of |
|---|---|---|
| `func (u User)` | no | `User` and `*User` |
| `func (u *User)` | **yes** | `*User` only |

## Errors

```go main.go
package main

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

type ValidationError struct{ Field string }

func (e *ValidationError) Error() string { return "invalid " + e.Field }

func find(id int) error {
	if id != 1 {
		return fmt.Errorf("looking up %d: %w", id, ErrNotFound)
	}
	return nil
}

func main() {
	err := find(7)

	fmt.Println(err)
	fmt.Println(errors.Is(err, ErrNotFound))

	var ve *ValidationError
	wrapped := fmt.Errorf("saving: %w", &ValidationError{Field: "email"})
	fmt.Println(errors.As(wrapped, &ve), ve.Field)
}
```

```output
looking up 7: not found
true
true email
```

| Need | Use |
|---|---|
| A fixed message | `errors.New("...")` |
| Add context, keep the original | `fmt.Errorf("...: %w", err)` |
| Is it this error? | `errors.Is(err, Target)` |
| Is it this type? | `errors.As(err, &target)` |

:::warning
`%v` instead of `%w` produces the **same message** and breaks `errors.Is`. Nothing
warns you.
:::

## Control flow

```go main.go
package main

import "fmt"

func main() {
	n := 7

	if n > 5 {
		fmt.Println("big")
	} else if n > 2 {
		fmt.Println("medium")
	}

	if v := n * 2; v > 10 {
		fmt.Println("doubled past ten:", v)
	}

	switch {
	case n > 5:
		fmt.Println("switch: big")
	default:
		fmt.Println("switch: small")
	}

	switch n {
	case 1, 3, 5, 7:
		fmt.Println("odd and small")
	}

	for i := range 3 {
		fmt.Print(i, " ")
	}
	fmt.Println()

	count := 2
	for count > 0 {
		count--
	}
	fmt.Println("while-style done:", count)
}
```

```output
big
doubled past ten: 14
switch: big
odd and small
0 1 2
while-style done: 0
```

## Functions

```go main.go
package main

import "fmt"

func divide(a, b int) (int, error) {
	if b == 0 {
		return 0, fmt.Errorf("divide by zero")
	}
	return a / b, nil
}

func sum(nums ...int) int {
	t := 0
	for _, n := range nums {
		t += n
	}
	return t
}

func counter() func() int {
	n := 0
	return func() int { n++; return n }
}

func main() {
	q, err := divide(10, 2)
	fmt.Println(q, err)

	fmt.Println(sum(1, 2, 3), sum([]int{4, 5}...))

	next := counter()
	fmt.Println(next(), next())

	defer fmt.Println("deferred last")
	fmt.Println("body")
}
```

```output
5 <nil>
6 9
1 2
body
deferred last
```

## Goroutines and channels

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	results := make([]int, 5)
	var wg sync.WaitGroup

	for i := range 5 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i] = i * i
		}()
	}
	wg.Wait()
	fmt.Println(results)

	ch := make(chan int, 3)
	for i := 1; i <= 3; i++ {
		ch <- i
	}
	close(ch)

	total := 0
	for v := range ch {
		total += v
	}
	fmt.Println(total)

	var mu sync.Mutex
	counter := 0
	var wg2 sync.WaitGroup
	for range 100 {
		wg2.Add(1)
		go func() {
			defer wg2.Done()
			mu.Lock()
			counter++
			mu.Unlock()
		}()
	}
	wg2.Wait()
	fmt.Println(counter)
}
```

```output
[0 1 4 9 16]
6
100
```

## fmt verbs

```go main.go
package main

import "fmt"

type point struct{ X, Y int }

func main() {
	p := point{3, 4}

	fmt.Printf("%v|%+v|%#v|%T\n", p, p, p, p)
	fmt.Printf("%d|%5d|%-5d|\n", 42, 42, 42)
	fmt.Printf("%s|%q|%10s|\n", "go", "go", "go")
	fmt.Printf("%f|%.2f|%8.2f|%e\n", 3.14159, 3.14159, 3.14159, 31415.9)
	fmt.Printf("%t|%c|%U|%b|%x|%o\n", true, 65, 65, 5, 255, 8)
	fmt.Printf("%%|%v\n", nil)
}
```

```output
{3 4}|{X:3 Y:4}|main.point{X:3, Y:4}|main.point
42|   42|42   |
go|"go"|        go|
3.141590|3.14|    3.14|3.141590e+04
true|A|U+0041|101|ff|10
%|<nil>
```

| Verb | Prints |
|---|---|
| `%v` / `%+v` / `%#v` | value / with field names / Go syntax |
| `%T` | the type |
| `%d` `%s` `%q` `%t` | integer, string, quoted string, bool |
| `%f` `%.2f` `%e` | decimal, 2 places, scientific |
| `%c` `%U` | character, Unicode code point |
| `%b` `%x` `%o` | binary, hex, octal |

## Conversions

```go main.go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	i := 7
	f := 3.9

	fmt.Println(float64(i)/2, int(f))

	fmt.Println(strconv.Itoa(42) + "!")

	n, err := strconv.Atoi("42")
	fmt.Println(n, err)

	_, bad := strconv.Atoi("x")
	fmt.Println(bad != nil)

	g, _ := strconv.ParseFloat("3.5", 64)
	fmt.Println(g)

	fmt.Println(string([]byte("hi")), []byte("hi"))
}
```

```output
3.5 3
42!
42 <nil>
true
3.5
hi [104 105]
```

:::warning
`string(65)` gives `"A"`, not `"65"`. For digits use `strconv.Itoa`.
:::

## The commands

```bash
go run main.go          # compile and run
go build ./...          # compile, keep the binary
go test ./...           # run tests
go test -race ./...     # run tests, detect data races
go vet ./...            # find likely bugs that compile
gofmt -w .              # format, not configurable
go mod init example.com/app
go mod tidy              # sync go.mod with the imports
go get example.com/pkg   # add a dependency
go install pkg@latest    # install a program
go doc fmt.Println       # documentation in the terminal
```

:::keypoints
- Types go after names; a capital first letter exports.
- Every type has a usable zero value — except maps, which must be `make`d before
  writing.
- Errors are returned values; wrap with `%w`, compare with `errors.Is`.
- `range` gives you a **copy** — write through the index to change anything.
- Map range order is randomised; `fmt.Println` of a map is sorted.
:::
