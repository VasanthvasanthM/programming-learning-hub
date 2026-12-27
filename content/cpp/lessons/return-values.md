---
title: C++ return values
description: Why returning a vector by value is not slow, what std::optional is for, and the two returns that hand back something already destroyed.
kind: lesson
track: cpp
block: D · Functions
order: 25
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Return by value, including containers — the compiler builds the result directly in the caller, so there is no copy. Return a reference only to something that outlives the call, and use std::optional when there may be no answer.
faq:
  - question: Is returning a vector by value slow?
    answer: No. The compiler constructs it in the caller's storage, so nothing is copied. Returning by value is the default advice.
  - question: When should I return a reference?
    answer: Only when it refers to something that outlives the call, such as an element of a container the caller owns. Never to a local.
  - question: What does auto as a return type do?
    answer: It deduces the type from the return statements. Useful for long types and unreadable in an interface, because the caller cannot see what they get.
  - question: How do I return nothing meaningful?
    answer: std::optional<T> for a value that may be absent, std::expected<T, E> in C++23 when you also want a reason, or a struct when there are several things to report.
  - question: What is [[nodiscard]] for?
    answer: It makes the compiler warn when a caller ignores the result. Put it on any function whose return value is the point of calling it.
---

Return by value. Including containers.

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

std::vector<int> firstFew(int count) {
    std::vector<int> values;
    for (int i = 1; i <= count; ++i) {
        values.push_back(i);
    }
    return values;
}

std::string nameFor(int code) {
    if (code == 1) {
        return "one";
    }
    return "unknown";
}

int main() {
    auto values = firstFew(4);
    std::cout << values.size() << ' ' << values.back() << '\n';
    std::cout << nameFor(1) << ' ' << nameFor(9) << '\n';
}
```

```output
4 4
one unknown
```

That vector was not copied. The compiler built it directly in the caller's
storage, a transformation it has been allowed to make since C++11 and is
required to make for a temporary since C++17.

The old advice to return through an out-parameter is obsolete. Return the
object.

## Every path must return

```cpp main.cpp
// flags: -Wall
#include <iostream>

int classify(int value) {
    if (value > 0) {
        return 1;
    } else if (value < 0) {
        return -1;
    }
}

int main() {
    std::cout << classify(5) << '\n';
}
```

```output
main.cpp: In function 'int classify(int)':
main.cpp:10:1: warning: control reaches end of non-void function [-Wreturn-type]
   10 | }
      | ^
1
```

A warning, not an error. The program ran because the call happened to take a
branch that does return.

:::warning
Falling off the end of a non-`void` function is undefined behaviour. GCC
compiles the fall-through into an illegal instruction, so a call that reaches it
kills the program with no output at all. There is no output block for that case
on this page, because there is no correct output. Always compile with `-Wall`.
:::

Add the missing `return 0;` and the warning goes away. Treat `-Wreturn-type` as
an error in any project you control.

## When there may be no answer

```cpp main.cpp
#include <iostream>
#include <optional>
#include <string>
#include <vector>

std::optional<int> findFirstEven(const std::vector<int>& values) {
    for (int value : values) {
        if (value % 2 == 0) {
            return value;
        }
    }
    return std::nullopt;
}

