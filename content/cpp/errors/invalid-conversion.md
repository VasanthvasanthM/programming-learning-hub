---
title: "C++: invalid conversion from ... to ..."
description: The const that cannot be thrown away, why a string literal is not a char*, and the pointer conversions C allowed and C++ refuses.
kind: error
track: cpp
slug: invalid-conversion
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: The compiler will not convert between those two types silently. Most often it is const being dropped, a string literal assigned to a char*, or a void* that C would have converted for you.
related:
  - passing-const-discards-qualifiers
  - narrowing-conversion
  - no-matching-function
  - no-match-for-operator
faq:
  - question: Why can I not assign a string literal to a char*?
    answer: Because a literal lives in read-only memory and its type is const char[N]. Writing through a char* to it would be undefined behaviour, so C++ refuses the conversion.
  - question: Why does this compile in C?
    answer: C allows a void* to convert to any object pointer and was historically lax about const on literals. C++ tightened both, which is why old C examples do not compile here.
  - question: How do I convert deliberately?
    answer: static_cast for related types, and nothing at all for unrelated ones. If you reach for reinterpret_cast you are telling the compiler to stop checking.
  - question: What about malloc?
    answer: In C++ it needs a cast, because void* does not convert implicitly. That is a sign to use new, or better a container, instead.
  - question: Is char* to const char* allowed?
    answer: Yes. Adding const is always safe and implicit. Only removing it needs a cast, and removing it is usually wrong.
---

```cpp main.cpp
#include <iostream>

void shout(char* text) {
    std::cout << text << '\n';
}

int main() {
    shout("hello");
}
```

```output
main.cpp: In function 'int main()':
main.cpp:8:11: warning: ISO C++ forbids converting a string constant to 'char*' [-Wwrite-strings]
    8 |     shout("hello");
      |           ^~~~~~~
hello
```

A string literal has type `const char[6]`, which decays to `const char*`. The
parameter asks for `char*`, which would allow writing to it.

The literal lives in read-only memory, so that write would be undefined
behaviour. C++ refuses the conversion rather than let you try.

## Fix · add the const

```cpp main.cpp
#include <iostream>
#include <string>
#include <string_view>

void takesConstChar(const char* text) {
    std::cout << text << '\n';
}

void takesStringView(std::string_view text) {
    std::cout << text << " (" << text.size() << ")\n";
}

int main() {
    takesConstChar("a literal");

    std::string owned = "a std::string";
    takesConstChar(owned.c_str());

    takesStringView("a literal");
    takesStringView(owned);
}
```

```output
a literal
a std::string
a literal (9)
a std::string (13)
```

`const char*` accepts both a literal and `c_str()`.

In new code, `std::string_view` is better still: it takes a literal, a
`std::string` or a `char` array, carries the length, and allocates nothing.

| Direction | Allowed |
| --- | --- |
| `char*` to `const char*` | yes, implicitly |
| `const char*` to `char*` | **no** |
| `char*` to `std::string` | yes |
| `const char*` to `std::string_view` | yes |
| `std::string` to `const char*` | with `.c_str()` |

Adding `const` is always safe. Removing it is what this error exists to stop.

## Cause 2 · void* from C

```cpp main.cpp
#include <cstdlib>
#include <iostream>

int main() {
    void* raw = std::malloc(sizeof(int) * 3);

    int* values = static_cast<int*>(raw);
    values[0] = 7;

    std::cout << values[0] << '\n';
    std::free(raw);

    std::cout << "in C, int* values = malloc(...) needs no cast\n";
}
```

```output
7
in C, int* values = malloc(...) needs no cast
```

In C, `void*` converts to any object pointer implicitly, so `malloc` is assigned
straight to a typed pointer. C++ removed that conversion, so the same line is an
invalid conversion error.

The cast above makes it compile. Needing it at all is the signal: in C++, use
`new`, or a `std::vector`, and let the type be known throughout.

## Cause 3 · an int where a pointer belongs

```cpp main.cpp
#include <iostream>

void takesPointer(int* value) {
    if (value != nullptr) {
        std::cout << *value << '\n';
    } else {
        std::cout << "null\n";
    }
}

int main() {
    int number = 42;

    takesPointer(&number);
    takesPointer(nullptr);

    std::cout << "takesPointer(42) and takesPointer(0) are both errors\n";
}
```

```output
42
null
takesPointer(42) and takesPointer(0) are both errors
```

`takesPointer(42)` is an invalid conversion from `int` to `int*`. So is `0` in
C++11 and later, which is why `nullptr` exists.

The old `NULL` was a macro for `0`, which made it ambiguous between a pointer and
an integer and caused a class of overload-resolution bugs. `nullptr` has its own
type and converts to any pointer and to nothing else.

## Cause 4 · unrelated class pointers

```cpp main.cpp
#include <iostream>

struct Base {
    int id = 1;
    virtual ~Base() = default;
};

struct Derived : Base {
    int extra = 2;
};

struct Unrelated {
    int other = 3;
};

int main() {
    Derived derived;

    Base* asBase = &derived;
    std::cout << asBase->id << '\n';

    Derived* back = dynamic_cast<Derived*>(asBase);
    std::cout << (back != nullptr) << ' ' << back->extra << '\n';

    std::cout << "Unrelated* u = asBase; is an invalid conversion\n";
}
```

```output
1
1 2
Unrelated* u = asBase; is an invalid conversion
```

Derived to base converts implicitly, because every `Derived` **is** a `Base`.
Base to derived needs `dynamic_cast`, which returns null if the object is not
really of that type.

Between unrelated types there is no conversion at all, and that is the error.
`reinterpret_cast` would silence it and produce a pointer that lies about what it
points at.

| Cast | Use |
| --- | --- |
| implicit | derived to base, adding `const` |
| `static_cast` | base to derived when you know, numeric conversions, `void*` back |
| `dynamic_cast` | base to derived when you need checking |
| `const_cast` | an old C API that takes `char*` and does not write |
| `reinterpret_cast` | reading raw bytes, and almost nothing else |

## How to fix it, in 20 seconds

1. Read the two types in the error. One of them is usually `const`.
2. Dropping `const`? Add `const` to the parameter instead.
3. A string literal? The parameter wants `const char*` or `std::string_view`.
4. A `void*` from `malloc`? Use `new` or a container; if you must,
   `static_cast`.
5. `0` or `NULL` where a pointer belongs? Write `nullptr`.
6. Unrelated class types? There is no conversion. Rethink, rather than reaching
   for `reinterpret_cast`.
