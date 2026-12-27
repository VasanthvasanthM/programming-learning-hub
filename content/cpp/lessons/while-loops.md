---
title: C++ while and do-while loops
description: When a while loop is the right shape, the one real difference from do-while, and why an infinite loop with no side effects is undefined behaviour in C++.
kind: lesson
track: cpp
block: B · Control flow
order: 10
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A while loop tests before each pass and may run zero times. A do-while tests afterwards and always runs once. Use while when the number of passes is unknown, and remember that C++ lets the compiler assume a loop will finish.
faq:
  - question: When should I use while rather than for?
    answer: When the number of passes is not known in advance — reading until input runs out, retrying, halving a number. If you are counting, a for loop keeps all three parts on one line.
  - question: Is while (true) acceptable?
    answer: Yes, with a break. It is the normal shape for an event loop or a retry loop, and the compiler knows a constant-true condition cannot finish.
  - question: Why is an empty infinite loop undefined behaviour?
    answer: Because the standard lets the compiler assume any loop without side effects eventually terminates. That permission enables optimisations, and with it an empty while loop can be removed entirely.
  - question: Do I need the semicolon after do-while?
    answer: Yes, and leaving it out is a compile error. It is the only loop form that ends with one.
  - question: How do I read input until it runs out?
    answer: while (stream >> value), which tests the stream itself. A failed read ends the loop, and you can then ask whether it stopped at the end or at bad input.
---

A `while` loop repeats while its condition is true, and the condition is checked
**before** every pass.

```cpp main.cpp
#include <iostream>

int main() {
    int remaining = 3;

    while (remaining > 0) {
        std::cout << remaining << " to go\n";
        --remaining;
    }

    std::cout << "done\n";
}
```

```output
3 to go
2 to go
1 to go
done
```

Three things have to line up: something the condition tests, a condition that can
become false, and a body that moves it that way.

A `for` loop puts all three on one line. A `while` loop leaves them to you.

## Zero passes is normal

```cpp main.cpp
#include <iostream>

int main() {
    int remaining = 0;

    while (remaining > 0) {
        std::cout << "never printed\n";
        --remaining;
    }

    std::cout << "the loop ran 0 times, remaining is " << remaining << '\n';
}
```

```output
the loop ran 0 times, remaining is 0
```

## do-while

`do { ... } while (condition);` puts the test at the bottom, so the body always
runs once.

```cpp main.cpp
#include <iostream>

int main() {
    int remaining = 0;

    do {
        std::cout << "the body ran once regardless\n";
        --remaining;
    } while (remaining > 0);

    std::cout << "remaining is now " << remaining << '\n';
}
```

```output
the body ran once regardless
remaining is now -1
```

Same condition as the example above, one pass instead of none.

The semicolon after the condition is required — this is the only loop form that
ends with one.

## Reading until input runs out

```cpp main.cpp
#include <iostream>
#include <sstream>

int main() {
    std::istringstream input{"12 7 19"};
    int value = 0;
    int total = 0;

    while (input >> value) {
        total += value;
    }

    std::cout << "total " << total << '\n';
    std::cout << "reached the end: " << input.eof() << '\n';
}
```

```output
total 38
reached the end: 1
```

`while (stream >> value)` is the idiomatic input loop. The stream converts to
`false` when a read fails, so the loop ends at the first failure — whether that is
bad input or the end.

## while (true) with a break

```cpp main.cpp
#include <iostream>
#include <sstream>

int main() {
    std::istringstream input{"5 10 -1 20"};
    int value = 0;
    int total = 0;

    while (true) {
        if (!(input >> value)) {
            std::cout << "input ran out\n";
            break;
        }
        if (value < 0) {
            std::cout << "stop value reached\n";
            break;
        }
        total += value;
    }

    std::cout << "total " << total << '\n';
}
```

```output
stop value reached
total 15
```

Two separate reasons to stop, each stated where it happens. Written as one
compound condition, the two would be tangled together and the messages would be
impossible.

This shape is normal in C++ and is not a code smell. `for (;;)` means the same
thing and some codebases prefer it.

## Why it works

A loop is a condition and a jump. C++ adds one rule that no other common language
has, and it surprises people:

**The compiler may assume a loop terminates.** If a loop has no side effects — no
output, no volatile access, no atomic operation — and its condition is not a
compile-time constant, the standard permits the compiler to assume it eventually
finishes.

