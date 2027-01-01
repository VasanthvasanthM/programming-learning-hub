---
title: "Go: all goroutines are asleep - deadlock!"
description: What the runtime detector actually proves, the four ways to reach it with channels and WaitGroups, and the leak it cannot see.
kind: error
track: go
slug: deadlock
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Every goroutine is blocked, so nothing can ever wake anything else. Usually a channel send with no receiver, a range over a channel nobody closed, or a WaitGroup counter that never reaches zero. The bracketed state after each goroutine names the operation that blocked.
related:
  - send-on-closed-channel
  - nil-map-assignment
  - concurrent-map-writes
faq:
  - question: Does this mean my program has a bug in the channel itself?
    answer: No, it means something is waiting for an event that cannot happen. The detector only reports it; the cause is always a send, receive or Wait with nothing on the other side.
  - question: Why does the program die rather than hang?
    answer: Because the runtime knows how many goroutines exist and how many are parked. When those numbers match, no goroutine can wake another, so it is provably stuck and reporting it is more useful than hanging.
  - question: Why did my real program hang instead of printing this?
    answer: Because the detector only fires when EVERY goroutine is asleep. One goroutine still working — an HTTP server, a ticker — hides any number of blocked ones, which is the usual production leak.
  - question: What does chan send in the output mean?
    answer: It is the goroutine's state: the operation it was blocked on. chan send, chan receive, select and semacquire for a WaitGroup or mutex each name a different cause.
---

```go main.go
package main

func main() {
	ch := make(chan int)
	ch <- 1
}
```

```output
fatal error: all goroutines are asleep - deadlock!

goroutine 1 [chan send]:
main.main()
	./main.go:5
exit status 2
```

Two things to read. **`fatal error`**, not `panic` — this cannot be recovered. And
**`[chan send]`**, which names exactly the operation that blocked.

## Cause 1 · an unbuffered send with no receiver

Above. An unbuffered channel hands the value directly to a receiver, so the send
blocks until one exists. In `main`, with no other goroutine, none ever will.

Two fixes, and they are not equivalent:

```go main.go
package main

import "fmt"

func main() {
	ch := make(chan int)

	go func() { ch <- 1 }()
	fmt.Println("received:", <-ch)

	buffered := make(chan int, 1)
	buffered <- 2
	fmt.Println("buffered:", <-buffered)
}
```

```output
received: 1
buffered: 2
```

The first keeps the synchronisation and moves the send to its own goroutine. The
second removes the synchronisation by giving the channel room. Prefer the first
unless you wanted a queue.

## Cause 2 · ranging a channel nobody closed

```go main.go
package main

import "fmt"

func main() {
	ch := make(chan int, 3)

	for i := 1; i <= 3; i++ {
		ch <- i
	}
	close(ch)

	for v := range ch {
		fmt.Println(v)
	}
	fmt.Println("done")
}
```

```output
1
2
3
done
```

That works **because of the `close`**. Remove it and the `range` drains the three
values, then waits for a fourth that never comes — `[chan receive]`.

:::warning
`range` over a channel ends only when the channel is **closed**. Draining it is not
enough. Only the sending side should close it.
:::

## Cause 3 · a WaitGroup counter that never reaches zero

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup

	for range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
		}()
	}

	wg.Wait()
	fmt.Println("all finished")
}
```

```output
all finished
```

This is correct. The two ways to break it:

- **`wg.Add(2)` with one goroutine** — one `Done` short, so `Wait` blocks forever and
  you get `[semacquire]`.
- **A goroutine that returns without calling `Done`** — which is why `defer wg.Done()`
  belongs on the first line, so it runs even on a panic.

| State in the dump | Blocked on |
|---|---|
| `[chan send]` | sending to a channel |
| `[chan receive]` | receiving, or ranging |
| `[select]` | a select with no ready case |
| `[semacquire]` | `WaitGroup.Wait`, or a mutex |
| `[sleep]` | `time.Sleep` |

## Cause 4 · a mutex locked twice

```go main.go
package main

import (
	"fmt"
	"sync"
)

type counter struct {
	mu sync.Mutex
	n  int
}

func (c *counter) Add() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.n++
}

func (c *counter) AddTwice() {
	c.Add()
	c.Add()
}

func main() {
	c := &counter{}
	c.AddTwice()
	fmt.Println(c.n)
}
```

```output
2
```

That works because `Add` releases the lock before returning. Had `AddTwice` taken the
lock itself and then called `Add`, it would deadlock — **`sync.Mutex` is not
reentrant**, so the same goroutine locking twice blocks on itself for ever.

The usual fix is an unexported method that assumes the lock is already held:

```
func (c *counter) addLocked() { c.n++ }    // caller holds the lock
```

## What the detector cannot see

```go main.go
package main

import (
	"fmt"
	"time"
)

func main() {
	leaked := make(chan int)

	go func() {
		<-leaked
		fmt.Println("this never runs")
	}()

	time.Sleep(10 * time.Millisecond)
	fmt.Println("main carried on; the goroutine is still blocked")
}
```

```output
main carried on; the goroutine is still blocked
```

No deadlock was reported, and one goroutine is permanently blocked.

The detector fires only when **every** goroutine is asleep. Here `main` was awake, so
the leak is invisible — and in a server, where something is always running, it is
invisible for ever. That goroutine's memory is never reclaimed.

This is the version that reaches production. Find it with `runtime.NumGoroutine()`
trending upwards, or by giving every goroutine a `context.Context` it can be
cancelled by.
