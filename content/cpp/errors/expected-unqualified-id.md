---
title: "C++: expected unqualified-id"
description: The error that means the parser lost its place, the five things that cause it, and why a macro named like a variable is the worst of them.
kind: error
track: cpp
slug: expected-unqualified-id
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: The compiler expected a name and found something else. Look for an extra closing brace, a keyword used as an identifier, a macro that replaced your name, or a missing semicolon above the reported line.
related:
  - expected-semicolon
  - does-not-name-a-type
  - not-declared-in-this-scope
  - crosses-initialization
faq:
  - question: What is an unqualified-id?
    answer: A plain name — a variable, function or type, without a namespace or class prefix. The error means a name was required at that position.
  - question: Why does it point at a line that is obviously fine?
    answer: Because the parser ran out of place earlier. An extra brace or a missing semicolon above it is the usual reason.
  - question: Can a macro cause this?
    answer: Yes, and it is the hardest version to see. If a header defines a macro with the same name as your variable, your declaration becomes whatever the macro expands to.
  - question: Can I use a keyword as a variable name?
    answer: No. class, new, delete, this, template, operator and the rest are reserved, which catches people moving from C or from another language.
  - question: How do I find an extra brace?
    answer: Reindent the file. Any editor can do it, and the point where the indentation stops matching your intention is where the brace is.
---

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "one\n";
}
}
```

```output
main.cpp:6:1: error: expected declaration before '}' token
    6 | }
      | ^
```

An extra closing brace. GCC 16 words this one as `expected declaration`; older
versions and several other positions give `expected unqualified-id` instead.

Both mean the same thing: at this point the compiler needed the start of
something — a name, a declaration — and found a token that cannot be one.

## Cause 1 · a keyword as a name

```cpp main.cpp
#include <iostream>

int main() {
    int count = 1;
    int total = 2;

    std::cout << count + total << '\n';
    std::cout << "class, new, delete, this and operator are all reserved\n";
}
```

```output
3
class, new, delete, this and operator are all reserved
```

`int class = 1;` gives this error, and so does `new`, `delete`, `this`,
`template`, `operator`, `public` and the rest.

The ones that catch people are the context-dependent names that are **not**
reserved and look like they should be: `override`, `final` and `module` are
legal identifiers, so those compile and confuse the next reader instead.

## Cause 2 · a macro with your name

```cpp main.cpp
#include <iostream>
#include "limits_macro.h"

int main() {
    int maximum = 10;
    std::cout << maximum << '\n';
    std::cout << LIMIT << '\n';
}

// === file: limits_macro.h ===
#pragma once

#define LIMIT 100
```

```output
10
100
```

That works because the macro is spelled in capitals and nothing else is.

Had the header said `#define maximum 100`, your `int maximum = 10;` would have
become `int 100 = 10;` — and the error points at your line, which is correct,
while the cause is in a header you did not write.

This is the real argument for the capitals convention: a macro named like a
variable can rewrite code anywhere in the translation unit. On Windows,
`<windows.h>` defining `min`, `max` and `small` is the classic case, which is why
projects define `NOMINMAX` before including it.

## Cause 3 · a missing semicolon above

```cpp main.cpp
#include <iostream>

class Point {
public:
    int x = 0;
}

int main() {
    Point p;
    std::cout << p.x << '\n';
}
```

```output
main.cpp:6:2: error: expected ';' after class definition
    6 | }
      |  ^
      |  ;
```

GCC 16 names this directly. Older compilers reported `expected unqualified-id
before 'int'` on the `int main()` line, which sent people looking at a function
that was perfectly correct.

If this error lands on a declaration you are sure about, check the closing brace
of whatever is above it.

## Cause 4 · a stray character

```cpp main.cpp
#include <iostream>

int main() {
    int count = 1;
    std::cout << count << '\n';
}
```

```output
1
```

A stray `;` after a function's closing brace is harmless — C++ allows an empty
declaration. A stray `.` , `,` or `:` at namespace scope is not, and gives this
error at the character.

Those arrive from a half-finished edit or a bad paste. The line number is exact
here, because the offending character really is where the parser stopped.

## Cause 5 · a definition inside another function

```cpp main.cpp
#include <iostream>

int main() {
    struct Local {
        int value = 7;
    };

    Local local;
    std::cout << local.value << '\n';

    std::cout << "a class may be declared inside a function\n";
}
```

```output
7
a class may be declared inside a function
```

A class **can** be declared inside a function, which surprises people.

What cannot is a namespace, an explicit template specialisation, or a function
definition — writing `void helper() { }` inside `main` gives an error rather than
a nested function. Lambdas exist for that case.

## How to fix it, in 20 seconds

1. Count the braces. Reindent the file and look for where the indentation stops
   matching.
2. Check the line **above** the reported one for a missing semicolon after a
   class or struct.
3. Is the name a keyword? Rename it.
4. Is the name also a macro somewhere? Search your headers for `#define` of that
   name.
5. Look for a stray punctuation character at the position the caret points to.
