---
title: C++ variables and const
description: Why an uninitialised variable is worse than a zero, what const actually promises, and when auto makes code clearer rather than vaguer.
kind: lesson
track: cpp
block: A · Getting started
order: 3
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-26
answer: A variable holds a value of a fixed type at a known place in memory. Unlike Java, a local variable has no default — reading one before you assign it is undefined behaviour, so always give it a value on the line that declares it.
faq:
  - question: What is in an uninitialised variable?
    answer: Whatever was in that memory. Reading it is undefined behaviour, not a guaranteed zero, and it often looks plausible — which is why the bug survives testing.
  - question: Should I use const everywhere?
    answer: Use it for anything you do not intend to change, which is most things. It documents the intent, lets the compiler check it, and enables optimisations.
  - question: When should I use auto?
    answer: When the type is obvious from the right-hand side or too long to be useful — an iterator, a lambda. Avoid it where the reader then has no idea what the type is.
  - question: What is the difference between const and constexpr?
    answer: const means it will not change. constexpr additionally means the value is known at compile time, so it can be used where a constant expression is required.
  - question: Why does the compiler not warn me about uninitialised variables?
    answer: It often does with -Wall, and it cannot always tell. The analysis is incomplete by nature, so the warning catches many cases and not all.
---

A variable has a type, a name and a place in memory. Give it a value on the same
line.

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    int count = 3;
    double price = 19.99;
    bool ready = true;
    char letter = 'A';
    std::string name = "ana";

    std::cout << count << ' ' << price << ' ' << ready << '\n';
    std::cout << letter << ' ' << name << '\n';
}
```

```output
3 19.99 1
A ana
```

`bool` prints as `1` rather than `true`, which catches everyone once.

## There is no default

This is the first real difference from Java, and it matters more than it sounds.

```cpp main.cpp
// flags: -Wall -Wextra
#include <iostream>

int main() {
    int uninitialised;
    std::cout << "reading it is undefined behaviour\n";
    std::cout << "so this page does not print the value\n";
    (void) uninitialised;
}
```

```output
reading it is undefined behaviour
so this page does not print the value
```

The value is deliberately not printed. An uninitialised local holds whatever was
in that memory, and reading it is **undefined behaviour** — not a zero, not a
random number, but a program the standard gives no meaning to.

The practical danger is that it usually looks reasonable. A stale zero from a
previous call reads as a perfectly plausible count, so the bug passes every test
and fails on a different machine.

:::warning
Always initialise. `int count = 0;` costs nothing and removes a whole class of
bug that is otherwise invisible.
:::

## Three ways to initialise

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    int a = 5;
    int b(5);
    int c{5};
    int zero{};

    std::cout << a << b << c << zero << '\n';

    std::vector<int> listed{1, 2, 3};
    std::vector<int> sized(3, 7);

    std::cout << listed.size() << ' ' << sized.size() << ' ' << sized[0] << '\n';
}
```

```output
5550
3 3 7
```

Something important is hiding in the vector lines. `std::vector<int> listed{1, 2, 3}`
makes a vector **of** 1, 2 and 3. `std::vector<int> sized(3, 7)` makes a vector of
**three sevens**.

Braces mean "these elements". Parentheses mean "these constructor arguments". For
a vector those are completely different things, and it is the most common
surprise in modern C++ initialisation.

`int zero{}` is value-initialisation: braces with nothing inside give the type's
zero. That is a tidy way to be explicit about starting at nothing.

Braces also refuse to narrow:

```cpp main.cpp
#include <iostream>

int main() {
    int fromParens(19.99);
    int fromBraces{19.99};

    std::cout << fromParens << fromBraces << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:5:20: error: narrowing conversion of '1.9989999999999998e+1' from 'double' to 'int' [-Wnarrowing]
    5 |     int fromBraces{19.99};
      |                    ^~~~~
```

`int fromParens(19.99)` silently truncates to 19. `int fromBraces{19.99}` is a
compile error.

That is a real argument for braces: they catch a lossy conversion that the older
forms accept without comment.

## const

```cpp main.cpp
#include <iostream>

int main() {
    const int maxUsers = 100;
    std::cout << maxUsers << '\n';

    maxUsers = 200;
}
```

```output
main.cpp: In function 'int main()':
main.cpp:7:14: error: assignment of read-only variable 'maxUsers'
    7 |     maxUsers = 200;
      |     ~~~~~~~~~^~~~~
```

`const` means this will not change, and the compiler holds you to it.

Use it for anything you do not intend to modify — which, in well-written C++, is
most things. It documents the intent, it is checked, and it lets the compiler
reason about the value.

## constexpr

```cpp main.cpp
#include <iostream>
#include <array>

constexpr int square(int n) {
    return n * n;
}

int main() {
    const int runtimeConst = 5;
    constexpr int compileTimeConst = 5;

    std::array<int, square(3)> fixed{};

    std::cout << runtimeConst << ' ' << compileTimeConst << '\n';
    std::cout << square(4) << ' ' << fixed.size() << '\n';
}
```

```output
5 5
16 9
```

`constexpr` is `const` plus a promise that the value is known **at compile time**.