int main() {
    std::vector<int> withEven{1, 4, 7};
    std::vector<int> withoutEven{1, 3, 7};

    auto found = findFirstEven(withEven);
    std::cout << found.has_value() << ' ' << *found << '\n';
    std::cout << found.value() << '\n';

    auto missing = findFirstEven(withoutEven);
    std::cout << missing.has_value() << '\n';
    std::cout << missing.value_or(-1) << '\n';

    if (auto result = findFirstEven(withEven)) {
        std::cout << "found " << *result << '\n';
    }
}
```

```output
1 4
4
0
-1
found 4
```

`std::optional<int>` is "an int, or nothing", and the absence is part of the
type rather than a magic value like `-1` or `npos`.

| Call | Missing value |
| --- | --- |
| `*opt` | undefined behaviour |
| `opt.value()` | throws `std::bad_optional_access` |
| `opt.value_or(x)` | gives `x` |
| `if (opt)` | `false` |

The `if (auto result = ...)` form is the one to write: it checks and unpacks in
one line, and `result` does not exist outside the `if`.

:::warning
`*opt` on an empty optional is undefined behaviour, exactly like `vector[i]` out
of range. Check first, or use `value()` and let it throw.
:::

## Returning a reference

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

std::string& firstOf(std::vector<std::string>& names) {
    return names.front();
}

int main() {
    std::vector<std::string> names{"ana", "bo"};

    firstOf(names) = "changed";
    std::cout << names[0] << '\n';

    const std::string& readOnly = firstOf(names);
    std::cout << readOnly << '\n';
}
```

```output
changed
changed
```

`firstOf` returns a reference to an element the **caller** owns, so it is still
alive after the call. That is what makes `firstOf(names) = "changed"` work — the
assignment goes through the reference into the vector.

This is how `operator[]` and `at()` are written, and it is the only situation in
which returning a reference is safe: the thing referred to outlives the call.

```cpp main.cpp
// flags: -Wall
#include <iostream>
#include <string>

const std::string& dangling() {
    std::string local = "destroyed on return";
    return local;
}

int main() {
    std::cout << "dangling() returns a reference to a destroyed local,\n";
    std::cout << "so this page never calls it\n";
}
```

```output
main.cpp: In function 'const std::string& dangling()':
main.cpp:7:12: warning: reference to local variable 'local' returned [-Wreturn-local-addr]
    7 |     return local;
      |            ^~~~~
main.cpp:6:17: note: declared here
    6 |     std::string local = "destroyed on return";
      |                 ^~~~~
dangling() returns a reference to a destroyed local,
so this page never calls it
```

The compiler spotted it. `local` is destroyed when the function returns, so the
reference refers to memory that no longer holds a string.

The page does not call the function, because reading a dangling reference is
undefined behaviour and no output would be correct.
## Several things at once

```cpp main.cpp
#include <iostream>
#include <string>

struct ParseResult {
    bool ok;
    int value;
    std::string error;
};

ParseResult parse(const std::string& text) {
    try {
        return {true, std::stoi(text), ""};
    } catch (const std::exception&) {
        return {false, 0, "not a number"};
    }
}

int main() {
    auto good = parse("42");
    std::cout << good.ok << ' ' << good.value << '\n';

    auto [ok, value, error] = parse("x");
    std::cout << ok << ' ' << error << '\n';
}
```

```output
1 42
0 not a number
```

A struct with named fields is the general answer to "return more than one
thing". A `std::pair` or `std::tuple` would work and would read as `.first` and
`.second` at every call.

Structured bindings unpack either, so the struct costs nothing in brevity and
gains a name for each field.

## [[nodiscard]]

```cpp main.cpp
// flags: -Wall
#include <iostream>

[[nodiscard]] bool saveTo(const char* path) {
    return path != nullptr;
}

int main() {
    saveTo("out.txt");
    std::cout << "the call above ignored a result that matters\n";
}
```

```output
main.cpp: In function 'int main()':
main.cpp:9:11: warning: ignoring return value of 'bool saveTo(const char*)', declared with attribute 'nodiscard' [-Wunused-result]
    9 |     saveTo("out.txt");
      |     ~~~~~~^~~~~~~~~~~
main.cpp:4:20: note: declared here
    4 | [[nodiscard]] bool saveTo(const char* path) {
      |                    ^~~~~~
the call above ignored a result that matters
```

Without the attribute, discarding that `bool` is silent. With it, the compiler
tells you at every call that forgets.

Put `[[nodiscard]]` on anything whose return value is the reason for calling it:
a function reporting success, a `find`, a pure computation. The standard library
marks `empty()` this way, which is how people discover it does not mean "clear
it".

## auto as a return type

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

