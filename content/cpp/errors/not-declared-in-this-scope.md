---
title: "C++: was not declared in this scope"
description: The four reasons a name the compiler can see in your file is still not in scope, and why the fix is sometimes an include and sometimes a move.
kind: error
track: cpp
slug: not-declared-in-this-scope
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: The compiler reached this line without having seen that name declared. Either it is spelled differently, declared below the use, inside another scope, or in a header you have not included.
related:
  - not-a-member-of-std
  - undefined-reference
  - does-not-name-a-type
faq:
  - question: The function is right there in the file. Why is it not declared?
    answer: Because it is below the call. A C++ compiler reads top to bottom, so put a declaration above the call or move the definition up.
  - question: What is the difference between this and "undefined reference"?
    answer: This one is from the compiler and means no declaration. Undefined reference is from the linker and means it was declared but never defined.
  - question: Why does it suggest a header?
    answer: Because GCC knows which standard header declares the name. If the note names one, adding that include is the whole fix.
  - question: Why is my loop variable not in scope after the loop?
    answer: Because a variable declared in a for statement exists only inside it. Declare it before the loop if you need it afterwards.
  - question: Does this happen with member variables?
    answer: Rarely, since a class body is visible in any order. Inside a static member function it does happen, because there is no object to reach a field through.
---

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

The function is in the file, eight lines further down, and the compiler does not
care.

A C++ translation unit is read **in order**. At line 4 the name `addUp` has never
been seen, so the call cannot be checked and compilation stops.

## Cause 1 · defined below the call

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

A **declaration** above the call is enough — the name, the parameters, the return
type and a semicolon. The definition can stay where it is.

Moving the whole function above `main` works too, and is simpler for a small
file.

## Cause 2 · a missing include

```cpp main.cpp
#include <iostream>

int main() {
    std::vector<int> values{1, 2, 3};
    std::cout << values.size() << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:4:10: error: 'vector' is not a member of 'std'
    4 |     std::vector<int> values{1, 2, 3};
      |          ^~~~~~
main.cpp:2:1: note: 'std::vector' is defined in header '<vector>'; this is probably fixable by adding '#include <vector>'
    1 | #include <iostream>
  +++ |+#include <vector>
    2 | 
main.cpp:4:17: error: expected primary-expression before 'int'
    4 |     std::vector<int> values{1, 2, 3};
      |                 ^~~
main.cpp:5:18: error: 'values' was not declared in this scope
    5 |     std::cout << values.size() << '\n';
      |                  ^~~~~~
```

Three errors from one missing include, and the third is the "not declared" one —
`values` never came into existence because its type did not.

GCC names the header and shows the line to add. Read the **first** error, add the
include, recompile.

## Cause 3 · the wrong scope

```cpp main.cpp
#include <iostream>

int main() {
    for (int i = 0; i < 3; ++i) {
        int doubled = i * 2;
    }

    std::cout << i << ' ' << doubled << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:8:18: error: 'i' was not declared in this scope
    8 |     std::cout << i << ' ' << doubled << '\n';
      |                  ^
main.cpp:8:30: error: 'doubled' was not declared in this scope; did you mean 'double'?
    8 |     std::cout << i << ' ' << doubled << '\n';
      |                              ^~~~~~~
      |                              double
```

Both names existed and both are gone. `i` belongs to the `for` statement and
`doubled` to its body, so neither outlives the closing brace.

If you need a value after the loop, declare it before the loop.

## Cause 4 · a field from a static member function

```cpp main.cpp
#include <iostream>

class Counter {
public:
    static int describe() {
        return value;
    }

private:
    int value = 7;
};

int main() {
    std::cout << Counter::describe() << '\n';
}
```

```output
main.cpp: In static member function 'static int Counter::describe()':
main.cpp:6:16: error: invalid use of member 'Counter::value' in static member function
    6 |         return value;
      |                ^~~~~
main.cpp:10:9: note: declared here
   10 |     int value = 7;
      |         ^~~~~
```

A `static` member function has no object, so there is no `value` to return. The
wording differs — `invalid use of member` — but the cause is the same: the name
is not reachable from here.

Either make the function non-`static`, or make the field `static` too.

## How to fix it, in 20 seconds

1. Check the spelling, including capitals.
2. If the `note:` line names a header, add that `#include`.
3. If the name is defined lower in the file, add a declaration above the use.
4. If it was declared inside a `for`, `if` or a block, declare it outside.
5. If you are in a `static` member function, you have no object to reach
   through.
