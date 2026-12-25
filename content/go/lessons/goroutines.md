---
title: Goroutines in Go
description: Start a concurrent task with one keyword, wait for it with a WaitGroup, and understand why the order things finish in is never promised.
kind: lesson
track: go
block: G · Real code
order: 43
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Put go before a function call and it runs concurrently. The caller does not wait, so use a sync.WaitGroup to wait for a group of them. The order they finish in is never guaranteed, so never write code that depends on it.
faq:
  - question: Is a goroutine a thread?
    answer: No. It starts at about 2 KB of stack and the Go runtime multiplexes many of them onto a few operating-system threads, so hundreds of thousands are routine where that many threads would not be.
  - question: Why did my goroutine not run?
    answer: Almost always because main returned first. When main ends the program exits immediately and every goroutine dies with it, whatever it was doing.
  - question: How do I stop a goroutine?
    answer: You ask it to stop; you cannot kill it. Close a channel it is reading, or cancel a context.Context it is checking. There is no terminate.
  - question: Do I need a mutex if goroutines only read?
    answer: No. Concurrent reads are safe. The moment one goroutine writes while another reads or writes, you need a mutex or a channel, and the race detector will tell you.
---

Put `go` before a function call and it runs concurrently. That is the whole syntax.

:::syntax
```go
go doWork()                  // start it, do not wait
go func() { … }()            // anonymous, same thing

var wg sync.WaitGroup
wg.Add(1)                    // one more to wait for
go func() { defer wg.Done(); … }()
wg.Wait()                    // block until the counter is zero
```
:::

## The mistake everyone makes first

```go main.go
package main

import (
	"fmt"
	"time"
)

func main() {
	go func() {
		time.Sleep(2 * time.Second)
		fmt.Println("from the goroutine")
	}()

	fmt.Println("from main")
}
```

```output
from main
```

The goroutine never printed. `main` reached its end, and **when `main` returns the
program exits immediately**, killing every goroutine still running.

:::note
The `time.Sleep` is there to make this example **reproducible**, not because sleeping
is part of the lesson. Without it the goroutine and `main` genuinely race, and which
one wins varies between runs — the first draft of this page claimed only `from main`
and was later caught printing both. A two-second sleep against a `main` that returns
in microseconds is a race only in principle.

Never use a sleep to coordinate real goroutines. The next section is how.
:::

:::warning
Goroutines are not waited for. When `main` returns the process ends, and anything
still in flight is discarded with no message.
:::

## Waiting properly

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup

	results := make([]int, 5)

	for i := range 5 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i] = i * i
		}()
	}

	wg.Wait()
	fmt.Println(results)
}
```

```output
[0 1 4 9 16]
```

A `sync.WaitGroup` is a counter:

- `wg.Add(1)` before starting each goroutine.
- `defer wg.Done()` as the **first line** of each, so it runs even on a panic.
- `wg.Wait()` blocks until the counter reaches zero.

Note that this output **is** deterministic, and that is not an accident. Each
goroutine writes to its own index, so they never touch the same memory and the order
they finish in makes no difference to the result.

Since Go 1.22 the loop variable is fresh on every pass, so `i` is captured correctly
without the `i := i` line older code needs.

## The order is not promised

```go main.go
package main

import (
	"fmt"
	"sort"
	"sync"
)

func main() {
	var (
		wg  sync.WaitGroup
		mu  sync.Mutex
		got []string
	)

	for _, name := range []string{"charlie", "alpha", "bravo"} {
		wg.Add(1)
		go func() {
			defer wg.Done()

			mu.Lock()
			got = append(got, name)
			mu.Unlock()
		}()
	}

	wg.Wait()

	sort.Strings(got)
	fmt.Println(got)
}
```

```output
[alpha bravo charlie]
```

That `sort.Strings` is doing real work. Without it the three names arrive in whatever
order the scheduler produced, which differs between runs — so this page could not
print it.

The `mu.Lock()` matters too: `append` on a shared slice from three goroutines at once
is a data race, and the mutex is what makes it safe.

## Shared counters need a mutex

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var (
		wg      sync.WaitGroup
		mu      sync.Mutex
		counter int
	)

	for range 100 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			mu.Lock()
			counter++
			mu.Unlock()
		}()
	}

	wg.Wait()
	fmt.Println(counter)
}
```

