---
title: C++ if, else if and else
description: How C++ decides a branch, why any non-zero number counts as true, and the if with an initialiser that keeps a variable out of the enclosing scope.
kind: lesson
track: cpp
block: B · Control flow
order: 9
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: An if runs its block when the condition is true, and C++ treats any non-zero number or non-null pointer as true. That flexibility is why a single = inside an if compiles, and why -Wall is the thing that catches it.
faq:
  - question: Can I write if (count) in C++?
    answer: Yes. Any non-zero number, non-null pointer or non-empty optional converts to true. It is idiomatic for pointers and optionals, and less clear for plain numbers.
  - question: Why does if (x = 5) compile?
    answer: Because the assignment's value is 5, which converts to true. Unlike Java, C++ has no boolean-only rule here, so the compiler warning is your only protection.
  - question: What is if with an initialiser?
    answer: if (auto it = m.find(k); it != m.end()) declares the variable and tests it in one statement, and the variable goes out of scope at the end of the if. Added in C++17.
  - question: Should I always use braces?
    answer: Yes. A brace-less if governs exactly one statement, so a line added later looks like part of the branch and is not.
  - question: What is constexpr if?
    answer: if constexpr discards the branch not taken at compile time. It matters in templates, where the discarded branch need not even be valid for that type.
---

An `if` runs its block when the condition is true.

```cpp main.cpp
#include <iostream>

int main() {
    int score = 72;

    if (score >= 50) {
        std::cout << "pass\n";
    } else {
        std::cout << "fail\n";
    }
}
```

```output
pass
```

`else if` chains more tests. They are checked from the top, and the **first**
true one wins.

```cpp main.cpp
#include <iostream>

int main() {
    int score = 72;

    if (score >= 90) {
        std::cout << "distinction\n";
    } else if (score >= 50) {
        std::cout << "pass\n";
    } else {
        std::cout << "fail\n";
    }
}
```

```output
pass
```

So the order is part of the meaning. Put `score >= 50` first and a score of 95
also prints `pass`.

## Any non-zero value is true

This is the biggest difference from Java.

```cpp main.cpp
#include <iostream>
#include <optional>
#include <string>

int main() {
    int count = 3;
    int zero = 0;
    const char* text = "hello";
    const char* nothing = nullptr;
    std::optional<int> present = 7;
    std::optional<int> absent;

    if (count) std::cout << "a non-zero number is true\n";
    if (!zero) std::cout << "zero is false\n";
    if (text) std::cout << "a non-null pointer is true\n";
    if (!nothing) std::cout << "nullptr is false\n";
    if (present) std::cout << "an optional with a value is true\n";
    if (!absent) std::cout << "an empty optional is false\n";
}
```

```output
a non-zero number is true
zero is false
a non-null pointer is true
nullptr is false
an optional with a value is true
an empty optional is false
```

For pointers and optionals this is idiomatic and reads well. For plain numbers it
is less clear than `if (count > 0)`, and it is the reason the next section exists.

## The single = trap

```cpp main.cpp
// flags: -Wall -Wextra
#include <iostream>

int main() {
    int score = 72;

    if (score = 0) {
        std::cout << "never printed\n";
    }

    std::cout << "score is now " << score << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:7:15: warning: suggest parentheses around assignment used as truth value [-Wparentheses]
    7 |     if (score = 0) {
      |         ~~~~~~^~~
score is now 0
```

The assignment compiled, destroyed the value, and the branch did not run.

Java rejects this outright because a condition there must be `bool`. C++ accepts
it, so **the warning is your only protection** — one more reason `-Wall` belongs
in every command.

Some codebases write the condition backwards — `if (0 == score)` — so that a
single `=` fails to compile. It works and most people find it harder to read; the
warning is the better answer.

## Braces

```cpp main.cpp
#include <iostream>

int main() {
    int score = 3;

    if (score > 10)
        std::cout << "high\n";
        std::cout << "this is not part of the if\n";
}
```

```output
this is not part of the if
```

A brace-less `if` governs exactly one statement — the next one. Indentation has no
say.

Always write the braces. The cost is two characters and it removes the bug
entirely.

## if with an initialiser

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apples", 3}};

    if (auto found = stock.find("apples"); found != stock.end()) {
        std::cout << "apples: " << found->second << '\n';
    }

    if (auto found = stock.find("plums"); found != stock.end()) {
        std::cout << "never printed\n";
    } else {
        std::cout << "plums not stocked\n";
    }

    std::cout << "found is out of scope here\n";
}
```

```output
apples: 3
plums not stocked
found is out of scope here
```

`if (init; condition)` declares a variable and tests it in one statement, and the
variable disappears at the end of the `if`.

This is the single most useful small feature C++17 added. Without it, `found`
would have to be declared in the enclosing scope, where it outlives its purpose
and can be used by mistake.

The same form works on `switch`.

## if constexpr

```cpp main.cpp
#include <iostream>
#include <string>
#include <type_traits>

