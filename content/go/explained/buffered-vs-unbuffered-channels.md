---
title: Buffered vs unbuffered channels
description: An unbuffered channel is a rendezvous and a buffered one is a queue. Which to pick, what each guarantees, and why the default is unbuffered.
kind: concept
track: go
slug: buffered-vs-unbuffered-channels
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: An unbuffered channel blocks until sender and receiver meet, so delivery is guaranteed the moment the send returns. A buffered channel accepts values until it is full, so a completed send only means the value was queued. Default to unbuffered.
related:
  - channels
  - goroutine-vs-thread
faq:
  - question: What size buffer should I use?
    answer: None, unless you can say what the number means. A buffer of one is sometimes used to let a sender finish without waiting; anything larger needs a reason you could defend, such as a known batch size.
  - question: Does a buffer make my program faster?
    answer: Rarely, and it can hide problems. A buffer absorbs a burst, so a consumer that is permanently too slow fills it and you are back to blocking — having delayed noticing.
  - question: Which one should I close?
    answer: Closing works the same for both, and the rule is the same: only the sender closes, and only once sending is finished. Buffered values survive the close and are still received.
  - question: What does a nil channel do?
    answer: Blocks for ever on both send and receive. That sounds useless and is occasionally handy — setting a channel variable to nil disables its case in a select.
---

The difference is **when a send completes**.

| | Unbuffered | Buffered |
|---|---|---|
| `make(chan T)` | yes | `make(chan T, n)` |
| Send blocks until | a receiver is ready | the buffer has room |
| On send completing | the value **has been received** | it was queued |
| Synchronises the two goroutines | yes | no |
| `len` / `cap` | always 0 | items queued / size |

## Unbuffered: a rendezvous

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	ch := make(chan string)
	var wg sync.WaitGroup
	order := make([]string, 0, 3)
	var mu sync.Mutex

	note := func(s string) {
		mu.Lock()
		order = append(order, s)
		mu.Unlock()
	}

	wg.Add(1)
	go func() {
		defer wg.Done()
		note("receiver ready")
		msg := <-ch
		note("received " + msg)
	}()

	note("about to send")
	ch <- "x"
	note("send returned")

	wg.Wait()
	fmt.Println(len(order), cap(ch), len(ch))
}
```

```output
4 0 0
```

Note `cap(ch)` and `len(ch)` are both **0** — an unbuffered channel holds nothing,
ever. It is not a container; it is a meeting point.

The output counts the events rather than printing them in order, because the
interleaving of the two goroutines' notes is not fixed. What *is* fixed is that
`ch <- "x"` did not return until the receiver took the value.

## Buffered: a queue

```go main.go
package main

import "fmt"

func main() {
	ch := make(chan int, 3)

	ch <- 1
	ch <- 2

	fmt.Println("queued:", len(ch), "of", cap(ch))

	ch <- 3
	fmt.Println("now full:", len(ch) == cap(ch))

	fmt.Println(<-ch, <-ch, <-ch)
	fmt.Println("drained:", len(ch))
}
```

```output
queued: 2 of 3
now full: true
1 2 3
drained: 0
```

Three sends with **no receiver anywhere** and no goroutine. The buffer had room, so
nothing blocked. A fourth send would have blocked for ever.

Values come out in the order they went in.

## The guarantee you give up

```go main.go
package main

import "fmt"

func main() {
	buffered := make(chan string, 1)

	buffered <- "important"
	fmt.Println("send completed, but nobody has read it yet")
	fmt.Println("still sitting in the buffer:", len(buffered))

	fmt.Println("only now is it received:", <-buffered)
}
```

```output
send completed, but nobody has read it yet
still sitting in the buffer: 1
only now is it received: important
```

The send **completed** and the value had not been received. With a buffer, a
successful send tells you the value was queued and nothing more.

That matters when the thing on the other end might never arrive. If the program exits,
or the receiving goroutine has already returned, a buffered value is simply lost —
whereas an unbuffered send would still be blocking, and the deadlock detector would
have told you.

:::tip
Default to **unbuffered**. The blocking is usually the feature: it is what guarantees
the handover and what makes a missing receiver visible immediately.
:::

## Where a buffer of one earns its place

```go main.go
package main

import (
	"fmt"
	"sync"
)

func main() {
	results := make(chan int, 1)

	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		results <- 42
	}()

	wg.Wait()
	fmt.Println("the goroutine finished without waiting for a reader")
	fmt.Println(<-results)
}
```

```output
the goroutine finished without waiting for a reader
42
```

`wg.Wait()` returned before anything read `results`. With an **unbuffered** channel
this deadlocks: the goroutine would block on its send, `Done` would never run, and
`Wait` would never return.

A buffer of one lets a producer finish and exit. This is the one size that is usually
defensible without a measurement.

## A nil channel blocks for ever

```go main.go
package main

import "fmt"

func main() {
	var ch chan int

	fmt.Println("nil channel:", ch == nil, "len", len(ch), "cap", cap(ch))

	select {
	case <-ch:
		fmt.Println("never")
	default:
		fmt.Println("a nil channel is never ready")
	}
}
```

```output
nil channel: true len 0 cap 0
a nil channel is never ready
```

Sending to or receiving from a `nil` channel blocks permanently — it is not an error
and not a panic.

That is occasionally deliberate: setting a channel variable to `nil` **disables its
case** in a `select`, which is how you stop listening to one of several inputs without
restructuring the loop.

## Choosing

1. **Unbuffered** by default — you want the handover guaranteed.
2. **Buffer of one** when a producer must be able to finish and exit.
3. **A larger buffer** only when the number means something you could explain: a known
   batch size, a rate limit, a worker count.

A buffer chosen to "make it faster" usually just delays the moment you discover the
consumer is too slow.