```cpp main.cpp
#include <iostream>

int main() {
    int remaining = 3;

    std::cout << "this loop prints, so it has a side effect\n";
    while (remaining > 0) {
        std::cout << remaining-- << ' ';
    }
    std::cout << '\n';

    std::cout << "an EMPTY infinite loop is undefined behaviour,\n";
    std::cout << "so this page does not contain one\n";
}
```

```output
this loop prints, so it has a side effect
3 2 1 
an EMPTY infinite loop is undefined behaviour,
so this page does not contain one
```

That permission is why `while (x != 0) {}` with `x` never changing is not a
guaranteed hang in C++. The compiler may delete it, or fall through it, or do
something stranger — and GCC and Clang both do delete such loops at higher
optimisation levels.

`while (true) { }` is the exception: a constant-true condition is explicitly
allowed to loop for ever, which is why the event-loop shape above is safe.

A loop that genuinely hangs in practice is one with side effects:

```cpp main.cpp
#include <iostream>

int main() {
    int remaining = 3;

    while (remaining > 0) {
        std::cout << "this would print for ever\n";
    }
}
```

There is no output block for that example. Nothing in the body changes
`remaining`, so the condition can never become false, and the loop prints until
something stops it.

When a loop hangs, the question is **what inside the body changes what the
condition reads**. If the answer is nothing, you have found it.

## A loop you cannot count in advance

```cpp main.cpp
#include <iostream>

int main() {
    int value = 1000;
    int steps = 0;

    while (value > 1) {
        value /= 2;
        ++steps;
    }

    std::cout << "reached " << value << " in " << steps << " steps\n";
}
```

```output
reached 1 in 9 steps
```

Integer division rounds towards zero, so 125 / 2 is 62. The loop ends because the
value shrinks every pass — which is the argument you want to be able to make
about any `while` loop you write.

## Common mistakes

**A body that never changes the condition.** With side effects it hangs; without
them it is undefined behaviour.

**A semicolon after the condition.** `while (x > 0);` is a loop with an empty
body.

**Forgetting the semicolon after `do-while`.** A compile error.

**Using `while` where `for` says it better.** If you are counting, use `for`.

**Testing the stream before reading rather than after.** `while (!input.eof())`
runs one extra pass on the failed read. Test the read itself.

**Declaring the counter inside the loop.** It resets on every pass.

## Practice

```cpp main.cpp
#include <iostream>
#include <sstream>

int main() {
    std::istringstream input{"1 2 3\n"};
    int value = 0;
    int count = 0;

    while (!input.eof()) {
        input >> value;
        std::cout << "read " << value << '\n';
        ++count;
    }

    std::cout << count << " passes\n";
}
```

<details><summary>Three numbers. How many passes does the loop make?</summary>

```output
read 1
read 2
read 3
read 3
4 passes
```

Four passes, and the last one printed `3` twice.

`eof()` is only set **after** a read has tried to go past the end. The input ends
with a newline, so after reading the third value the stream has not yet reached
the end — the loop runs again, the read fails, `value` is left alone keeping its
previous 3, and the body prints it as if it were new data.

The trailing newline matters, which makes this worse rather than better. Without
it the third read consumes the final character, `eof()` is set, and the loop exits
after three correct passes. So the same code is right or wrong depending on
whether the file ends with a newline — and text files usually do.

This is the most common input bug in C++, and the reason the idiom is
`while (input >> value)`: that tests the read itself rather than guessing when it
will fail.

</details>

```cpp main.cpp
#include <iostream>

int main() {
    unsigned int countdown = 3;

    while (countdown >= 0) {
        std::cout << countdown << ' ';
        --countdown;
        if (countdown > 100) {
            std::cout << "\nstopped: countdown wrapped to " << countdown << '\n';
            break;
        }
    }
}
```

<details><summary>An unsigned counter and a >= 0 condition.</summary>

```output
3 2 1 0 
stopped: countdown wrapped to 4294967295
```

`countdown >= 0` is **always true** for an unsigned type, because an unsigned
value can never be negative.

So after printing 0 the loop decremented again and wrapped to 4294967295. Without
the guard this runs four billion more times.

With `-Wall -Wextra` GCC warns about the comparison being always true. The real
fix is to use a signed type, or to write the condition as `countdown > 0` and
handle the final value separately.

</details>

:::keypoints
- `while` tests before each pass and may run zero times; `do-while` runs once
  first.
- `while (stream >> value)` is the input idiom — never `while (!eof())`.
- `while (true)` with a `break` is normal and safe; an *empty* infinite loop is
  undefined behaviour.
- A loop with no side effects may be assumed to terminate, and compilers delete
  such loops.
- An unsigned counter can never be `< 0`, so `>= 0` is always true.
:::