auto makeLookup() {
    return std::map<std::string, int>{{"apples", 3}};
}

auto doubled(int n) -> int {
    return n * 2;
}

int main() {
    auto lookup = makeLookup();
    std::cout << lookup.at("apples") << '\n';
    std::cout << doubled(21) << '\n';
}
```

```output
3
42
```

`auto` deduces the return type from the `return` statements, and all of them
must agree.

It is a real help for a type that is long to write, and a real harm in a public
interface — a reader of the declaration cannot see what they get. The
`-> int` form is a trailing return type, which is mostly used in templates where
the type depends on the parameters.

Use a concrete type in anything other code includes.

## Why it works

A function returning by value does not build the object and copy it out. The
caller passes a hidden pointer to storage it has already set aside, and the
function constructs the result there directly.

That is why `return values;` moves nothing and copies nothing, and why the old
out-parameter idiom buys nothing today:

| Return | What actually happens |
| --- | --- |
| `return std::vector<int>{1, 2};` | built in the caller's storage, guaranteed |
| `return values;` where `values` is a local | built there too, in practice |
| `return reference;` | a pointer is returned |
| `return local_reference;` | a pointer to destroyed storage |

`main` is the exception to the "every path must return" rule, and `void`
functions may use a bare `return;` to leave early.

## Common mistakes

**Missing a `return` on one branch.** Undefined behaviour; `-Wall` warns.

**Returning a reference or pointer to a local.** Dangling.

**Returning `-1` or `npos` to mean "nothing".** Use `std::optional`.

**Dereferencing an empty optional.** Check it, or call `value()`.

**`auto` in a header's public interface.** The caller cannot see the type.

**Returning through an out-parameter to avoid a copy.** There is no copy to
avoid.

## Practice

```cpp main.cpp
#include <iostream>
#include <optional>
#include <string>

std::optional<std::string> nameFor(int code) {
    if (code == 1) {
        return "one";
    }
    return {};
}

int main() {
    std::cout << nameFor(1).value_or("none") << '\n';
    std::cout << nameFor(2).value_or("none") << '\n';
    std::cout << nameFor(2).has_value() << '\n';
}
```

<details><summary>What does a bare return {} give an optional return type?</summary>

```output
one
none
0
```

An empty optional. `return {};` value-initialises the return type, and for a
`std::optional` that is the empty state — the same thing `std::nullopt` says
explicitly.

`std::nullopt` is clearer and is what to write in code a stranger will read.
`return {};` is common and worth recognising.

Note that `return "one";` worked without naming the type: the optional was
constructed from the string literal implicitly, which is one of the conveniences
that makes `std::optional` pleasant to return.

</details>

```cpp main.cpp
#include <iostream>
#include <vector>

std::vector<int>& grow(std::vector<int>& values) {
    values.push_back(values.size() + 1);
    return values;
}

int main() {
    std::vector<int> values{1};

    grow(grow(grow(values)));

    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';
    std::cout << (&values == &grow(values)) << '\n';
}
```

<details><summary>Three nested calls on one vector. Is this safe?</summary>

```output
1 2 3 4 
1
```

It is safe, and the last line shows why: every call returned a reference to
the **caller's** vector, so all four pushes landed in the same object.

Returning `T&` to enable chaining is a real pattern — it is how `std::cout <<`
and most builder interfaces work.

The last line compares the caller's address with the address of what `grow`
returned, and prints 1 because they are the same object. The addresses
themselves are not printed: they differ on every run, and every output block on
this site is compared byte for byte.

That comparison also called `grow` once more, which is why it is the last thing
the example does.

</details>

:::keypoints
- Return containers by value; the compiler builds them in the caller's storage.
- Every path of a non-`void` function must return — compile with `-Wall`.
- `std::optional<T>` expresses "there may be no answer" in the type.
- Return a reference only to something that outlives the call.
- `[[nodiscard]]` makes ignoring a result a warning instead of a silent bug.
:::
