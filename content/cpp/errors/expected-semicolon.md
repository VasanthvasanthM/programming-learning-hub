---
title: "C++: expected ';' before ..."
description: Why the compiler points at the line after your mistake, the five places a semicolon is required, and the one declaration everybody forgets to end.
kind: error
track: cpp
slug: expected-semicolon
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: The semicolon is missing on the line above the one reported. C++ statements end in a semicolon, and so do class and struct declarations — the closing brace of a class is not the end of it.
related:
  - not-declared-in-this-scope
  - expected-unqualified-id
  - does-not-name-a-type
faq:
  - question: Why does it blame the next line?
    answer: Because the compiler reads tokens in order and only notices something is wrong when it meets a token that cannot follow. That token is usually the first one on the next line.
  - question: Does a class declaration need a semicolon?
    answer: Yes. class Foo { }; ends with one, unlike a function. It is the single most common source of this error.
  - question: What about a function definition?
    answer: No semicolon after the closing brace. A function declaration without a body does need one.
  - question: Why do I get dozens of errors from one missing semicolon?
    answer: Because the compiler resynchronises by guessing, and the guesses are wrong for a while. Fix the first error and recompile before reading the rest.
  - question: Is a semicolon needed after a namespace?
    answer: No. Namespaces, function definitions and the blocks of if, for and while end with a plain closing brace.
---

```cpp main.cpp
#include <iostream>

int main() {
    int count = 1
    std::cout << count << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:5:5: error: expected ',' or ';' before 'std'
    5 |     std::cout << count << '\n';
      |     ^~~
```

The mistake is on line 4 and the compiler reports line 5.

That is not a bug. After `int count = 1` the compiler is still waiting to see how
the declaration ends — another variable after a comma, or a semicolon. The next
thing it finds is `std`, which can be neither, so that is where it stops.

**Read the line above the one in the message.**

## Cause 1 · a statement with no semicolon

Every statement ends in one: declarations, assignments, expressions, `return`,
`break`, `continue`, `throw`.

```cpp main.cpp
#include <iostream>

int main() {
    int a = 1;
    int b = 2;
    std::cout << a + b << '\n';
    return 0;
}
```

```output
3
```

## Cause 2 · the class declaration

```cpp main.cpp
#include <iostream>

struct Point {
    int x = 0;
    int y = 0;
}

int main() {
    Point p;
    std::cout << p.x << '\n';
}
```

```output
main.cpp:6:2: error: expected ';' after struct definition
    6 | }
      |  ^
      |  ;
```

`struct Point { ... }` needs a trailing semicolon. GCC 16 says so in as many
words and points at the closing brace.

Older compilers did not. Without the semicolon the declaration is unfinished, so
`int main` reads as the **name of a variable** of type `Point` — and the error
you get is `expected initializer before 'int'`, pointing at a function that is
perfectly correct. If you meet that wording, look at the class above it.

| Ends with `;` | Does not |
| --- | --- |
| `class X { };` | a function definition |
| `struct X { };` | `namespace X { }` |
| `enum class X { };` | `if`, `for`, `while` blocks |
| a function **declaration** | `extern "C" { }` |

## Cause 3 · the last member of a class

```cpp main.cpp
#include <iostream>
#include <string>

class Person {
public:
    std::string name
    int age = 0;
};

int main() {
    Person p;
    std::cout << p.age << '\n';
}
```

```output
main.cpp:6:17: error: expected ';' at end of member declaration
    6 |     std::string name
      |                 ^~~~
      |                     ;
```

Inside a class the message is better: GCC names the missing character and shows
where to put it.

## Cause 4 · a macro with a semicolon in it

```cpp main.cpp
#include <iostream>

#define SIZE 10;

int main() {
    int values[SIZE];
    std::cout << sizeof(values) / sizeof(values[0]) << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:3:16: error: expected ']' before ';' token
    3 | #define SIZE 10;
      |                ^
main.cpp:6:16: note: in expansion of macro 'SIZE'
    6 |     int values[SIZE];
      |                ^~~~
main.cpp:6:20: error: expected primary-expression before ']' token
    6 |     int values[SIZE];
      |                    ^
main.cpp:7:25: error: 'values' was not declared in this scope
    7 |     std::cout << sizeof(values) / sizeof(values[0]) << '\n';
      |                         ^~~~~~
```

The macro pasted `10;` into the middle of an expression. The `note:` line naming
the macro is the clue, and it is why `constexpr int size = 10;` is better than a
macro in every case.

## How to fix it, in 20 seconds

1. Go to the line **above** the one in the error message.
2. If it is the closing brace of a `class`, `struct` or `enum`, add `;` after it.
3. If it is a statement, add `;` at the end.
4. Recompile before reading any other error — one missing semicolon produces
   many.
