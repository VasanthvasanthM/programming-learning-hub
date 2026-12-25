---
title: "Go: fatal error: concurrent map writes"
description: Why Go kills the program rather than corrupting a map, why a mutex is the answer more often than sync.Map, and why this one cannot be recovered.
kind: error
track: go
slug: concurrent-map-writes
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Two goroutines wrote to the same map at once. Go detects this and kills the process deliberately, because a half-updated hash table would corrupt silently. Guard the map with a sync.Mutex, or use a channel so only one goroutine owns it.
related:
  - deadlock
  - nil-map-assignment
faq:
  - question: Why is this a fatal error rather than a panic?
    answer: Because the map may already be inconsistent, so unwinding and running deferred code could make things worse. recover cannot catch it and no defer runs.
  - question: Are concurrent reads safe?
    answer: Yes, as long as nothing is writing. Many goroutines may read one map at the same time; a single concurrent write makes all of it unsafe.
  - question: Should I use sync.Map instead?
    answer: Usually not. It is tuned for two specific cases — keys written once and read often, or goroutines touching disjoint key sets. For general use a plain map with a mutex is faster and clearer.
  - question: Why did the detector not fire in my test?
    answer: Because it is best-effort, not guaranteed. It catches most cases and not all. go run -race finds the race reliably, which is why it belongs in CI.
---

```go main.go
package main

import "sync"

func main() {
	counts := map[int]int{}

	var wg sync.WaitGroup
	for i := range 100 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			counts[i] = i
		}()
	}
	wg.Wait()
}
```

This page quotes the failure rather than capturing it, because the dump names a
goroutine number that differs on every run:

```text
fatal error: concurrent map writes

goroutine 36 [running]:
internal/runtime/maps.fatal(...)
```

:::warning
`fatal error`, not `panic`. **`recover` cannot catch this** and deferred functions do
not run. The runtime stops the process because the map may already be half-updated,
and continuing could corrupt data silently.
:::

## The fix: a mutex

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	counts := map[int]int{}

	var (
		wg sync.WaitGroup
		mu sync.Mutex
	)

	for i := range 100 {
		wg.Add(1)
		go func() {
			defer wg.Done()

			mu.Lock()
			counts[i] = i
			mu.Unlock()
		}()
	}

	wg.Wait()
	fmt.Println(len(counts))
}
```

```output
100
```

`Lock` and `Unlock` around every access to the map. One line each, and the whole class
of bug is gone.

## Wrap it in a type

Better than remembering to lock at each call site:

```go main.go
package main

import (
	"fmt"
	"sync"
)

type SafeCounter struct {
	mu     sync.Mutex
	counts map[string]int
}

func NewSafeCounter() *SafeCounter {
	return &SafeCounter{counts: map[string]int{}}
}

func (c *SafeCounter) Add(key string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.counts[key]++
}

func (c *SafeCounter) Get(key string) int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.counts[key]
}

func main() {
	c := NewSafeCounter()

	var wg sync.WaitGroup
	for range 50 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			c.Add("hits")
		}()
	}
	wg.Wait()

	fmt.Println(c.Get("hits"))
}
```

```output
50
```

The mutex and the map live together, and no caller can reach the map without going
through a method that locks. This is the shape to copy.

Note the receiver is `*SafeCounter`, not `SafeCounter` — **a `sync.Mutex` must never be
copied**, and a value receiver would copy it on every call. `go vet` reports that one.

## Reads are safe; one write spoils them

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	data := map[string]int{"a": 1, "b": 2}

	var wg sync.WaitGroup
	total := make([]int, 10)

	for i := range 10 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			total[i] = data["a"] + data["b"]
		}()
	}

	wg.Wait()
	fmt.Println(total)
}
```

```output
[3 3 3 3 3 3 3 3 3 3]
```

Ten goroutines reading one map at once, with no mutex and no error. **Concurrent reads
are safe** as long as nothing writes.

Add a single writing goroutine and all of it becomes unsafe — including the reads,
which may observe a map mid-resize.

## Use the race detector

```bash
go run -race main.go
go test -race ./...
```

The `concurrent map writes` detector is **best-effort**: it catches many cases, not
all, and a test that passes proves nothing. The race detector is reliable, and it
reports which two goroutines touched the memory and where.

| Tool | Catches | Reliability |
|---|---|---|
| `fatal error: concurrent map writes` | map writes only | best-effort |
| `go run -race` | any shared-memory race | reliable, ~10× slower |
| `go vet` | copied mutexes, not races | compile time |

## When sync.Map is the answer

Rarely. `sync.Map` is tuned for two patterns: keys written once and read many times,
and goroutines working on disjoint sets of keys. Outside those it is **slower** than a
plain map with a mutex, and it loses the type safety — everything goes in and out as
`any`.

Start with a mutex. Move to `sync.Map` only with a measurement that says to.
