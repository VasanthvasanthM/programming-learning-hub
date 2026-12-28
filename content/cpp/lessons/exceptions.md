---
title: C++ try, catch and what to catch
description: Why you catch by const reference, which standard library calls actually throw, and the destructor rule that makes C++ exceptions safe to use at all.
kind: lesson
track: cpp
block: E · Errors, files, debugging
order: 30
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Wrap the risky code in try, and catch by const reference — catch (const std::exception& e). Catching by value slices a derived exception down to its base and loses the message you wanted.
faq:
  - question: Why catch by const reference?
    answer: Because catching by value copies, and copying a derived exception into a base parameter slices off everything the derived type added, including the real message.
  - question: What does std::exception give me?
    answer: A common base with a what() method returning a C string. Catching const std::exception& catches every standard exception type.
  - question: Does C++ have finally?
    answer: No, and it does not need one. A destructor runs when the scope is left, however it is left, which is what RAII means.
  - question: Which standard functions throw?
    answer: Fewer than you expect. at() does, operator[] does not. std::stoi does, atoi does not. new throws std::bad_alloc, and most of the rest report failure another way.
  - question: Should I use exceptions at all?
    answer: For errors a caller cannot reasonably prevent, yes. For expected outcomes such as a missing key, std::optional or an error code reads better and costs nothing.
---

Wrap the risky code in `try`, and handle the failure in `catch`.

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>

int main() {
    try {
        int value = std::stoi("not a number");
        std::cout << "parsed " << value << '\n';
    } catch (const std::invalid_argument& e) {
        std::cout << "invalid_argument: " << e.what() << '\n';
    }

    std::cout << "execution continues here\n";
}
```

```output
invalid_argument: stoi
execution continues here
```

`e.what()` is the message, as a `const char*`. The standard library's messages
are terse — this one is just the name of the function that threw.

After the `catch` block, execution carries on normally. An exception that is
caught is handled, not fatal.

## Catch by const reference

```cpp main.cpp
#include <iostream>
#include <stdexcept>

int main() {
    try {
        throw std::out_of_range{"index 7 is past the end"};
    } catch (const std::exception& e) {
        std::cout << "by reference: " << e.what() << '\n';
    }

    try {
        throw std::out_of_range{"index 7 is past the end"};
    } catch (std::exception e) {
        std::cout << "by value: " << e.what() << '\n';
    }
}
```

```output
by reference: index 7 is past the end
by value: std::exception
```

Two catches of the same exception, and the second lost the message.

`catch (std::exception e)` copies the thrown object into a `std::exception`
parameter, which can only hold the base part. Everything the derived type added —
including the string — is **sliced off**, and `what()` falls back to the base
class answer.

The rule has no exceptions: **catch by `const` reference**.

:::warning
`catch (...)` catches everything and gives you no object at all, so you cannot
say what went wrong. It is for a last-resort log-and-rethrow at the top of
`main`, not for ordinary error handling.
:::

## The standard hierarchy

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

void report(const std::exception& e) {
    std::cout << "caught: " << e.what() << '\n';
}

int main() {
    std::vector<int> values{1, 2};

    try {
        std::cout << values.at(7) << '\n';
    } catch (const std::out_of_range& e) {
        report(e);
    }

    try {
        std::cout << std::stoi("x") << '\n';
    } catch (const std::invalid_argument& e) {
        report(e);
    }

    try {
        std::cout << std::string{}.substr(5) << '\n';
    } catch (const std::logic_error& e) {
        report(e);
    }
}
```

```output
caught: vector::_M_range_check: __n (which is 7) >= this->size() (which is 2)
caught: stoi
caught: basic_string::substr: __pos (which is 5) > this->size() (which is 0)
```

The third `catch` is the interesting one: `substr` throws
`std::out_of_range`, which **is** a `std::logic_error`, so the handler matches.

| Type | Base | Thrown by |
| --- | --- | --- |
| `std::out_of_range` | `logic_error` | `at`, `substr` |
| `std::invalid_argument` | `logic_error` | `std::stoi` |
| `std::length_error` | `logic_error` | over-long `resize` |
| `std::out_of_range` | `logic_error` | `std::map::at` |
| `std::bad_alloc` | `exception` | `new`, on failure |
| `std::runtime_error` | `exception` | your code, usually |

A handler matches a thrown object if it catches the exact type **or any base of
it**, which is why `const std::exception&` catches everything above.

Order matters: list the most specific handler first, because the first matching
one wins.

## What does not throw

```cpp main.cpp
#include <cstdlib>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2};

    std::cout << values.size() << '\n';
    std::cout << "values[7] does not throw; it is undefined behaviour\n";
    std::cout << std::atoi("not a number") << '\n';

    int* allocated = new int{5};
    std::cout << *allocated << '\n';
    delete allocated;
}
```

```output
2
values[7] does not throw; it is undefined behaviour
0
5
```

`std::atoi` returned 0 for text that is not a number, which is
indistinguishable from the text `"0"`. That is the C style of error reporting,
and it is why `std::stoi` exists.

The general rule for the standard library: the checked call throws and the fast
call does not.

| Checked | Unchecked |
| --- | --- |
| `v.at(i)` | `v[i]` |
| `std::stoi` | `std::atoi` |
| `map.at(key)` | `map[key]` |
| `opt.value()` | `*opt` |

The unchecked ones are not "exceptions turned off". They are undefined
behaviour, which is worse than an exception and quieter.
## No finally, because of destructors

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>

struct Resource {
    std::string name;

