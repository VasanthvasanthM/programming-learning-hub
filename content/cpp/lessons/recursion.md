---
title: C++ recursion
description: The base case is the whole job, why the naive Fibonacci is unusable at n=50, and what actually happens when the recursion is too deep.
kind: lesson
track: cpp
block: D · Functions
order: 29
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A recursive function calls itself on a smaller problem and stops at a base case. Write the base case first; without one, or with one the recursion never reaches, the program exhausts the stack and is killed.
faq:
  - question: What is a base case?
    answer: The input the function answers directly, without calling itself. Every recursive path must reach one, or the recursion never ends.
  - question: What happens if the recursion is too deep?
    answer: The stack runs out and the operating system kills the program. On Windows that is a stack overflow exception, and nothing is printed.
  - question: Is recursion slower than a loop?
    answer: Usually, because each call costs a stack frame. The difference rarely matters; the exception is a recursive function that recomputes the same sub-problem repeatedly.
  - question: Does C++ optimise tail calls?
    answer: GCC and Clang often do at -O2, but the standard does not require it. Never rely on it for correctness — if the depth could be large, write a loop.
  - question: When is recursion the right choice?
    answer: When the data is recursive — trees, directories, nested structures, divide and conquer. For a flat sequence, a loop is simpler to read and to debug.
---

A recursive function calls itself on a smaller problem, and stops at a base
case.

```cpp main.cpp
#include <iostream>

long long factorial(int n) {
    if (n <= 1) {
        return 1;
    }
    return n * factorial(n - 1);
}

int main() {
    std::cout << factorial(5) << '\n';
    std::cout << factorial(1) << '\n';
    std::cout << factorial(0) << '\n';
    std::cout << factorial(20) << '\n';
}
```

```output
120
1
1
2432902008176640000
```

`if (n <= 1) return 1;` is the base case, and it is written **first**. Get into
that habit: a recursive function that starts with its recursive call is a
recursive function with a missing base case.

`factorial(20)` is the largest that fits in a 64-bit signed integer. At 21 it
overflows silently, which is a property of the arithmetic rather than of the
recursion.

## How it unwinds

```cpp main.cpp
#include <iostream>
#include <string>

int sumTo(int n, const std::string& indent = "") {
    std::cout << indent << "sumTo(" << n << ")\n";

    if (n == 0) {
        std::cout << indent << "base case, returning 0\n";
        return 0;
    }

    int rest = sumTo(n - 1, indent + "  ");
    std::cout << indent << "returning " << n << " + " << rest << '\n';
    return n + rest;
}

int main() {
    std::cout << sumTo(3) << '\n';
}
```

```output
sumTo(3)
  sumTo(2)
    sumTo(1)
      sumTo(0)
      base case, returning 0
    returning 1 + 0
  returning 2 + 1
returning 3 + 3
6
```

Read it top to bottom. The calls go **down** to the base case, and the answers
come back **up**.

Each line of indentation is a stack frame holding its own `n`. That is the whole
mechanism, and printing the way in and the way out is the fastest way to
understand any recursion you did not write.

## The expensive mistake

```cpp main.cpp
#include <iostream>

long long calls = 0;

long long fib(int n) {
    ++calls;
    if (n <= 1) {
        return n;
    }
    return fib(n - 1) + fib(n - 2);
}

int main() {
    std::cout << fib(10) << " after " << calls << " calls\n";

    calls = 0;
    std::cout << fib(20) << " after " << calls << " calls\n";

    calls = 0;
    std::cout << fib(30) << " after " << calls << " calls\n";
}
```

```output
55 after 177 calls
6765 after 21891 calls
832040 after 2692537 calls
```

Each step of ten in `n` multiplies the work by about 120.

The reason is visible in the code: `fib(n - 1)` and `fib(n - 2)` both recompute
`fib(n - 3)`, and so on all the way down. `fib(50)` would need about 40 **billion**
calls, which is why that line is not in the example.

This is not a problem with recursion. It is a problem with solving the same
sub-problem repeatedly.

## Remembering the answers

