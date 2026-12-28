---
title: C++ throwing your own exceptions
description: Which standard exception type to throw, how to write one of your own that keeps its message, and why noexcept is a promise rather than a request.
kind: lesson
track: cpp
block: E · Errors, files, debugging
order: 31
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Throw std::runtime_error with a useful message for most failures, and derive your own type from it when callers need to tell this failure apart from others. Always throw an object, never a pointer or a bare string.
faq:
  - question: Which standard exception should I throw?
    answer: std::runtime_error for something that went wrong at run time, std::invalid_argument for a bad argument, std::logic_error for a broken precondition. All of them take a message.
  - question: How do I write my own exception type?
    answer: Derive from std::runtime_error and pass the message to its constructor. You get what() for free and only add the extra fields a caller needs.
  - question: Should I throw a pointer?
    answer: No. Throw a value and catch by const reference. Throwing new MyError makes the handler responsible for deleting it, and nobody remembers to.
  - question: What does noexcept do?
    answer: It promises the function throws nothing. Break that promise and the program is terminated outright, not unwound, so only mark a function noexcept when it truly cannot throw.
  - question: When should I use assert instead?
    answer: For a bug in your own code that no caller can trigger. An assert vanishes in a release build, so never use it to validate input.
---

Throw an object, with a message.

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>

int withdraw(int balance, int amount) {
    if (amount <= 0) {
        throw std::invalid_argument{"amount must be positive, got " + std::to_string(amount)};
    }
    if (amount > balance) {
        throw std::runtime_error{"insufficient funds"};
    }
    return balance - amount;
}

int main() {
    std::cout << withdraw(100, 30) << '\n';

    try {
        withdraw(100, -5);
    } catch (const std::exception& e) {
        std::cout << e.what() << '\n';
    }

    try {
        withdraw(100, 500);
    } catch (const std::exception& e) {
        std::cout << e.what() << '\n';
    }
}
```

```output
70
amount must be positive, got -5
insufficient funds
```

Both types take a message in their constructor, and `what()` gives it back. Put
the offending value in the message — "amount must be positive" tells you less
than "got -5".

| Throw | When |
| --- | --- |
| `std::invalid_argument` | an argument is wrong |
| `std::out_of_range` | an index or key is outside the valid set |
| `std::logic_error` | a precondition of your own code is broken |
| `std::runtime_error` | something failed that the code could not foresee |
| your own type | callers need to distinguish this failure |

The convention behind the first and last groups: `logic_error` means the
**program** is wrong, and `runtime_error` means the **world** is wrong. A
missing file is a runtime error; a negative count is a logic error.

## Your own exception type

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>

class ConfigError : public std::runtime_error {
public:
    ConfigError(std::string key, std::string detail)
        : std::runtime_error{"config key '" + key + "': " + detail},
          key_{std::move(key)} {}

    const std::string& key() const { return key_; }

private:
    std::string key_;
};

void load(const std::string& key) {
    if (key.empty()) {
        throw ConfigError{"(empty)", "a key is required"};
    }
    if (key == "port") {
        throw ConfigError{key, "not set"};
    }
    std::cout << "loaded " << key << '\n';
}

int main() {
    load("host");

    try {
        load("port");
    } catch (const ConfigError& e) {
        std::cout << e.what() << '\n';
        std::cout << "the failing key was " << e.key() << '\n';
    } catch (const std::exception& e) {
        std::cout << "something else: " << e.what() << '\n';
    }
}
```

```output
loaded host
config key 'port': not set
the failing key was port
```

Deriving from `std::runtime_error` gives you `what()` with no work — pass the
message up to its constructor and it stores it.

The extra field is the reason to write the class at all. A caller can now ask
*which* key failed instead of parsing the message.

Note the handler order: `ConfigError` first, `std::exception` second. Reverse
them and the specific handler is unreachable.

:::note
Do not override `what()` to build a string on demand. It must not throw, and
returning `.c_str()` of a temporary string is a dangling pointer — the classic
way to make an error handler crash. Build the message in the constructor, as
above.
:::

## Throw values, not pointers

```cpp main.cpp
#include <iostream>
#include <stdexcept>

int main() {
    try {
        throw std::runtime_error{"a value"};
    } catch (const std::exception& e) {
        std::cout << "caught by reference: " << e.what() << '\n';
    }

    try {
        throw 42;
    } catch (int code) {
        std::cout << "caught an int: " << code << '\n';
    }

    try {
        throw "a string literal";
    } catch (const char* text) {
        std::cout << "caught a const char*: " << text << '\n';
    }
}
```

```output
caught by reference: a value
caught an int: 42
caught a const char*: a string literal
```

C++ will throw anything, and that is not a licence to.

An `int` or a string literal carries no type information a generic handler can
use, and neither is a `std::exception`, so `catch (const std::exception&)` will
not catch them — in a real program they fly past every sensible handler and
terminate it.

Throwing `new MyError{...}` is worse still: the handler must `delete` it, and
along any path where it does not, the memory leaks.

Throw a value derived from `std::exception`. Catch by `const` reference.
## noexcept

```cpp main.cpp
#include <iostream>
#include <vector>

int safeSize(const std::vector<int>& values) noexcept {
    return static_cast<int>(values.size());
}

int main() {
    std::vector<int> values{1, 2, 3};

    std::cout << safeSize(values) << '\n';
    std::cout << noexcept(safeSize(values)) << '\n';
    std::cout << noexcept(values.at(0)) << '\n';
}
```

