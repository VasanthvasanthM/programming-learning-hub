---
title: "Go panic: send on closed channel"
description: Why closing a channel is the sender's job, what happens on a double close, and the patterns that stop two goroutines racing to close one.
kind: error
track: go
slug: send-on-closed-channel
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Something sent on a channel after it was closed. Closing is the sending side's job and must happen once, after the last send — so a receiver closing it, or two senders both closing it, is what produces this.
related:
  - deadlock
  - nil-pointer-dereference
faq:
  - question: Who is allowed to close a channel?
    answer: The sender, and only when no more sends will happen. A receiver closing it can crash a sender that is still working, which is this panic.
  - question: What happens if I close an already-closed channel?
    answer: A panic, close of closed channel. There is no safe way to ask whether a channel is closed, which is why the design has to make a double close impossible.
  - question: How do several senders close one channel safely?
    answer: They do not. Use a sync.WaitGroup to wait for every sender to finish, then close once from the coordinating goroutine.
  - question: Do I have to close every channel?
    answer: No. Close it only when receivers need to know the stream ended — typically because they range over it. An unclosed channel is garbage collected like anything else.
---

```go main.go
package main

func main() {
	ch := make(chan int, 1)
	close(ch)
	ch <- 1
}
```

```output
panic: send on closed channel

goroutine 1 [running]:
main.main()
	./main.go:6
exit status 2
```

Note the channel had a free buffer slot. Room is irrelevant — a closed channel accepts
nothing at all.

## What a closed channel allows

```go main.go
package main

import "fmt"

func main() {
	ch := make(chan int, 3)
	ch <- 1
	ch <- 2
	close(ch)

	fmt.Println(<-ch)
	fmt.Println(<-ch)

	v, ok := <-ch
	fmt.Println(v, ok)

	for range ch {
		fmt.Println("never reached")
	}
	fmt.Println("range over a closed, drained channel ends immediately")
}
```

```output
1
2
0 false
range over a closed, drained channel ends immediately
```

| Operation on a closed channel | Result |
|---|---|
| Receive, values remaining | the next value |
| Receive, drained | zero value, `ok == false` |
| `range` | drains, then ends |
| **Send** | **panic** |
| **`close` again** | **panic** |

So closing stops sending, not receiving. Buffered values survive it.

## Cause 1 · the receiver closed it

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	jobs := make(chan int, 5)
	var wg sync.WaitGroup

	wg.Add(1)
	go func() {
		defer wg.Done()
		for i := 1; i <= 3; i++ {
			jobs <- i
		}
		close(jobs)
	}()

	wg.Wait()

	for j := range jobs {
		fmt.Println("job", j)
	}
}
```

```output
job 1
job 2
job 3
```

The **sender** closes, as its last act. Had the receiving loop closed `jobs` instead,
any send still in flight would panic.

:::warning
A receiver has no way to know whether the sender has finished. Closing from the
receiving side is a race by construction, even when it appears to work.
:::

## Cause 2 · several senders, each closing

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	results := make(chan int, 10)

	var wg sync.WaitGroup
	for i := 1; i <= 3; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results <- i * i
		}()
	}

	go func() {
		wg.Wait()
		close(results)
	}()

	total := 0
	for r := range results {
		total += r
	}
	fmt.Println("sum:", total)
}
```

```output
sum: 14
```

This is the pattern to memorise. Three senders, and **none of them closes**. A fourth
goroutine waits for all of them and closes once.

Had each sender called `close(results)` when it finished, the first would succeed and
the others would panic with `close of closed channel`.

Note the output is a **sum**, not the individual values — the senders finish in an
unpredictable order, so only an order-independent result can be printed.

## There is no "is it closed" check

```go main.go
package main

import "fmt"

func main() {
	ch := make(chan int, 1)
	close(ch)

	_, ok := <-ch
	fmt.Println("drained and closed:", !ok)
}
```

```output
drained and closed: true
```

The two-value receive is the only thing resembling a check, and it **consumes a
value** — so it tells you about the past, not about whether a future send is safe.

There is deliberately no `IsClosed(ch)`. Any answer it gave could be stale by the next
line, so the language does not pretend otherwise. The design has to make the double
close impossible instead.

## Signalling with a closed channel

One legitimate use of closing is as a broadcast, because **every** receiver is
released:

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	done := make(chan struct{})
	var wg sync.WaitGroup

	for i := range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-done
			_ = i
		}()
	}

	close(done)
	wg.Wait()

	fmt.Println("all three woke up from one close")
}
```

```output
all three woke up from one close
```

Nothing is ever sent on `done`. Closing it unblocks all three receivers at once,
which a send could not do — a send goes to exactly one receiver.

That is why `chan struct{}` closed as a signal is the idiomatic "stop now", and why
`context.Context` is built on the same mechanism.