```output
100
```

Delete the two `mu` lines and this prints something slightly less than 100, varying
every run. `counter++` is three operations — read, add, write — and two goroutines
interleaving them lose an increment.

Find that class of bug with the race detector, never by reading:

```bash
go run -race main.go
```

## Why it works

A goroutine is **not** an operating-system thread. It starts with about 2 KB of stack
that grows on demand, and the Go runtime schedules many goroutines onto a small number
of real threads — by default, as many threads as you have processor cores.

That is why the numbers are so different. Ten thousand threads is unreasonable; ten
thousand goroutines is a Tuesday. A web server giving every request its own goroutine
is the normal Go design, not a clever one.

The runtime switches between them at points where a goroutine would block — a channel
operation, a system call, a lock, a function call that grows the stack. This is why
the ordering is genuinely unpredictable rather than merely unspecified: it depends on
the scheduler, the core count, and what else the machine is doing.

So the rule for writing pages, tests and production code alike: **never depend on
completion order.** Make the result order-independent instead, which the examples
above do in the two usual ways:

- **Write to distinct places.** Each goroutine owns `results[i]`, so there is nothing
  to coordinate.
- **Collect, then sort.** Guard the shared collection with a mutex, and impose the
  order at the end.

One more thing worth knowing early: goroutines are not free of ownership questions.
You cannot kill one. If it should stop, it has to be *asked* — by closing a channel
it reads, or by checking a `context.Context` — and a goroutine that never notices is a
leak that keeps its memory alive for the life of the program.

:::keypoints
- `go f()` starts a goroutine; the caller does not wait.
- When `main` returns the program exits and goroutines are discarded.
- `sync.WaitGroup` is the way to wait; `defer wg.Done()` first.
- Completion order is never promised — write to distinct slots, or collect and sort.
- A shared counter needs a mutex; find races with `go run -race`.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Not waiting for goroutines | `main` exits and they vanish | `sync.WaitGroup` |
| `wg.Add` inside the goroutine | A race with `Wait`; it may return early | `Add` before `go` |
| Forgetting `wg.Done` | `Wait` blocks forever — deadlock | `defer wg.Done()` first |
| Appending to a shared slice unguarded | Data race, lost entries | `sync.Mutex`, or a channel |
| Expecting a fixed completion order | Differs every run | Sort, or index by position |

## Practice

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup

	for i := range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_ = i
		}()
	}

	wg.Wait()
	fmt.Println("all three finished")
}
```

<details><summary>Why is there no output from inside the goroutines?</summary>

It prints `all three finished`. The goroutines deliberately print nothing, because
three `fmt.Println(i)` calls would appear in an order that changes between runs — so
this page could not claim their output.

That is the general shape of the problem: concurrency examples have to be written to
produce an order-independent result, or they cannot be verified at all.

</details>

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup
	wg.Add(2)

	go func() {
		defer wg.Done()
		fmt.Println("one finished")
	}()

	wg.Wait()
	fmt.Println("never reached")
}
```

<details><summary>What happens here?</summary>

It prints `one finished` and then deadlocks:
`fatal error: all goroutines are asleep - deadlock!`

`wg.Add(2)` promised two `Done` calls and only one goroutine was started, so the
counter never reaches zero and `Wait` blocks forever. Go detects that every goroutine
is blocked and kills the program rather than hanging.

The fix is `wg.Add(1)` — or better, call `wg.Add(1)` next to each `go` so the two
cannot drift apart.

</details>