template <typename T>
void describe(const T& value) {
    if constexpr (std::is_integral_v<T>) {
        std::cout << value << " is a whole number\n";
    } else if constexpr (std::is_floating_point_v<T>) {
        std::cout << value << " is a decimal\n";
    } else {
        std::cout << value << " is something else\n";
    }
}

int main() {
    describe(42);
    describe(3.5);
    describe(std::string{"text"});
}
```

```output
42 is a whole number
3.5 is a decimal
text is something else
```

`if constexpr` decides at **compile time** and discards the branch not taken.

In a template that matters for more than speed: the discarded branch does not
even have to be valid for that type. With a plain `if`, every branch must compile
for every type, which is why this feature exists.

## Why it works

A condition is an expression, and `if` asks one question: does it convert to
`true`?

The conversion rules are what make C++ different from Java here. A number
converts to `false` when it is zero; a pointer when it is null; a class type when
it defines `explicit operator bool()`, which is what `std::optional`,
`std::unique_ptr` and the stream types all do.

That is why `if (std::cin >> value)` works. The stream has a conversion to `bool`
that reports whether it is still good — so the read and the check are one
expression.

The cost is that `if (x = 5)` is a legal condition. The language chose
flexibility and left the mistake to the warning.

## Picking a value

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    int score = 72;

    std::string label = score >= 50 ? "pass" : "fail";
    std::cout << label << '\n';

    std::cout << "You " << (score >= 50 ? "passed" : "failed") << ".\n";

    const int limit = score > 100 ? 100 : score;
    std::cout << limit << '\n';
}
```

```output
pass
You passed.
72
```

The conditional operator picks a value. It is also the only way to initialise a
`const` from a choice, since there is no second chance to assign one.

## Common mistakes

**A single `=` in a condition.** It assigns, and the branch usually does not run.
Compile with `-Wall`.

**Dropping the braces, then adding a line.** The new line is outside the branch.

**A semicolon after the condition.** `if (x > 5);` has an empty body and the
block below always runs.

**`if (pointer)` when you meant `if (*pointer)`.** The first tests whether the
pointer is set; the second reads what it points at.

**Comparing doubles with `==`.** Use a tolerance.

**A broad test above a narrow one.** The narrow branch becomes unreachable with
no warning.

## Practice

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    std::string text = "0";

    if (text) {
        std::cout << "a std::string is always true\n";
    }

    if (!text.empty()) {
        std::cout << "and this is the question you meant\n";
    }
}
```

<details><summary>Does a std::string convert to bool?</summary>

```output
main.cpp: In function 'int main()':
main.cpp:7:9: error: could not convert 'text' from 'std::string' {aka 'std::__cxx11::basic_string<char>'} to 'bool'
    7 |     if (text) {
      |         ^~~~
      |         |
      |         std::string {aka std::__cxx11::basic_string<char>}
```

No, and that is deliberate.

`std::string` has no conversion to `bool`, so the compiler refuses rather than
guessing whether you meant "not empty" or "not null". The string `"0"` is not
empty and is not false either — it simply does not answer that question.

Compare that with `std::optional` and the smart pointers, which do define the
conversion because for them "has a value" is unambiguous.

Use `text.empty()` for a string. The compiler will not let you do anything else.

</details>

```cpp main.cpp
#include <iostream>

int main() {
    int a = 5;

    if (a > 0)
        if (a > 10)
            std::cout << "big\n";
    else
        std::cout << "which if owns this else?\n";
}
```

<details><summary>The else lines up with the outer if. Which one owns it?</summary>

```output
which if owns this else?
```

The inner one. An `else` belongs to the nearest `if` above it that does not
already have one, and the indentation is ignored.

So this reads: if `a` is positive, print `big` when it is over 10 and otherwise
print the question. With `a = 5` the inner condition is false, so the `else` ran.

Had the `else` belonged to the outer `if` as the layout suggests, nothing would
have printed.

This is identical to the Java case, and the fix is the same: braces.

</details>

:::keypoints
- The first true branch wins, so the order of an `else if` chain is part of its
  meaning.
- Any non-zero number, non-null pointer or engaged optional converts to `true`.
- `if (x = 5)` compiles; `-Wall` is what catches it.
- `if (init; condition)` keeps the variable inside the `if` — use it with
  `find`.
- `if constexpr` discards the untaken branch at compile time, which matters in
  templates.
:::
