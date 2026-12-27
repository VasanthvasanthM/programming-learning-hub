---
title: C++ functions
description: How to define and call one, why the compiler insists it is declared before you use it, and what a header file is actually for.
kind: lesson
track: cpp
block: D · Functions
order: 23
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A function needs a return type, a name, a parameter list and a body. The compiler reads the file top to bottom, so a function must be declared before the line that calls it — which is why declarations and header files exist.
faq:
  - question: Why does my function have to be above main?
    answer: Because the compiler processes the file in order and will not call a name it has not seen. Either define it above the call, or write a declaration above and the definition anywhere.
  - question: What is the difference between a declaration and a definition?
    answer: A declaration gives the name, parameters and return type, ending in a semicolon. A definition adds the body. You may declare a function many times and define it once.
  - question: What goes in a header file?
    answer: Declarations. Each .cpp file includes the header so it knows what exists, and exactly one .cpp file defines each function.
  - question: Does main need a return statement?
    answer: No. main is the one function allowed to fall off the end, and that counts as return 0. Every other non-void function must return.
  - question: Can two functions have the same name?
    answer: Yes, if their parameters differ. That is overloading, and the compiler picks by the argument types at each call.
---

A function has a return type, a name, parameters and a body.

```cpp main.cpp
#include <iostream>

int addUp(int a, int b) {
    return a + b;
}

void announce(const std::string& text) {
    std::cout << "-- " << text << '\n';
}

int main() {
    announce("starting");
    std::cout << addUp(2, 3) << '\n';
    announce("done");
}
```

```output
-- starting
5
-- done
```

`void` means the function returns nothing. Every other return type means the
function **must** return a value on every path.

Note that `announce` compiled without including `<string>`. That is an accident
of `<iostream>` pulling it in, not something to rely on — include what you use.

## Declared before used

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << addUp(2, 3) << '\n';
}

int addUp(int a, int b) {
    return a + b;
}
```

```output
main.cpp: In function 'int main()':
main.cpp:4:18: error: 'addUp' was not declared in this scope
    4 |     std::cout << addUp(2, 3) << '\n';
      |                  ^~~~~
```

The function is right there in the file, and the compiler still refuses.

A C++ compiler reads a translation unit **in order**. At line 4 it has never
heard of `addUp`, so it cannot check the call, and it stops.

## The fix: a declaration

```cpp main.cpp
#include <iostream>

int addUp(int a, int b);

int main() {
    std::cout << addUp(2, 3) << '\n';
}

int addUp(int a, int b) {
    return a + b;
}
```

```output
5
```

`int addUp(int a, int b);` is a **declaration**: the name, the parameters, the
return type, and a semicolon where the body would be.

That is all the compiler needs in order to check the call. The linker finds the
body afterwards.

| | Declaration | Definition |
| --- | --- | --- |
| Ends in | `;` | `}` |
| Has a body | no | yes |
| How many allowed | as many as you like | exactly one |
| Needed before a call | yes | no |

The parameter names in a declaration are optional and purely documentation —
`int addUp(int, int);` declares the same function.

## Headers

```cpp main.cpp
#include <iostream>
#include "maths.h"

int main() {
    std::cout << addUp(2, 3) << '\n';
    std::cout << square(4) << '\n';
}

// === file: maths.h ===
#pragma once

int addUp(int a, int b);
int square(int n);

// === file: maths.cpp ===
#include "maths.h"

int addUp(int a, int b) {
    return a + b;
}

int square(int n) {
    return n * n;
}
```

```output
5
16
```

Three files. The header holds the **declarations**, `maths.cpp` holds the
definitions, and `main.cpp` includes the header so it knows what exists.

`#include` is a literal text paste performed before compilation, so including a
header twice would declare everything twice. `#pragma once` tells the compiler to
paste a file at most once per translation unit, and every header should start
with it.

:::note
The old form of the same guard is a trio of `#ifndef MATHS_H` / `#define
MATHS_H` / `#endif` lines wrapping the whole header. `#pragma once` is not in the
standard but every compiler in use supports it, and it cannot be got wrong.
:::

## Defining it twice

```cpp main.cpp
#include <iostream>
#include "maths.h"

int main() {
    std::cout << addUp(2, 3) << '\n';
}

// === file: maths.h ===
#pragma once

int addUp(int a, int b) {
    return a + b;
}
```

```output
5
```

That works, and it is a trap waiting for the second `.cpp` file.

A function **definition** in a header is pasted into every file that includes it,
so two includes mean two definitions and the linker rejects the program. With
one file there is no second include and nothing goes wrong yet.

