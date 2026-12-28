---
title: "C++: const vs constexpr"
description: One promises not to change, the other promises to be known at compile time, and only the second can size an array or label a case.
kind: concept
track: cpp
slug: const-vs-constexpr
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: const means this will not be modified. constexpr means the value is known while compiling. Every constexpr variable is const; a const one is not necessarily a compile-time constant.
related:
  - struct-vs-class
  - encapsulation
  - why-cpp-compiles-slowly
faq:
  - question: Which should I use for a constant?
    answer: constexpr, when the value is a literal or a computation from literals. It is usable where const sometimes is not, and it is never worse.
  - question: Why can const not size an array?
    answer: Because const only promises the variable will not change, not that its value is known at compile time. A const initialised from a function call is a run-time value.
  - question: What does constexpr on a function mean?
    answer: That it may be called at compile time if its arguments are compile-time constants. It can still be called normally at run time.
  - question: What is consteval?
    answer: C++20's "must run at compile time". A consteval function called with a run-time value is an error, which is how you guarantee no run-time cost.
  - question: Does constexpr imply inline?
    answer: For a function, yes. For a variable at namespace scope, since C++17 constexpr also makes it inline, which is why constexpr constants are safe in headers.
---

`const` is about modification. `constexpr` is about **when the value is known**.

```cpp main.cpp
#include <iostream>

int readSize() {
    return 5;
}

int main() {
    const int fromLiteral = 10;
    const int fromFunction = readSize();
    constexpr int compileTime = 10;

    std::cout << fromLiteral << ' ' << fromFunction << ' ' << compileTime << '\n';

    int sizedByConstexpr[compileTime] = {};
    int sizedByConst[fromLiteral] = {};

    std::cout << sizeof(sizedByConstexpr) / sizeof(int) << '\n';
    std::cout << sizeof(sizedByConst) / sizeof(int) << '\n';
    std::cout << "int sized[fromFunction] does not compile\n";
}
```

```output
10 5 10
10
10
int sized[fromFunction] does not compile
```

`fromLiteral` sized an array, because the compiler could see its value even
though it is only `const`.

`fromFunction` cannot, because the value arrives from a function call at run
time. Both are `const`; only one is a compile-time constant — and `constexpr`
is how you say which you meant.

## The comparison

| | `const` | `constexpr` |
| --- | --- | --- |
| Promises | will not be modified | known at compile time |
| Implies the other | no | **yes**, it is also `const` |
| Can size an array | sometimes | always |
| Can be a `case` label | sometimes | always |
| Can be a template argument | sometimes | always |
| On a function | the member does not modify the object | may run at compile time |
| In a header | needs `extern` or `inline` | `inline` since C++17 |

The "sometimes" rows are the problem. A `const int` initialised from a literal
works; the same declaration initialised from a function does not, and the error
appears at the use rather than the declaration.

## constexpr functions

```cpp main.cpp
#include <iostream>

constexpr int factorial(int n) {
    return n <= 1 ? 1 : n * factorial(n - 1);
}

int main() {
    constexpr int atCompileTime = factorial(5);
    int values[factorial(4)] = {};

    int runtimeInput = 6;
    int atRunTime = factorial(runtimeInput);

    std::cout << atCompileTime << '\n';
    std::cout << sizeof(values) / sizeof(int) << '\n';
    std::cout << atRunTime << '\n';
}
```

```output
120
24
720
```

The same function, used three ways.

`factorial(5)` assigned to a `constexpr` variable **must** be evaluated at
compile time. `factorial(4)` sizing an array must too. `factorial(runtimeInput)`
cannot be, and runs normally.

That is what `constexpr` on a function means: *may* run at compile time, not
*must*. The context decides.

## consteval, which must

```cpp main.cpp
#include <iostream>

consteval int alwaysCompileTime(int n) {
    return n * 2;
}

constexpr int maybeCompileTime(int n) {
    return n * 2;
}

int main() {
    constexpr int a = alwaysCompileTime(21);
    std::cout << a << '\n';

    int runtimeInput = 21;
    std::cout << maybeCompileTime(runtimeInput) << '\n';

    std::cout << "alwaysCompileTime(runtimeInput) is an error\n";
}
```

```output
42
42
alwaysCompileTime(runtimeInput) is an error
```

`consteval` is C++20's "immediate function". Calling it with a run-time value is
an error rather than a quiet fallback.

Use it when a function exists purely to compute something during compilation and
calling it at run time would be a mistake — a parser for a compile-time format
string, say.

## const on a member function

```cpp main.cpp
#include <iostream>

class Counter {
public:
    constexpr explicit Counter(int start) : value_{start} {}

    constexpr int get() const { return value_; }

    void increment() { ++value_; }

private:
    int value_;
};

int main() {
    constexpr Counter frozen{41};
    constexpr int value = frozen.get();

    static_assert(value == 41);
    std::cout << value << '\n';

    Counter counter{1};
    counter.increment();
    std::cout << counter.get() << '\n';
}
```

```output
41
2
```

Two different meanings of `const` in one class.

`int get() const` — the trailing one — says the function does not modify the
object. That is the `const` you write on every reader.

`constexpr` on the constructor and on `get()` says they may run at compile time,
which is what lets `frozen.get()` initialise a `constexpr` variable and satisfy a
`static_assert`.

The `static_assert` is proof: it is checked while compiling, so the value really
was computed then.

## Where to put constants

```cpp main.cpp
#include <iostream>
#include "limits.h"

int main() {
    std::cout << maxRetries << '\n';
    std::cout << timeoutSeconds << '\n';
    std::cout << bufferSize << '\n';

    int buffer[bufferSize] = {};
    std::cout << sizeof(buffer) / sizeof(int) << '\n';
}

// === file: limits.h ===
#pragma once

inline constexpr int maxRetries = 3;
inline constexpr double timeoutSeconds = 1.5;
inline constexpr std::size_t bufferSize = 64;
```

```output
3
1.5
64
64
```

`inline constexpr` at namespace scope is the modern way to put a constant in a
header: one value shared by every including file, usable as an array size, and no
`.cpp` file needed.

| Was written as | Now |
| --- | --- |
| `#define MAX_RETRIES 3` | `inline constexpr int maxRetries = 3;` |
| `enum { BufferSize = 64 };` | `inline constexpr std::size_t bufferSize = 64;` |
| `extern const int x;` plus a definition | `inline constexpr int x = 3;` |

The macro has no type and no scope and will replace the word anywhere it appears,
including inside your own identifiers. The `constexpr` version has both, and the
compiler can tell you when you misuse it.

## In short

Reach for `constexpr` by default for constants, and use `const` for "this
reference or this member function does not modify anything". They answer
different questions, and only one of them can size an array.
