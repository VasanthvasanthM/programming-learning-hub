---
title: Goroutine vs thread
description: Why a Go program can run a million goroutines and not a million threads — stack size, who does the scheduling, and what that costs you.
kind: concept
track: go
slug: goroutine-vs-thread
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: A goroutine starts at about 2 KB of stack that grows on demand and is scheduled by the Go runtime, while an operating-system thread reserves megabytes and is scheduled by the kernel. Many goroutines run on a few threads, which is why hundreds of thousands are affordable.
related:
  - goroutines
  - channels
faq:
  - question: How many goroutines can I actually run?
    answer: Hundreds of thousands comfortably, limited by memory rather than by a fixed count. A million is possible at around 2 GB if each one does little. A million threads is not possible on any ordinary machine.
  - question: How many threads does Go use?
    answer: By default as many as there are processor cores, set by GOMAXPROCS, plus extra threads temporarily when goroutines make blocking system calls.
  - question: Does a goroutine run in parallel or just concurrently?
    answer: Both are possible. With GOMAXPROCS above 1 and more than one core, goroutines genuinely run at the same time. Concurrency is the structure; parallelism is whether the hardware overlaps it.
  - question: Can I stop a goroutine from outside?
    answer: No. There is no kill or terminate. A goroutine must agree to stop by reading a closed channel or checking a context, and one that never does is a leak.
---

A goroutine is not a thread. The difference is in three places, and each one explains
part of why Go is built this way.

| | OS thread | Goroutine |
|---|---|---|
| Initial stack | 1–8 MB reserved | ~2 KB, grows on demand |
| Created by | a kernel system call | the runtime, in user space |
| Scheduled by | the kernel | the Go runtime |
| Switching cost | a kernel context switch | a few register saves |
| Practical limit | thousands | hundreds of thousands |
| Identity | has a thread ID | **no id at all** |

## The size difference, measured

```go main.go
package main

import (
	"fmt"
	"runtime"
	"sync"
)

func main() {
	var before, after runtime.MemStats

	runtime.GC()
	runtime.ReadMemStats(&before)

	const n = 10000
	var wg sync.WaitGroup
	block := make(chan struct{})

	for range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-block
		}()
	}

	runtime.ReadMemStats(&after)

	perGoroutine := (after.HeapAlloc - before.HeapAlloc) / n
	fmt.Println("goroutines alive:", runtime.NumGoroutine() > n)
	fmt.Println("roughly bytes each, under 10 KB:", perGoroutine < 10000)

	close(block)
	wg.Wait()
}
```

```output
goroutines alive: true
roughly bytes each, under 10 KB: true
```

Ten thousand goroutines, each blocked on a channel, and the per-goroutine cost is a
few kilobytes.

:::tip
The example asserts a **bound** rather than printing the measured number. Memory
figures vary between runs and between Go versions, so a page claiming "2048 bytes
each" would go stale on an upgrade rather than on a mistake.
:::

Ten thousand OS threads at 1 MB of reserved stack each would be 10 GB of address
space.

## Many goroutines, few threads

```go main.go
package main

import (
	"fmt"
	"runtime"
)

func main() {
	fmt.Println("GOMAXPROCS equals NumCPU by default:", runtime.GOMAXPROCS(0) == runtime.NumCPU())
	fmt.Println("at least one processor:", runtime.NumCPU() >= 1)
	fmt.Println("goroutines at startup:", runtime.NumGoroutine())
}
```

```output
GOMAXPROCS equals NumCPU by default: true
at least one processor: true
goroutines at startup: 1
```

`GOMAXPROCS` is how many goroutines may run Go code **simultaneously**, and it
defaults to the core count. Again the page asserts relationships rather than numbers,
because the core count is a property of the machine, not of Go.

The runtime multiplexes goroutines onto those threads. When one blocks on a channel or
a system call, the thread picks up another instead of sitting idle — which is the
whole trick.

## What it costs you

Three things you give up compared with threads.

**No goroutine id.** There is deliberately no way to ask which goroutine you are in,
because it would invite goroutine-local storage, which the Go team considers a mistake.
Pass a `context.Context` instead.

**No way to kill one.** You can only ask:

```go main.go
package main

import (
	"context"
	"fmt"
	"sync"
	"time"
)

func worker(ctx context.Context, wg *sync.WaitGroup, out chan<- string) {
	defer wg.Done()

	select {
	case <-ctx.Done():
		out <- "stopped because: " + ctx.Err().Error()
	case <-time.After(time.Hour):
		out <- "finished work"
	}
}

func main() {
	ctx, cancel := context.WithCancel(context.Background())

	var wg sync.WaitGroup
	out := make(chan string, 1)

	wg.Add(1)
	go worker(ctx, &wg, out)

	cancel()
	wg.Wait()
	close(out)

	fmt.Println(<-out)
}
```

```output
stopped because: context canceled
```

The worker would have waited an hour. `cancel()` closed the context's channel, the
`select` took that branch, and the goroutine returned of its own accord.

Note the American spelling in `context canceled` — that is the standard library's own
message, quoted exactly.

**A leak is silent.** A goroutine blocked for ever keeps its stack alive, and the
deadlock detector only fires when *every* goroutine is asleep. Watch
`runtime.NumGoroutine()` trending upwards.

## When a thread is still involved

A goroutine making a **blocking system call** — reading a file, a DNS lookup — occupies
its thread for the duration, so the runtime spins up another thread to keep the other
goroutines running. This is invisible and is why a Go process can show more OS threads
than you have cores.

`runtime.LockOSThread` pins a goroutine to one thread, needed only for C libraries
with thread-local state, such as some graphics APIs.

## The summary

Goroutines are cheap because they are **not** threads: small growable stacks,
user-space scheduling, and no kernel involvement to create one. That is what makes
"one goroutine per request" a normal design rather than a reckless one.

The price is that they are cooperative. Nothing can force one to stop, so every
long-running goroutine needs a way to be told.