    Resource(std::string n) : name(std::move(n)) {
        std::cout << "opened " << name << '\n';
    }

    ~Resource() {
        std::cout << "closed " << name << '\n';
    }
};

void risky() {
    Resource file{"data.txt"};
    throw std::runtime_error{"something failed"};
}

int main() {
    try {
        risky();
    } catch (const std::exception& e) {
        std::cout << "caught: " << e.what() << '\n';
    }
}
```

```output
opened data.txt
closed data.txt
caught: something failed
```

Read the order. The resource was closed **before** the handler ran.

When an exception is thrown, the runtime unwinds the stack and destroys every
local on the way out. That is why C++ has no `finally`: a destructor already runs
on every exit path, including this one.

This is the whole argument for wrapping resources in objects. A `std::fstream`,
a `std::lock_guard` and a `std::unique_ptr` all clean up here with no code from
you.

## Rethrowing

```cpp main.cpp
#include <iostream>
#include <stdexcept>

void inner() {
    throw std::runtime_error{"the original problem"};
}

void middle() {
    try {
        inner();
    } catch (const std::exception& e) {
        std::cout << "middle noticed: " << e.what() << '\n';
        throw;
    }
}

int main() {
    try {
        middle();
    } catch (const std::exception& e) {
        std::cout << "main handled: " << e.what() << '\n';
    }
}
```

```output
middle noticed: the original problem
main handled: the original problem
```

A bare `throw;` inside a handler rethrows the **same** exception, preserving its
type and message.

Writing `throw e;` instead would copy it, and if `e` is a base reference to a
derived exception that copy slices — the same bug as catching by value, moved one
line down.

## Why it works

A `throw` builds the exception object somewhere the stack unwinding cannot
disturb, then walks back up the call stack looking for a handler whose type
matches. On the way it runs the destructor of every local in every frame it
leaves.

If no handler matches anywhere, `std::terminate` is called and the program
aborts. The stack may or may not be unwound first, which is why an uncaught
exception sometimes prints the message and sometimes prints nothing.

Two consequences worth knowing:

**A destructor must not throw.** If an exception escapes a destructor during
unwinding, two exceptions are in flight at once and the program terminates
immediately. Destructors are implicitly `noexcept` in C++11 and later.

**Exceptions cost nothing when nothing throws.** The compiler emits tables
rather than checks, so the non-throwing path runs at full speed. The cost
arrives only when one is thrown, and it is large — which is the real reason not
to use exceptions for expected outcomes.

| Use | For |
| --- | --- |
| exception | an error the caller cannot reasonably prevent |
| `std::optional` | an expected absence, such as a missing key |
| error code or `std::expected` | a failure the caller must handle inline |
| `assert` | a bug in your own code |

## Common mistakes

**Catching by value.** It slices and loses the message.

**`throw e;` in a handler instead of `throw;`.** Copies and may slice.

**Ordering handlers base-first.** The base catches everything and the specific
handlers below it are unreachable.

**`catch (...)` as normal error handling.** You cannot report what happened.

**Expecting `[]` or `atoi` to throw.** They do not.

**Using exceptions for expected outcomes.** Slow, and it reads worse than
`std::optional`.

## Practice

```cpp main.cpp
#include <iostream>
#include <stdexcept>

int main() {
    try {
        throw std::out_of_range{"specific"};
    } catch (const std::exception& e) {
        std::cout << "base handler: " << e.what() << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << "specific handler: " << e.what() << '\n';
    }
}
```

<details><summary>Two handlers, and the thrown type matches both.</summary>

```output
main.cpp: In function 'int main()':
main.cpp:9:7: warning: exception of type 'std::out_of_range' will be caught by earlier handler [-Wexceptions]
    9 |     } catch (const std::out_of_range& e) {
      |       ^~~~~
main.cpp:7:7: note: for type 'std::exception'
    7 |     } catch (const std::exception& e) {
      |       ^~~~~
base handler: specific
```

The base handler won, because handlers are tried **in order** and the first
match wins — not the best match, as overload resolution would do.

So the `out_of_range` handler below it can never run. GCC warns about this
exact shape by default, which is the warning printed above the result.

Put the most specific handler first and the general one last. Reading a chain of
handlers top to bottom should read as narrowing.

</details>

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

std::string describe(const std::vector<int>& values, std::size_t index) {
    try {
        return "value is " + std::to_string(values.at(index));
    } catch (const std::out_of_range&) {
        return "no element at that index";
    }
}

int main() {
    std::vector<int> values{10, 20};

    std::cout << describe(values, 0) << '\n';
    std::cout << describe(values, 7) << '\n';
    std::cout << values.size() << '\n';
}
```

<details><summary>A function that returns from inside a try block.</summary>

```output
value is 10
no element at that index
2
```

Both paths return a string and the caller cannot tell which happened, which is
the point of the pattern.

Note the handler catches `const std::out_of_range&` with **no parameter name**.
That is the right form when you do not use the object: it documents what you
expect without an unused variable.

This is a reasonable use of exceptions — converting one into a value at a
boundary — but for this particular job, checking `index < values.size()` first is
cheaper and clearer. Reach for a `try` when the check is not available.

</details>

:::keypoints
- Catch by `const` reference; catching by value slices the exception.
- `const std::exception&` catches every standard exception; list specific
  handlers first.
- Destructors run during unwinding, which is why C++ needs no `finally`.
- `at`, `stoi` and `map::at` throw; `[]`, `atoi` and `*opt` are undefined
  behaviour instead.
- Use exceptions for unpreventable errors, `std::optional` for expected
  absences.
:::