The ways out are to put definitions in a `.cpp` file, or to mark the function
`inline`, which tells the linker that identical copies are expected and it should
keep one.
```cpp main.cpp
#include <iostream>
#include "maths.h"

int main() {
    std::cout << addUp(2, 3) << '\n';
    std::cout << describe() << '\n';
}

// === file: maths.h ===
#pragma once
#include <string>

inline int addUp(int a, int b) {
    return a + b;
}

inline std::string describe() {
    return "defined in the header, marked inline";
}
```

```output
5
defined in the header, marked inline
```

`inline` is how header-only libraries work. It no longer means "paste this in
rather than calling it" — the compiler decides that for itself — it means "this
definition may appear in several files and they are all the same".

## main is special

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "no return statement here\n";
}
```

```output
no return statement here
```

`main` returns `int` and this one returns nothing, which for `main` alone is
defined to mean `return 0`.

Writing `return 0;` is fine and common. Writing `void main()` is not C++ and
some compilers reject it outright.

:::warning
Every other non-`void` function must return on every path. Falling off the end
is undefined behaviour, and GCC compiles the fall-through into a trap
instruction — the program dies with no output at all rather than returning
something wrong. Compile with `-Wall` and the warning tells you first.
:::

## Why it works

A declaration gives the compiler a **signature**: the name, the parameter types
and the return type. That is enough to check your call, convert the arguments and
emit a call instruction to a name it leaves unresolved.

The linker then matches those unresolved names against the definitions in the
other object files. If none matches you get `undefined reference`; if two match
you get `multiple definition`.

So the two halves of a build fail in different ways:

| Symptom | Stage | Cause |
| --- | --- | --- |
| `was not declared in this scope` | compile | no declaration above the call |
| `undefined reference to` | link | declared, never defined |
| `multiple definition of` | link | defined in two translation units |

C++ also mangles the name — `addUp(int, int)` becomes something like
`_Z5addUpii` — which is how overloading can work at all, and why a C++ linker
error names a type and a C one does not.

## Common mistakes

**Calling a function defined later in the file.** Declare it above, or move it
up.

**A declaration whose parameters do not match the definition.** You have
declared a second, different function; the linker reports the one you call as
undefined.

**Defining a function in a header.** Fine until the second file includes it.
Use `inline` or a `.cpp` file.

**Forgetting the return type.** C++ has no default; the compiler stops.

**`void main()`.** Not C++.

**Falling off the end of a non-`void` function.** Undefined behaviour, and the
program will probably die silently.

## Practice

```cpp main.cpp
#include <iostream>

int addUp(int a, int b);

int main() {
    std::cout << addUp(2, 3) << '\n';
}

int addUp(int a, int b, int c) {
    return a + b + c;
}
```

<details><summary>The declaration takes two parameters and the definition takes three.</summary>

```text
ld.exe: main.cpp:(.text+0x18): undefined reference to `addUp(int, int)'
collect2.exe: error: ld returned 1 exit status
```

The error comes from the **linker**, not the compiler, and it names the exact
signature it could not find.

The compile succeeded because the declaration promised a two-argument `addUp`
and the call matched it. There simply is no such function anywhere — the file
defines a three-argument one, which is a different function with a different
mangled name.

That is why the message quotes `addUp(int, int)` in full. Read a linker error as
"this exact signature was promised and never delivered", and compare it against
what you actually wrote.

The message above is shortened. The real one begins with the absolute path of
`ld.exe` and names a temporary object file with a random name, neither of which
would be the same on your machine or on the next run — which is why this block
is not one of the outputs this site checks byte for byte.

</details>

```cpp main.cpp
#include <iostream>

void setTo(int value) {
    value = 99;
}

int readFrom() {
    return 42;
}

int main() {
    int number = 1;

    setTo(number);
    std::cout << number << '\n';

    readFrom();
    std::cout << readFrom() << '\n';
}
```

<details><summary>One function ignores its caller, the other has its result ignored.</summary>

```output
1
42
```

`setTo` changed its own copy, so `number` is untouched — the parameter is a
value, not a reference.

The bare `readFrom();` on its own line is legal and does nothing useful. C++
lets you discard a return value silently, which is how a failed `fopen` or a
missing `std::cin >>` check goes unnoticed.

Mark a function `[[nodiscard]]` when ignoring its result is a bug, and the
compiler will warn at every call that does.

</details>

:::keypoints
- A function needs a return type, a name, parameters and a body; `void` returns
  nothing.
- The compiler reads top to bottom, so declare a function above the call that
  uses it.
- A declaration ends in `;` and may be repeated; a definition has a body and
  appears once.
- Headers hold declarations; a definition in a header needs `inline`.
- `main` may fall off the end, meaning `return 0`; no other non-`void` function
  may.
:::
