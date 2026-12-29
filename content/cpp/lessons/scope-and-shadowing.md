---
title: C++ scope, lifetime and shadowing
description: Where a variable exists, when it is destroyed, and why an inner name that matches an outer one compiles cleanly while doing the wrong thing.
kind: lesson
track: cpp
block: D · Functions
order: 26
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A variable exists from its declaration to the closing brace of its block, and is destroyed there in reverse order of construction. A name declared in an inner block hides the outer one of the same name, which the compiler does not warn about unless you ask for -Wshadow.
faq:
  - question: When is a local variable destroyed?
    answer: At the closing brace of the block it was declared in, in reverse order of declaration. That is what makes a destructor a reliable place to release a resource.
  - question: What is shadowing?
    answer: Declaring a name in an inner scope that already exists in an outer one. The inner name wins for the rest of that block, and the outer one is untouched.
  - question: Does the compiler warn about shadowing?
    answer: Not under -Wall. You have to add -Wshadow, which is worth doing in any project you control.
  - question: What does static on a local variable do?
    answer: It makes the variable live for the whole program and be initialised once, on the first call. The name is still visible only inside the function.
  - question: Should I use global variables?
    answer: Rarely. They make every function that touches them harder to test and to reason about. A parameter or a static local is almost always better.
---

A variable exists from its declaration to the closing brace of its block.

```cpp main.cpp
#include <iostream>

int main() {
    int outer = 1;

    {
        int inner = 2;
        std::cout << outer << ' ' << inner << '\n';
    }

    std::cout << outer << '\n';
    std::cout << "inner does not exist here\n";
}
```

```output
1 2
1
inner does not exist here
```

The inner block can see `outer`, because it is nested inside it. Nothing outside
the block can see `inner`.

Braces introduce a scope anywhere, not only after `if` and `for`. A bare `{ }`
block is a legitimate way to limit how long something lives.

## Destroyed in reverse order

```cpp main.cpp
#include <iostream>
#include <string>

struct Noisy {
    std::string name;

    Noisy(std::string n) : name(std::move(n)) {
        std::cout << "made " << name << '\n';
    }

    ~Noisy() {
        std::cout << "destroyed " << name << '\n';
    }
};

int main() {
    Noisy first{"first"};
    {
        Noisy inner{"inner"};
        std::cout << "-- inside the block\n";
    }
    Noisy second{"second"};
    std::cout << "-- end of main\n";
}
```

```output
made first
made inner
-- inside the block
destroyed inner
made second
-- end of main
destroyed second
destroyed first
```

Read the last two lines. `second` was made after `first` and is destroyed
**before** it — destruction is the reverse of construction, always.

`inner` was destroyed at its closing brace, before `second` was even made.

This is the mechanism the whole language leans on. A destructor runs at a
predictable moment, which is why a C++ file handle or lock does not need a
`finally` block or a `with` statement.

## Shadowing

```cpp main.cpp
// flags: -Wall
#include <iostream>

int main() {
    int count = 10;

    {
        int count = 2;
        count += 1;
        std::cout << "inner: " << count << '\n';
    }

    std::cout << "outer: " << count << '\n';
}
```

```output
inner: 3
outer: 10
```

Two different variables that happen to share a name. The inner one hid the outer
one for the rest of its block, and the outer one never changed.

Note that `-Wall` said nothing. This compiles cleanly and is almost never what
the author meant.

```cpp main.cpp
// flags: -Wall -Wshadow
#include <iostream>

int main() {
    int count = 10;

    {
        int count = 2;
        std::cout << count << '\n';
    }

    std::cout << count << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:8:13: warning: declaration of 'count' shadows a previous local [-Wshadow]
    8 |         int count = 2;
      |             ^~~~~
main.cpp:5:9: note: shadowed declaration is here
    5 |     int count = 10;
      |         ^~~~~
2
10
```

`-Wshadow` is not included in `-Wall`. Add it.

The usual way this bites is a constructor parameter named like the field it
sets, or a loop that re-declares the accumulator it was meant to add to.

## static locals

```cpp main.cpp
#include <iostream>

int nextId() {
    static int counter = 0;
    return ++counter;
}

int main() {
    std::cout << nextId() << '\n';
    std::cout << nextId() << '\n';
    std::cout << nextId() << '\n';
}
```

```output
1
2
3
```

`static` makes the variable live for the whole program while keeping its name
local to the function. The initialiser runs **once**, on the first call.

Each call is on its own line here, and deliberately so.

:::warning
Writing `nextId() << nextId() << nextId()` in one chain does not print `123`.
The order in which `<<` evaluates its operands is unspecified, so the calls may
happen in any order — GCC runs them right to left. There is no output block for
that version on this page, because no particular order is the correct answer.
Never put two calls with side effects in one chain of `<<`.
:::

