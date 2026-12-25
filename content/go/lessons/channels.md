---
title: Channels in Go
description: Sending values between goroutines, the difference a buffer makes, closing a channel properly, and the deadlocks that catch everyone.
kind: lesson
track: go
block: G · Real code
order: 44
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A channel passes values between goroutines. An unbuffered channel blocks until both sides are ready, which synchronises them. Close it when no more values are coming, and only ever close it from the sending side.
faq:
  - question: Buffered or unbuffered?
    answer: Unbuffered by default, because the blocking is usually the point — it guarantees the receiver has the value. Add a buffer only when you have measured a reason.
  - question: Who closes a channel?
    answer: The sender, always. Closing tells receivers no more values are coming, and a send on a closed channel panics — so a receiver closing it can crash the sender.
  - question: Do I have to close every channel?
    answer: No. Close it only when receivers need to know the stream has ended, typically because they range over it. An unclosed channel is garbage collected like anything else.
  - question: What does reading from a closed channel give me?
    answer: The zero value, immediately, for ever. Use the two-value form v, ok := <-ch to tell a real zero from a closed channel.
---

A channel carries values from one goroutine to another.

:::syntax
```go
ch := make(chan int)        // unbuffered
ch := make(chan int, 3)     // buffered, holds 3
ch <- 42                    // send
v := <-ch                   // receive
v, ok := <-ch               // ok is false if closed and drained
close(ch)                   // no more values coming
for v := range ch { … }     // until closed
```
:::

## Sending and receiving

```go main.go
package main

import "fmt"

func main() {
	ch := make(chan string)

	go func() {
		ch <- "from the goroutine"
	}()

	message := <-ch
	fmt.Println(message)
}
```

```output
from the goroutine
```

No `WaitGroup` needed. The receive on `<-ch` blocks until a value arrives, so the
channel did the waiting.

This is the point of an unbuffered channel: **the send and the receive happen
together.** The sender blocks until someone receives, and the receiver blocks until
someone sends.

## Buffers change the blocking

```go main.go
package main

import "fmt"

func main() {
	ch := make(chan int, 3)

	ch <- 1
	ch <- 2
	ch <- 3

	fmt.Println(len(ch), cap(ch))

	fmt.Println(<-ch, <-ch, <-ch)
}
```

```output
3 3
1 2 3
```

Three sends with no receiver and no goroutine, because the buffer had room. A fourth
send would block forever.

Values come out in the order they went in, so a buffered channel is a queue with a
fixed size.

| | Unbuffered | Buffered |
|---|---|---|
| Send blocks until | a receiver is ready | the buffer has room |
| Guarantees delivery | yes | no, only queued |
| Use when | you want synchronisation | you want to decouple, having measured why |

## Closing, and ranging

```go main.go
package main

import "fmt"

func main() {
	jobs := make(chan int, 5)

	for i := 1; i <= 3; i++ {
		jobs <- i
	}
	close(jobs)

	for j := range jobs {
		fmt.Println("job", j)
	}

	v, ok := <-jobs
	fmt.Println(v, ok)
}
```

```output
job 1
job 2
job 3
0 false
```

`close` says no more values are coming. `range` then reads until the channel is
drained and stops — without `close` it would block for ever, waiting for a fourth job.

The last two lines show what a drained closed channel gives you: **the zero value and
`false`**. That is why `v, ok := <-ch` exists — `0` alone cannot be told apart from a
real zero that was sent.

:::warning
Only the **sender** closes a channel. Sending on a closed channel panics with `send on
closed channel`, and closing an already-closed channel panics too.
:::

