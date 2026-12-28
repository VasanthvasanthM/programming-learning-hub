---
title: "C++: terminate called after throwing an instance of ..."
description: What happens when an exception finds no handler, the four other ways terminate is called, and why the message sometimes has no "what()" line.
kind: error
track: cpp
slug: terminate-called
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: An exception was thrown and nothing caught it, so the runtime called std::terminate and the process aborted. The message names the exception type and, where it has one, its message.
related:
  - vector-out-of-range
  - stoi-invalid-argument
  - stack-overflow
faq:
  - question: Where should I catch it?
    answer: Wherever you can do something useful. A catch of const std::exception& around the body of main is the usual last resort, so the program reports rather than aborts.
  - question: Why is there no what() line sometimes?
    answer: Because what was thrown is not a std::exception. Throwing an int or a string literal gives a terminate with no message at all.
  - question: What does "without an active exception" mean?
    answer: Usually a std::thread destroyed without join or detach. The same wording also appears for a bare throw; outside any handler.
  - question: Is the stack unwound first?
    answer: Not necessarily. The standard allows terminate to be called without unwinding, which is why destructors may not run and buffered output can be lost.
  - question: Can a destructor cause this?
    answer: Yes. An exception escaping a destructor during unwinding means two are in flight, and the program terminates immediately.
---

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    std::cout << "before" << std::flush;
    std::cout << values.at(7) << '\n';
    std::cout << "never reached\n";
}
```

```output
beforeterminate called after throwing an instance of 'std::out_of_range'
  what():  vector::_M_range_check: __n (which is 7) >= this->size() (which is 3)
[exit status 0xC0000409]
```

Three lines of information: the **type** that was thrown, its `what()` message,
and the abort status.

The `std::flush` is why `before` appears at all. Without it the buffered text
would be lost, because `std::terminate` aborts rather than returning through
`main`.

## The fix · catch it

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    try {
        std::cout << values.at(7) << '\n';
    } catch (const std::exception& e) {
        std::cout << "handled: " << e.what() << '\n';
    }

    std::cout << "execution continues\n";
    return 0;
}
```

```output
handled: vector::_M_range_check: __n (which is 7) >= this->size() (which is 3)
execution continues
```

`catch (const std::exception&)` catches every standard exception type, because
they all derive from it.

For a program that must not abort, wrap the body of `main`:

```cpp main.cpp
#include <iostream>
#include <stdexcept>

int run() {
    throw std::runtime_error{"something failed deep inside"};
}

int main() {
    try {
        return run();
    } catch (const std::exception& e) {
        std::cerr << "fatal: " << e.what() << '\n';
        return 1;
    } catch (...) {
        std::cerr << "fatal: unknown exception\n";
        return 1;
    }
}
```

```output
fatal: something failed deep inside
[exit status 1]
```

That returns 1 instead of aborting, which is what a shell script or CI job can
act on. The `catch (...)` is the one place that construct belongs: a last resort
at the top, where there is nothing left to do but report.

## Cause 2 · something that is not an exception

```cpp main.cpp
#include <iostream>

int main() {
    try {
        throw 42;
    } catch (const std::exception& e) {
        std::cout << "this handler does not run: " << e.what() << '\n';
    } catch (int code) {
        std::cout << "caught an int: " << code << '\n';
    }
}
```

```output
caught an int: 42
```

An `int` is not a `std::exception`, so the first handler does not match.

Uncaught, it gives a `terminate` with **no message at all** — there is no
`what()` to print. That is why you throw a type derived from `std::exception`,
always.

## Cause 3 · a thread that was not joined

```cpp main.cpp
#include <iostream>
#include <thread>

int main() {
    {
        std::jthread worker{[] { }};
        std::cout << "jthread joins itself\n";
    }

    {
        std::thread worker{[] { }};
        worker.join();
        std::cout << "std::thread must be joined by hand\n";
    }

    std::cout << "a std::thread destroyed without join() calls terminate\n";
}
```

```output
jthread joins itself
std::thread must be joined by hand
a std::thread destroyed without join() calls terminate
```

A `std::thread` whose destructor runs while it is still joinable calls
`std::terminate`, with the message `terminate called without an active
exception`.

There is no default and no warning — the committee chose to abort rather than
guess between joining and detaching. `std::jthread` joins, and is the reason to
prefer it.

## Cause 4 · an exception from a destructor

```cpp main.cpp
#include <iostream>
#include <stdexcept>

struct Safe {
    ~Safe() noexcept {
        std::cout << "destructor that does not throw\n";
    }
};

int main() {
    try {
        Safe safe;
        throw std::runtime_error{"the original problem"};
    } catch (const std::exception& e) {
        std::cout << "caught: " << e.what() << '\n';
    }

    std::cout << "a destructor that threw here would terminate instead\n";
}
```

```output
destructor that does not throw
caught: the original problem
a destructor that threw here would terminate instead
```

The destructor ran during unwinding, before the handler. Had it thrown, two
exceptions would have been in flight at once and the program would have aborted.

Destructors are implicitly `noexcept` since C++11, so an exception escaping one
calls `std::terminate` directly. Never let one out.

## How to fix it, in 20 seconds

1. Read the type name in the message — it tells you what went wrong.
2. Read the `what()` line. For the standard containers it names the index and
   the size.
3. Add a `catch (const std::exception& e)` where you can do something about it.
4. No `what()` line at all? Something that is not a `std::exception` was thrown.
5. `without an active exception`? A `std::thread` was destroyed without
   `join()`.