:::note
A `static` local is initialised on first use, and since C++11 that initialisation
is thread-safe — two threads arriving at once cannot both run it. It is the
standard way to write a lazily created singleton.
:::

## Globals, and why to avoid them

```cpp main.cpp
#include <iostream>

int total = 0;

void addTo(int amount) {
    total += amount;
}

int main() {
    addTo(5);
    addTo(7);
    std::cout << total << '\n';

    int total = 100;
    addTo(1);
    std::cout << total << ' ' << ::total << '\n';
}
```

```output
12
100 13
```

The last line is the problem with globals in miniature.

`total` inside `main` shadows the global, so printing `total` gives 100 while
`addTo` has been quietly changing something else. `::total` names the global
explicitly, and shows the real figure is 13.

A function that reads a global cannot be understood from its signature, cannot
be tested in isolation, and will surprise whoever shadows the name. Pass the
value in.

## Namespaces

```cpp main.cpp
#include <iostream>

namespace billing {
int rate = 20;

int apply(int amount) {
    return amount * rate / 100;
}
}

namespace shipping {
int rate = 5;
}

int main() {
    std::cout << billing::apply(200) << '\n';
    std::cout << billing::rate << ' ' << shipping::rate << '\n';

    using namespace shipping;
    std::cout << rate << '\n';
}
```

```output
40
20 5
5
```

A namespace is a named scope, which is how two `rate` variables coexist.

`apply` found `billing::rate` without qualifying it, because a name is looked up
in its own namespace first. That is the same mechanism that lets `std::sort`
find things inside `std`.

:::warning
`using namespace` pulls every name in, and at file scope in a header it pulls
them into every file that includes it. `using namespace std;` is the usual
offender — it is fine inside a short function, and a real source of ambiguity
anywhere else.
:::

## Why it works

Locals live in the function's **stack frame**. Entering a function moves the
stack pointer to make room; returning moves it back, which is why a local costs
nothing to allocate and why a reference to one dangles after the return.

Destruction in reverse order follows from that: the compiler emits destructor
calls in the opposite order to construction so that each object is destroyed
while everything it might depend on is still alive.

| Storage | Where it lives | Created | Destroyed |
| --- | --- | --- | --- |
| local | stack frame | at its declaration | at the closing brace |
| `static` local | static storage | first call | at program exit |
| global | static storage | before `main` | at program exit |
| `new`-allocated | heap | at the `new` | when you `delete` it |

Shadowing works because lookup walks outwards from the innermost scope and stops
at the **first** match. It never considers whether a closer match was what you
meant, which is exactly why the warning is useful.

## Common mistakes

**A parameter or local that shadows a field or a global.** Compiles cleanly;
add `-Wshadow`.

**Expecting `-Wall` to catch shadowing.** It does not.

**Returning a reference or pointer to a local.** Its storage is gone at the
closing brace.

**A global where a parameter would do.** It makes the function untestable.

**`using namespace std;` in a header.** Every including file inherits it.

**Two calls with side effects in one `<<` chain.** The evaluation order is
unspecified.

## Practice

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values;

    for (int i = 0; i < 3; ++i) {
        int doubled = i * 2;
        values.push_back(doubled);
    }

    std::cout << values.size() << '\n';
    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';
    std::cout << "i and doubled are both gone here\n";
}
```

<details><summary>Both loop variables are declared inside the loop. Is anything wrong?</summary>

```output
3
0 2 4 
i and doubled are both gone here
```

Nothing. This is the shape to write.

`doubled` is created and destroyed on every iteration, which costs nothing for an
`int` and keeps the name confined to where it means something. `i` belongs to the
loop and does not leak into the rest of the function.

The habit that matters is declaring a variable **where it is first needed**
rather than at the top of the function. C once required the latter; C++ never
did, and the narrower scope is what makes shadowing bugs rare in the first
place.

</details>

```cpp main.cpp
#include <iostream>

int counter = 0;

int bump() {
    int counter = 0;
    ++counter;
    return counter;
}

int main() {
    std::cout << bump() << bump() << bump() << '\n';
    std::cout << counter << '\n';
}
```

<details><summary>The function increments a counter three times. What does the global say?</summary>

```output
111
0
```

Zero. The global was never touched.

`int counter = 0;` inside `bump` declares a **new local** that shadows the global
for the rest of the function, so every call increments a fresh local from 0 to 1
and throws it away.

The author almost certainly meant to drop that line, or to make it
`static int counter = 0;`, which would have printed `123` in some order. The
compiler is happy either way, and only `-Wshadow` points at the line.

</details>

:::keypoints
- A variable lives from its declaration to the closing brace, and is destroyed
  there in reverse order.
- An inner declaration shadows an outer name of the same name; `-Wall` does not
  warn, `-Wshadow` does.
- `static` on a local keeps the value between calls and initialises it once.
- Globals make a function impossible to understand from its signature.
- Do not rely on the order of two side effects in one `<<` chain.
:::