```output
3
1
0
```

`noexcept` is a **promise**, checked by the compiler only in the sense that it
trusts you. The `noexcept(expr)` operator asks whether an expression is declared
not to throw, which is how the library decides whether it can take a faster path.

Break the promise and `std::terminate` is called on the spot — the stack is not
unwound and no handler runs. That is strictly worse than the exception, so mark
a function `noexcept` only when it genuinely cannot throw.

The ones worth marking are destructors, which are already `noexcept` implicitly,
move constructors, which the library checks before deciding whether a vector can
move its elements on reallocation, and swap.

## assert, for your own bugs

```cpp main.cpp
#include <cassert>
#include <iostream>

int half(int value) {
    assert(value % 2 == 0 && "half() requires an even number");
    return value / 2;
}

int main() {
    std::cout << half(10) << '\n';
    std::cout << "half(3) would abort the program in a debug build\n";
}
```

```output
5
half(3) would abort the program in a debug build
```

An `assert` documents something you believe is always true. If it is false the
program prints the condition and aborts.

The `&& "message"` trick works because a string literal is always true, so the
condition is unchanged and the message appears in the output.

:::warning
`assert` disappears entirely when `NDEBUG` is defined, which release builds
normally do. Never use it to validate input, and never put a side effect inside
one — `assert(advance())` stops advancing in a release build.
:::

| | `assert` | exception |
| --- | --- | --- |
| Checks | a bug in your code | a failure from outside it |
| In a release build | removed | still there |
| Caller can recover | no | yes |
| On failure | aborts | unwinds to a handler |

## Why it works

`throw` copies or moves the exception object into storage the runtime owns, then
unwinds. That is why throwing a local is fine — the object is not on the stack
being destroyed — and why throwing a pointer to a local is not.

Deriving from `std::runtime_error` works because it stores the message in a
reference-counted string, which is what makes copying an exception during
unwinding safe and cheap. That is also why the base class is the right place to
put the message rather than a `std::string` member of your own.

`noexcept` changes the generated code: the compiler can skip unwinding tables
for that function, and the library can use `std::move_if_noexcept` to decide
whether moving elements is safe. A `noexcept` move constructor is the single
annotation with the largest measurable effect, because `std::vector` will copy
rather than move elements on reallocation when the move might throw.

## Common mistakes

**Throwing a bare `int` or string literal.** No handler for
`std::exception` catches it.

**Throwing `new MyError{...}`.** The handler has to delete it.

**Overriding `what()` to build a string.** It must not throw and must not
dangle.

**Marking a function `noexcept` that can throw.** The program terminates
instead of unwinding.

**Using `assert` to validate input.** It is gone in the release build.

**A message with no values in it.** "invalid argument" tells the next reader
nothing.

## Practice

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>

class ParseError : public std::runtime_error {
public:
    explicit ParseError(const std::string& text)
        : std::runtime_error{"cannot parse: " + text} {}
};

int main() {
    try {
        throw ParseError{"abc"};
    } catch (const std::runtime_error& e) {
        std::cout << "runtime_error handler: " << e.what() << '\n';
    } catch (const ParseError& e) {
        std::cout << "ParseError handler: " << e.what() << '\n';
    }
}
```

<details><summary>A derived exception, and the base handler listed first.</summary>

```output
main.cpp: In function 'int main()':
main.cpp:16:7: warning: exception of type 'ParseError' will be caught by earlier handler [-Wexceptions]
   16 |     } catch (const ParseError& e) {
      |       ^~~~~
main.cpp:14:7: note: for type 'std::runtime_error'
   14 |     } catch (const std::runtime_error& e) {
      |       ^~~~~
runtime_error handler: cannot parse: abc
```

The base handler caught it, and the message survived in full.

That is the part worth noticing. Catching by `const std::runtime_error&` does
**not** slice, because a reference binds to the real object — only catching by
value would have cut the derived part away. The message is intact here because
it was stored in the base class to begin with.

The `ParseError` handler below is still dead code, for the same reason as always:
the first matching handler wins. Put it first.

</details>

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

std::vector<int> parseAll(const std::vector<std::string>& inputs) {
    std::vector<int> results;
    for (const auto& input : inputs) {
        try {
            results.push_back(std::stoi(input));
        } catch (const std::invalid_argument&) {
            throw std::runtime_error{"bad input: " + input};
        }
    }
    return results;
}

int main() {
    try {
        auto good = parseAll({"1", "2"});
        std::cout << good.size() << " parsed\n";

        auto bad = parseAll({"1", "x", "3"});
        std::cout << "never reached\n";
    } catch (const std::exception& e) {
        std::cout << e.what() << '\n';
    }
}
```

<details><summary>Converting one exception type into another, with context added.</summary>

```output
2 parsed
bad input: x
```

This is the pattern worth keeping: catch a library exception at a boundary and
rethrow one that says what *your* code was doing.

`std::stoi` only knows it was given text it could not parse. The wrapper knows
which input of which list it was, and that is the information the caller needs.

The partially built `results` vector is destroyed during unwinding, so nothing
leaks and no half-filled result escapes. That is what makes this safe to do in a
loop.

</details>

:::keypoints
- Throw `std::runtime_error` or a type derived from it, with the failing value in
  the message.
- Derive your own exceptions from `std::runtime_error` and let it hold the
  message.
- Throw values, not pointers, and never a bare `int` or string literal.
- `noexcept` is a promise; breaking it terminates the program.
- `assert` is for your own bugs and vanishes in a release build.
:::