```cpp main.cpp
#include <iostream>
#include <map>

long long calls = 0;

long long fib(int n, std::map<int, long long>& seen) {
    ++calls;
    if (n <= 1) {
        return n;
    }

    auto found = seen.find(n);
    if (found != seen.end()) {
        return found->second;
    }

    long long result = fib(n - 1, seen) + fib(n - 2, seen);
    seen[n] = result;
    return result;
}

int main() {
    std::map<int, long long> seen;

    std::cout << fib(30, seen) << " after " << calls << " calls\n";

    calls = 0;
    std::map<int, long long> seen50;
    std::cout << fib(50, seen50) << " after " << calls << " calls\n";
}
```

```output
832040 after 59 calls
12586269025 after 99 calls
```

Two and a half million calls become 59, and `fib(50)` is now instant.

Storing each answer the first time it is computed is called memoisation. The
recursion is unchanged — only the repeated work is gone.

For Fibonacci specifically a loop with two variables is simpler still. The
technique matters for problems where the recursive shape is the natural one.

## When it is the natural shape

```cpp main.cpp
#include <iostream>
#include <vector>

int binarySearch(const std::vector<int>& sorted, int target, int low, int high) {
    if (low > high) {
        return -1;
    }

    int middle = low + (high - low) / 2;

    if (sorted[middle] == target) {
        return middle;
    }
    if (sorted[middle] < target) {
        return binarySearch(sorted, target, middle + 1, high);
    }
    return binarySearch(sorted, target, low, middle - 1);
}

int main() {
    std::vector<int> sorted{1, 3, 5, 7, 9, 11};

    std::cout << binarySearch(sorted, 7, 0, sorted.size() - 1) << '\n';
    std::cout << binarySearch(sorted, 1, 0, sorted.size() - 1) << '\n';
    std::cout << binarySearch(sorted, 8, 0, sorted.size() - 1) << '\n';
}
```

```output
3
0
-1
```

Divide and conquer is where recursion earns its place: each call halves the
range, so the depth is about 20 for a million elements.

Note `low + (high - low) / 2` rather than `(low + high) / 2`. The second
overflows when both are large, and it was a real bug in the standard Java
library for nine years.

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

struct Node {
    std::string name;
    std::vector<Node> children;
};

void printTree(const Node& node, int depth = 0) {
    std::cout << std::string(depth * 2, ' ') << node.name << '\n';
    for (const Node& child : node.children) {
        printTree(child, depth + 1);
    }
}

int countNodes(const Node& node) {
    int total = 1;
    for (const Node& child : node.children) {
        total += countNodes(child);
    }
    return total;
}

int main() {
    Node tree{"root", {{"src", {{"main.cpp", {}}, {"util.cpp", {}}}}, {"docs", {}}}};

    printTree(tree);
    std::cout << countNodes(tree) << " nodes\n";
}
```

```output
root
  src
    main.cpp
    util.cpp
  docs
5 nodes
```

The data is recursive, so the function is. There is no loop that reads as
clearly as this, which is the honest test of whether recursion is the right
tool.

Note that neither function has an explicit base case. The loop over an empty
`children` vector simply does not run, which **is** the base case.

## Two functions calling each other

```cpp main.cpp
#include <iostream>

bool isOdd(int n);

bool isEven(int n) {
    if (n == 0) {
        return true;
    }
    return isOdd(n - 1);
}

bool isOdd(int n) {
    if (n == 0) {
        return false;
    }
    return isEven(n - 1);
}

int main() {
    std::cout << isEven(4) << ' ' << isOdd(4) << '\n';
    std::cout << isEven(7) << ' ' << isOdd(7) << '\n';
}
```

```output
1 0
0 1
```

Mutual recursion needs a declaration, for exactly the reason in the functions
lesson: `isEven` calls `isOdd` before the compiler has seen it.

This particular pair is a poor way to test parity. It is a clear illustration of
the declaration rule.

## Depth

```cpp main.cpp
#include <iostream>

int depthReached(int n) {
    if (n == 0) {
        return 0;
    }
    return 1 + depthReached(n - 1);
}

