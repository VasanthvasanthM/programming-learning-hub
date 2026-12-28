---
title: "C++: jump to case label crosses initialization"
description: Why a switch case cannot declare a variable without braces, what the compiler is protecting, and the two ways to fix it.
kind: error
track: cpp
slug: crosses-initialization
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: A switch is a jump, and jumping past a declaration would leave a variable that exists but was never initialised. Wrap the case body in braces, or declare the variable above the switch.
related:
  - expected-unqualified-id
  - not-declared-in-this-scope
  - switch
faq:
  - question: Why is a switch different from an if?
    answer: Because every case shares one scope. A jump to a later label skips the initialisation of anything declared earlier while still entering that scope.
  - question: What is the fix?
    answer: Braces around the case body. That gives the declaration its own scope, which the jump cannot enter part way.
  - question: Why does an int sometimes work and a std::string not?
    answer: GCC permits jumping past a declaration with no initialiser and no destructor. As soon as there is either, it is an error.
  - question: Should every case have braces then?
    answer: Many style guides say yes, for exactly this reason. It costs two characters and makes the scope match what readers already assume.
  - question: Does this happen with goto?
    answer: Yes, identically — it is the same rule. A goto that jumps over a declaration into its scope is rejected in the same way.
---

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    int code = 2;

    switch (code) {
        case 1:
            std::string message = "one";
            std::cout << message << '\n';
            break;
        case 2:
            std::cout << "two\n";
            break;
    }
}
```

```output
main.cpp: In function 'int main()':
main.cpp:12:14: error: jump to case label
   12 |         case 2:
      |              ^
main.cpp:9:25: note:   crosses initialization of 'std::string message'
    9 |             std::string message = "one";
      |                         ^~~~~~~
```

The error is on `case 2` and the cause is on the line above it.

A `switch` is a computed jump. With `code == 2`, control lands on `case 2`
directly — past the line that constructs `message`, but still inside the scope
where `message` exists. At the closing brace its destructor would run on an
object that was never built.

## Fix 1 · braces around the case

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    for (int code : {1, 2, 3}) {
        switch (code) {
            case 1: {
                std::string message = "one";
                std::cout << message << '\n';
                break;
            }
            case 2: {
                std::string message = "two";
                std::cout << message << '\n';
                break;
            }
            default:
                std::cout << "something else\n";
                break;
        }
    }
}
```

```output
one
two
something else
```

Each case now has its own scope, so the jump lands outside the declaration
rather than past it.

Note that both cases declare `message` and neither clashes with the other —
they are separate scopes. Without braces that would be a redefinition error on
top of this one.

## Fix 2 · declare it above the switch

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    for (int code : {1, 2, 3}) {
        std::string message;

        switch (code) {
            case 1:
                message = "one";
                break;
            case 2:
                message = "two";
                break;
            default:
                message = "something else";
                break;
        }

        std::cout << message << '\n';
    }
}
```

```output
one
two
something else
```

The variable is constructed before the jump, so no case skips it. Each case
assigns rather than declares.

Use this when the value is needed **after** the switch, and braces when it is
local to one case.

## Why an int sometimes gets away with it

```cpp main.cpp
// flags: -Wall
#include <iostream>

int main() {
    int code = 2;

    switch (code) {
        case 1:
            int uninitialised;
            uninitialised = 1;
            std::cout << uninitialised << '\n';
            break;
        case 2:
            std::cout << "two\n";
            break;
    }
}
```

```output
two
```

That compiles. `int uninitialised;` has no initialiser and no destructor, so
jumping past it leaves a variable holding whatever was in that memory — which is
legal, and bad.

Add `= 1` to the declaration and the same code becomes the error at the top of
this page.

| Declaration in a case, without braces | Result |
| --- | --- |
| `int x;` | allowed, and `x` is uninitialised in other cases |
| `int x = 1;` | **error** |
| `std::string s;` | **error** — it has a destructor |
| `const int x = 1;` | **error** |

The first row is the reason to brace every case rather than to rely on the
compiler stopping you.

## The same rule with goto

```cpp main.cpp
#include <iostream>

int main() {
    int step = 0;

start:
    ++step;
    std::cout << "step " << step << '\n';

    if (step < 2) {
        goto start;
    }

    std::cout << "done\n";
    std::cout << "a goto forward over a declaration is the same error\n";
}
```

```output
step 1
step 2
done
a goto forward over a declaration is the same error
```

Jumping **backwards** is fine; the declarations in between are destroyed on the
way.

Jumping forwards over a declaration into its scope is the same error as the
`switch` version, with the wording `jump to label 'done'` and the same
`crosses initialization` note.

## How to fix it, in 20 seconds

1. Read the `note:` line. It names the variable whose initialisation is skipped.
2. Put braces around the case body that declares it — `case 1: { ... }`.
3. If the value is needed after the switch, declare it above the switch instead.
4. Consider bracing every case as a habit; it also prevents two cases clashing
   over one name.
5. Same rule, same fix, for a forward `goto`.
