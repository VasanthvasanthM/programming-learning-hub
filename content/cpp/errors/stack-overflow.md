---
title: "C++: stack overflow 0xC00000FD"
description: The three ways to exhaust the stack, why the default limit is one megabyte on Windows, and the recursion depth that is actually safe.
kind: error
track: cpp
slug: stack-overflow
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: The program used more stack than the thread has. Nearly always it is recursion with a base case that is never reached; the other causes are a very large local array and a recursion depth that scales with your data size.
related:
  - segmentation-fault
  - vector-out-of-range
  - terminate-called
faq:
  - question: How much stack is there?
    answer: One megabyte per thread by default on Windows and eight on most Linux systems. It is a link-time setting, not something the program chooses at run time.
  - question: How deep can recursion go?
    answer: Tens of thousands of frames for a small function. Depth that scales with the logarithm of your data is fine; depth that scales with the data size is not.
  - question: Does the stack grow automatically?
    answer: No. The limit is fixed when the thread is created. A vector grows on the heap; a local array does not grow at all.
  - question: Can I catch a stack overflow?
    answer: Not portably, and you should not try. The handler would itself need stack. Fix the recursion instead.
  - question: Why does it work in a release build and not in debug?
    answer: Because -O2 can turn a tail call into a jump that reuses the frame, and inlining removes frames entirely. That is an optimisation, not a guarantee.
---

A stack overflow kills the process with no message, exactly like an access
violation, and with its own status.

```text
[exit status 0xC00000FD]
```

On Linux it arrives as `SIGSEGV` instead, because the thread ran off the end of
its stack guard page.

## Cause 1 · a base case that is never reached

```cpp main.cpp
#include <iostream>

int countDown(int n, int remaining) {
    if (n == 1) {
        return 1;
    }
    if (remaining == 0) {
        return 0;
    }
    return countDown(n - 2, remaining - 1);
}

int main() {
    std::cout << countDown(7, 10) << '\n';
    std::cout << countDown(6, 10) << '\n';
}
```

```output
1
0
```

From 7 the sequence reaches 1 and stops. From 6 it goes 6, 4, 2, 0, −2 and never
equals 1.

The `remaining` counter is here only so the page can show the difference without
dying. Remove it and the second call exhausts the stack.

A base case must be **reachable from every input**, not merely present.
`if (n <= 1)` would have caught both.

## Cause 2 · no base case at all

```cpp main.cpp
#include <iostream>

int depth(int n) {
    if (n == 0) {
        return 0;
    }
    return 1 + depth(n - 1);
}

int main() {
    std::cout << depth(1000) << '\n';
    std::cout << depth(10000) << '\n';
}
```

```output
1000
10000
```

Ten thousand frames is fine for a function this small. The limit is the thread's
stack divided by the frame size.

It is not far away, though. On this build — GCC on Windows, one megabyte of
stack, no optimisation — `depth(50000)` already dies with `0xC00000FD`, so the
ceiling for this tiny function lies somewhere between the two. A function with
more locals reaches it sooner.

That is why no page here publishes a safe maximum: it depends on the stack size,
the frame size and the optimisation level, and the only honest number is the one
you measure on your own build.

## Cause 3 · recursion over your data

```cpp main.cpp
#include <iostream>
#include <vector>

int sumRecursive(const std::vector<int>& values, std::size_t index) {
    if (index == values.size()) {
        return 0;
    }
    return values[index] + sumRecursive(values, index + 1);
}

int sumLoop(const std::vector<int>& values) {
    int total = 0;
    for (int value : values) {
        total += value;
    }
    return total;
}

int main() {
    std::vector<int> values(1000, 1);

    std::cout << sumRecursive(values, 0) << '\n';
    std::cout << sumLoop(values) << '\n';
}
```

```output
1000
1000
```

Both give the same answer. One of them uses a thousand stack frames to do it, and
would use a million for a million elements.

That is the rule worth keeping: **depth proportional to the data size is a loop
waiting to be written.** Recursion is for trees and divide-and-conquer, where
the depth is the logarithm of the size or the height of a structure.

## Cause 4 · a large local array

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    int small[1000] = {};
    std::cout << sizeof(small) << " bytes on the stack\n";

    std::vector<int> large(1000000);
    std::cout << large.size() * sizeof(int) << " bytes on the heap\n";

    std::cout << "int huge[1000000] would be 4 MB on a 1 MB stack\n";
}
```

```output
4000 bytes on the stack
4000000 bytes on the heap
int huge[1000000] would be 4 MB on a 1 MB stack
```

A local array lives in the stack frame. Four megabytes of it does not fit in a
one-megabyte stack, and the crash happens on **entry** to the function, before a
single line of it runs.

A `std::vector` of the same size allocates on the heap and is limited only by
memory. For anything larger than a few kilobytes, that is the answer.

## How to fix it, in 20 seconds

1. Find the recursive function. There almost always is one.
2. Check the base case is reachable from every input, including the ones either
   side of it.
3. Check the depth does not scale with your data size. If it does, write a loop.
4. Look for a large local array and make it a `std::vector`.
5. If it only overflows in a debug build, the release build was reusing frames
   through tail-call optimisation — which is not a guarantee you can rely on.