int main() {
    std::cout << depthReached(1000) << '\n';
    std::cout << depthReached(10000) << '\n';
}
```

```output
1000
10000
```

Ten thousand frames is fine. The limit is the thread's stack, which is one
megabyte by default on Windows and eight on most Linux systems.

:::warning
Exceed it and the program is killed by the operating system — on Windows with a
stack overflow exception, and with no output at all, not even what was already
printed. There is no output block for that here, because the depth at which it
happens depends on the stack size, the frame size and the optimisation level. A
missing base case fails the same way.
:::

The practical rule: recursion depth that scales with your **data size** is a
loop waiting to be written. Depth that scales with the logarithm of it, or with
the depth of a tree, is fine.

## Why it works

Each call gets its own stack frame holding its parameters, its locals and the
address to return to. That is why every call has its own `n` and why the answers
come back in reverse order.

It is also why depth costs memory. A frame for `sumTo` is a few dozen bytes, so
a megabyte of stack is tens of thousands of frames — plenty for a tree, nowhere
near enough for a list of a million.

| | Recursion | Loop |
| --- | --- | --- |
| State per step | a stack frame | the same variables reused |
| Depth limit | the stack | none |
| Natural for | trees, divide and conquer | sequences |
| Cost per step | a call | an increment |

A **tail call** — one where the recursive call is the last thing the function
does — can be turned into a jump, reusing the frame. GCC and Clang do this at
`-O2`, which is why some recursive code never overflows in a release build and
does in a debug build. The standard does not require it, so it is an
optimisation rather than a guarantee.

## Common mistakes

**No base case,** or one the recursion steps over. The stack runs out.

**Recursing on the same value.** `f(n)` calling `f(n)` never terminates.

**Recomputing sub-problems.** Memoise, or use a loop.

**Depth proportional to the data size.** Write a loop.

**Forgetting the declaration for mutual recursion.** The compiler stops at the
first call.

**Relying on tail-call optimisation.** It is not guaranteed.

## Practice

```cpp main.cpp
#include <iostream>
#include <string>

std::string reversed(const std::string& text) {
    if (text.size() <= 1) {
        return text;
    }
    return reversed(text.substr(1)) + text[0];
}

int main() {
    std::cout << reversed("recursion") << '\n';
    std::cout << reversed("a") << '\n';
    std::cout << reversed("") << "|\n";
}
```

<details><summary>Reversing a string by recursion. What is the hidden cost?</summary>

```output
noisrucer
a
|
```

Correct, and quietly expensive.

`text.substr(1)` builds a **new string** on every call, so reversing an
n-character string allocates n strings of decreasing length. The work is
quadratic and the allocations are the slow part.

The base case handles both a single character and the empty string, which is why
`reversed("")` returns empty rather than reading `text[0]` on nothing.

A loop with two indices swapping inwards does the same job with no allocation at
all, and `std::reverse` does it in one line. Recursion on a flat sequence is
almost always like this: correct, elegant and the wrong choice.

</details>

```cpp main.cpp
#include <iostream>

int countDown(int n, int remaining) {
    std::cout << n << ' ';
    if (n == 1) {
        return 1;
    }
    if (remaining == 0) {
        std::cout << "(stopped early)";
        return 0;
    }
    return countDown(n - 2, remaining - 1);
}

int main() {
    std::cout << countDown(6, 5) << '\n';
}
```

<details><summary>The base case is n == 1 and the step is minus two.</summary>

```output
6 4 2 0 -2 -4 (stopped early)0
```

It never reaches the base case.

From an even number the sequence is 6, 4, 2, 0, −2 and onwards, and `n == 1` is
never true. The `remaining` counter exists only so that this page can show the
sequence without the program dying — remove it and the stack runs out.

A base case must be **reachable from every input**, not merely present.
`if (n <= 1)` would have stopped at 0 and is what the author meant.

Test a recursive function with the inputs either side of its base case, and with
the smallest one it is supposed to accept.

</details>

:::keypoints
- Write the base case first, and make sure every path reaches it.
- Recursion costs a stack frame per call; depth that scales with the data is a
  loop.
- Recomputing sub-problems is what makes naive Fibonacci unusable, not the
  recursion.
- Trees and divide-and-conquer are where recursion reads better than a loop.
- Tail-call optimisation happens at `-O2` and is not guaranteed.
:::