That is what lets `square(3)` appear inside `std::array<int, N>`, where the size
has to be a constant expression. A plain `const int` computed from input could not
go there.

The same function works at run time too — `square(4)` printed 16 — so `constexpr`
widens where a function can be used rather than restricting it.

## auto

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>
#include <vector>

int main() {
    auto count = 3;
    auto price = 19.99;
    auto name = std::string{"ana"};

    std::vector<int> numbers{1, 2, 3};
    auto first = numbers.begin();

    std::map<std::string, std::vector<int>> grouped{{"a", {1, 2}}};
    for (const auto& [key, values] : grouped) {
        std::cout << key << " has " << values.size() << '\n';
    }

    std::cout << count << ' ' << price << ' ' << name << ' ' << *first << '\n';
}
```

```output
a has 2
3 19.99 ana 1
```

`auto` asks the compiler to work the type out from the right-hand side.

It earns its place where the type is long and says nothing — an iterator, a
lambda, the pair in that structured binding. `const auto& [key, values]` is far
clearer than spelling out `std::pair<const std::string, std::vector<int>>`.

It is a poor choice where the reader is then left guessing. `auto result =
process(input);` tells nobody anything.

Note `auto name = std::string{"ana"}` rather than `auto name = "ana"`. The second
would deduce `const char*`, not `std::string`, which is a common surprise.

## Why it works

A variable is a name the compiler attaches to a place — usually a slot in the
current function's stack frame.

Declaring one reserves the space. It does **not** write anything into it, which
is the whole explanation for the uninitialised case: the bytes already there are
whatever the last function to use that memory left behind.

Java zeroes fields because an object is allocated on the heap and zeroing is part
of allocation. C++ locals are on the stack, where zeroing would be a cost paid on
every function call for a value you are about to overwrite anyway. The language
chose not to charge for it.

```cpp main.cpp
#include <iostream>

int main() {
    int a = 1;
    int b = 2;

    std::cout << "a is at a lower or higher address than b: "
              << ((&a < &b) ? "lower" : "higher") << '\n';
    std::cout << "sizeof(a) is " << sizeof(a) << '\n';
    std::cout << "they are " << (reinterpret_cast<const char*>(&b)
                                 - reinterpret_cast<const char*>(&a) == 4
                                 || reinterpret_cast<const char*>(&a)
                                 - reinterpret_cast<const char*>(&b) == 4
                                 ? "4 bytes apart" : "not adjacent") << '\n';
}
```

```output
a is at a lower or higher address than b: higher
sizeof(a) is 4
they are 4 bytes apart
```

The addresses themselves are not printed, because they differ on every run. What
is printed is a **relationship** between them, which is stable — and it shows
that two locals really do sit next to each other in one frame.

The ordering of locals in a frame is not specified, which is why the first line
reports which way round it came out rather than claiming an order.

## Common mistakes

**Leaving a local uninitialised.** Undefined behaviour, and it often looks
plausible.

**`std::vector<int> v(3, 7)` when you meant `{3, 7}`.** Parentheses are
constructor arguments; braces are elements.

**`auto name = "ana"`.** That is a `const char*`, not a `std::string`.

**Not using `const`.** It costs nothing and is checked.

**Using `auto` where the type matters to the reader.** Spell it out.

**Expecting `bool` to print as `true`.** It prints `1` unless you use
`std::boolalpha`.

## Practice

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a{5};
    std::vector<int> b(5);

    std::cout << a.size() << ' ' << b.size() << '\n';
    std::cout << a[0] << ' ' << b[0] << '\n';
}
```

<details><summary>One brace, one parenthesis, one number each. What differs?</summary>

```output
1 5
5 0
```

`{5}` is a vector containing **one element**, the number 5.

`(5)` is a vector of **five elements**, each value-initialised to 0.

The same two characters change the meaning completely, and nothing warns you.
This is the single most quoted inconsistency in modern C++ initialisation, and
the rule to remember is: braces list elements, parentheses pass constructor
arguments.

</details>

```cpp main.cpp
#include <iostream>

int main() {
    const int limit = 10;
    int value = 5;
    const int& reference = value;

    std::cout << reference << '\n';
    value = 7;
    std::cout << reference << '\n';

    std::cout << limit << '\n';
}
```

<details><summary>A const reference to a non-const variable. Can the value change?</summary>

```output
5
7
10
```

Yes. `const int& reference` promises that **you will not change it through this
reference** — not that the value never changes.

`value = 7` went through the original name, which has no such promise, and the
reference saw the new value because it refers to the same object.

That distinction matters when a function takes `const std::string&`: it cannot
modify the string, and the caller still can. `const` describes the access path,
not the object.

</details>

:::keypoints
- A local has no default; reading one before assigning is undefined behaviour.
- Braces list elements, parentheses pass constructor arguments — `{5}` and `(5)`
  differ.
- Braces also refuse a narrowing conversion that the older forms accept.
- `const` means it will not change; `constexpr` adds that the value is known at
  compile time.
- `auto` is for types that are long and obvious, not for hiding what a variable
  is.
:::