## A worker pipeline

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	jobs := make(chan int, 10)
	results := make(chan int, 10)

	var wg sync.WaitGroup

	for range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := range jobs {
				results <- j * j
			}
		}()
	}

	for i := 1; i <= 5; i++ {
		jobs <- i
	}
	close(jobs)

	wg.Wait()
	close(results)

	total := 0
	for r := range results {
		total += r
	}
	fmt.Println("sum of squares:", total)
}
```

```output
sum of squares: 55
```

Three workers share one `jobs` channel, and each takes the next available job. The
shape is worth memorising:

1. Send all the work, then `close(jobs)` so the workers' `range` loops end.
2. `wg.Wait()` for the workers to finish.
3. `close(results)` **after** they are done, so the final `range` ends.

Note what is printed: a **sum**, not the individual results. The workers finish in an
unpredictable order, so the sum is order-independent and the list would not be.

## The deadlocks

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

An unbuffered send with nobody receiving. `main` blocks, there is no other goroutine
to unblock it, and Go notices that **every** goroutine is asleep and kills the
program.

The message is unusually helpful: `[chan send]` tells you which operation blocked.

Two more ways to reach it:

- Receiving from an empty channel nothing will ever send to.
- Ranging over a channel that is never closed.

All three are the same mistake: waiting for something that cannot happen.

## Why it works

A channel is a queue with a lock and two lists of waiting goroutines — one of senders,
one of receivers. A send either hands the value straight to a waiting receiver, puts
it in the buffer, or parks the sender until one of those becomes possible.

That is why an unbuffered channel synchronises. There is no buffer, so a send cannot
complete until a receiver is parked waiting for it, and both resume together. The
channel is not just moving data; it is a rendezvous.

It also explains the deadlock detector. The runtime knows exactly how many goroutines
exist and how many are parked. When those numbers match, no goroutine can ever be
woken by another, and it is provably stuck — so it reports that rather than hanging
silently. The detector only fires when **all** goroutines are asleep; a leaked
goroutine blocked while `main` keeps working is invisible, and that is the common
production leak.

The guidance Go's own documentation gives is worth repeating, because beginners reach
for channels for everything: **use channels to pass ownership of data, and a mutex to
protect shared state.** A counter does not want a channel. A stream of jobs does.

:::keypoints
- Unbuffered channels synchronise sender and receiver; buffered ones decouple them.
- `close` is for telling receivers the stream ended — only the sender closes.
- A drained closed channel yields the zero value and `ok == false`.
- `range` over a channel needs it closed, or it blocks forever.
- Channels pass data; mutexes protect state. Do not swap them.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Sending with no receiver | `all goroutines are asleep - deadlock!` | Receive in another goroutine, or buffer |
| Ranging a channel that is never closed | Blocks forever | `close` it when sending is done |
| Closing from the receiving side | The sender panics | Close in the sender |
| Sending on a closed channel | `send on closed channel` panic | Only close when sending is finished |
| Using a channel as a counter | Slower and harder than needed | `sync.Mutex` |

## Practice

```go main.go
package main

import "fmt"

func main() {
	ch := make(chan int, 2)
	ch <- 1
	ch <- 2
	close(ch)

	for v := range ch {
		fmt.Println(v)
	}
	fmt.Println("done")
}
```

<details><summary>Can you read from a channel after closing it?</summary>

Yes. It prints `1`, `2`, `done`. Closing stops further **sends**, not reads — the
buffered values are still there and `range` drains them before ending.

This is why the worker pipeline closes `jobs` before the workers have read it: close
means "no more coming", not "discard what is queued".

</details>

```go main.go
package main

import "fmt"

func main() {
	ch := make(chan int)

	go func() {
		for i := range 3 {
			ch <- i
		}
	}()

	for v := range ch {
		fmt.Println(v)
	}
}
```

<details><summary>What goes wrong, given the goroutine does send three values?</summary>

It prints `0`, `1`, `2` and then deadlocks with
`all goroutines are asleep - deadlock!`.

The goroutine finished and never called `close(ch)`, so the `range` in `main` waits
for a fourth value that will never come. Adding `close(ch)` after the loop inside the
goroutine fixes it.

A `range` over a channel ends only on `close`. Nothing else will stop it.

</details>
