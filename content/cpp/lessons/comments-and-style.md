---
title: C++ comments, headers and style
description: What the preprocessor does to your file, why using namespace std is discouraged, and the include-guard line every header needs.
kind: lesson
track: cpp
block: A · Getting started
order: 7
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Comments are // to the end of the line and /* */ for a block. More importantly, #include is a textual paste performed before compiling, which is why headers need guards and why a missing include produces a name error rather than a file error.
faq:
  - question: Why is using namespace std discouraged?
    answer: Because it imports every name in the standard library into your file, and those names collide with ordinary words like count, distance and data. In a header it imposes that on every file that includes it.
  - question: What does #pragma once do?
    answer: It tells the compiler to include the file only once per translation unit. It is not standard but every mainstream compiler supports it, and it replaces the three-line include guard.
  - question: Why do headers and source files both exist?
    answer: Because each .cpp is compiled separately. The header declares what exists so other files can use it; the source defines it once so the linker has something to point at.
  - question: Should I comment what the code does?
    answer: No — comment why. What the code does is in the code, and a comment that repeats it becomes wrong as soon as the code changes.
  - question: Which brace style should I use?
    answer: Any consistent one. Pick what the project uses, set up clang-format, and stop thinking about it.
---

Two kinds of comment, and no third.

```cpp main.cpp
#include <iostream>

// A single-line comment runs to the end of the line.

/* A block comment
   spans lines. It does not nest, so a /* inside it
   does not open a second one. */

int main() {
    int count = 3;  // trailing comments are fine
    std::cout << count << '\n';
}
```

```output
3
```

Block comments do **not** nest. That `/*` inside the block above is just
characters — but if the block had ended there, the rest would have been code.

Use `//` for almost everything. Use `/* */` for a licence header, and use
`#if 0` rather than a block comment to disable a region of code that itself
contains comments.

## What #include really does

```cpp main.cpp
#define GREETING "defined before the compiler sees this"
#include <iostream>

int main() {
    std::cout << GREETING << '\n';

#ifdef GREETING
    std::cout << "GREETING is defined\n";
#endif

#ifndef MISSING
    std::cout << "MISSING is not defined\n";
#endif
}
```

```output
defined before the compiler sees this
GREETING is defined
MISSING is not defined
```

The preprocessor runs **before** the compiler. It expands `#include` by pasting
the file's contents in, replaces `#define` names with their text, and keeps or
drops `#ifdef` regions.

The compiler never sees any of it. That is why a missing `#include <string>`
produces "`string` was not declared in this scope" rather than anything about a
file: by the time the compiler looks, there is simply no declaration there.

```bash
g++ -std=c++20 -E main.cpp | wc -l
```

That stops after the preprocessor. A four-line program that includes
`<iostream>` becomes tens of thousands of lines.

## Headers and include guards

A header is pasted into every file that includes it, so it must be safe to paste
twice.

```cpp main.cpp
// === file: greeting.h ===
#pragma once

#include <string>

std::string greet(const std::string& who);

// === file: greeting.cpp ===
#include "greeting.h"

std::string greet(const std::string& who) {
    return "Hello, " + who;
}
```

```cpp main.cpp
#include <iostream>
#include "greeting.h"
#include "greeting.h"

int main() {
    std::cout << greet("world") << '\n';
}

// === file: greeting.h ===
#pragma once

#include <string>

std::string greet(const std::string& who);

// === file: greeting.cpp ===
#include "greeting.h"

std::string greet(const std::string& who) {
    return "Hello, " + who;
}
```

```output
Hello, world
```

The header is included **twice** and the program still builds, because
`#pragma once` makes the second include a no-op.

Without it, the declaration would appear twice. For a function declaration that
happens to be legal; for a class or a variable definition it is an error, which
is why every header needs a guard.

The older, fully standard form is three lines:

```cpp
#ifndef GREETING_H
#define GREETING_H
// ... contents ...
#endif
```

`#pragma once` is not in the standard and is supported by every mainstream
compiler. Most new code uses it; large portable projects often keep the `#ifndef`
form.

Note the two quoting styles: `#include <iostream>` searches the system paths and
`#include "greeting.h"` searches your project first. Use quotes for your own
headers and angle brackets for everything else.

## using namespace std

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <vector>

using namespace std;

int main() {
    vector<int> values{3, 1, 2};
    sort(values.begin(), values.end());

    for (int value : values) {
        cout << value << ' ';
    }
    cout << '\n';
}
```

```output
1 2 3 
```

It works, and it is why most tutorials use it.

The problem is what else it brings in. `std::count`, `std::distance`,
`std::data`, `std::size`, `std::begin` and several hundred more become plain
names in your file, and they collide with the ordinary words a program wants to
use:

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <vector>

using namespace std;

int main() {
    vector<int> values{1, 2, 2, 3};
    int count = 0;

    for (int value : values) {
        if (value == 2) {
            ++count;
        }
    }

    cout << count << '\n';
    cout << count(values.begin(), values.end(), 2) << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:18:18: error: 'count' cannot be used as a function
   18 |     cout << count(values.begin(), values.end(), 2) << '\n';
      |             ~~~~~^~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
```

The local variable `count` hid `std::count`, and the error says nothing about
namespaces at all.

The practical rules:

| Where | Verdict |
| --- | --- |
| In a header | **Never.** You impose it on every file that includes it. |
| At file scope in a `.cpp` | Avoid. This is where the collisions happen. |
| Inside one function | Acceptable where it genuinely shortens things. |
| `using std::string;` for one name | Fine, and says exactly what it brings in. |

Writing `std::` is three characters and tells the reader where the name comes
from.

## Style that is worth having an opinion about

```cpp main.cpp
#include <iostream>
#include <string>

// Returns the fee in pence. Charges are rounded UP, because the
// payment provider rejects fractional pence and we absorb the rounding.
int feeInPence(int amountPence) {
    const int percent = 3;
    return (amountPence * percent + 99) / 100;
}

int main() {
    std::cout << feeInPence(1000) << '\n';
    std::cout << feeInPence(1) << '\n';
}
```

```output
30
1
```

That comment is worth having, because it explains a decision the code cannot: why
the `+ 99` is there and who requires it.

A comment saying `// multiply by three percent` would be worthless — the code
already says that — and would become wrong the day the rate changes.

The rest of style is convention, and the only rule that matters is consistency:

- One statement per line.
- `snake_case` for the standard library's own style, `camelCase` or `snake_case`
  for yours — pick one.
- Constants in `kConstantName` or `CONSTANT_NAME`, consistently.
- Run `clang-format` and stop arguing.

## Why it works

C++ compiles one **translation unit** at a time: one `.cpp` file plus everything
its includes paste into it. Each becomes an object file, and the linker joins
them at the end.

That model is why headers exist at all. A `.cpp` that calls `greet` needs to know
the function's signature to compile, and needs nothing else — so the declaration
goes in a header that every caller includes, and the definition goes in exactly
one `.cpp`.

It also explains three things that otherwise look arbitrary:

**Include guards are necessary.** A header pasted twice into one translation unit
defines things twice.

**A definition in a header causes "multiple definition" at link time.** Each
`.cpp` that included it produced its own copy, and the linker found several.

**Compilation is slow.** Every translation unit re-parses every header it
includes, which is why a change to a widely included header rebuilds half the
project — and why C++20 modules exist.

## Common mistakes

**`using namespace std` in a header.** Every file that includes it inherits the
problem.

**A definition in a header without `inline`.** Multiple definition at link time.

**Nesting block comments.** They do not nest.

**Commenting what instead of why.** The comment goes stale and the code does not.

**Forgetting the include guard.** It works until the header is included twice.

**`#include "iostream"` with quotes.** It works and misleads; quotes are for your
own headers.

## Practice

```cpp main.cpp
#include <iostream>

#define SQUARE(x) x * x

int main() {
    std::cout << SQUARE(3) << '\n';
    std::cout << SQUARE(2 + 1) << '\n';
}
```

<details><summary>A macro for squaring. Does the second line print 9?</summary>

```output
9
5
```

No — it prints **5**.

The preprocessor is a text substitution, not a function call. `SQUARE(2 + 1)`
becomes `2 + 1 * 2 + 1`, and precedence makes that 2 + 2 + 1.

Brackets around the parameters fix this particular case — `#define SQUARE(x)
((x) * (x))` — but the macro still evaluates its argument twice, so `SQUARE(i++)`
increments twice.

The real fix is not to write it as a macro:

```cpp
constexpr int square(int x) { return x * x; }
```

That is type-checked, evaluates its argument once, and can still be computed at
compile time. Macros in modern C++ are for include guards and conditional
compilation, not for code.

</details>

```cpp counter.h and two sources
// === file: counter.h ===
#pragma once

int sharedCounter = 0;

// === file: main.cpp ===
#include <iostream>
#include "counter.h"

int main() {
    ++sharedCounter;
    std::cout << sharedCounter << '\n';
}

// === file: other.cpp ===
#include "counter.h"

void touch() {
    ++sharedCounter;
}
```

<details><summary>A variable defined in a header, included by two source files.</summary>

That arrangement compiles and fails to **link**:

```text
ld.exe: other.cpp:(.bss+0x0): multiple definition of `sharedCounter';
        main.cpp:(.bss+0x0): first defined here
collect2.exe: error: ld returned 1 exit status
```

That block is plain text rather than one of this site's checked outputs, and the
reason is worth knowing: the real message contains the full path to the linker
and the names of two temporary object files, and those names are **randomly
generated on every build**. There is no stable text to compare, so the page shows
the part that matters and says where it came from.

The failure itself is the lesson. `#pragma once` stops the header being pasted
twice into **one** translation unit, and does nothing about it being pasted into
**two**. Each `.cpp` then defines its own `sharedCounter`, and the linker finds
two definitions of the same name.

Note where the error appears: at link time, with no line number in your source.
That is the signature of this whole class of mistake.

The fix since C++17 is one word:

```cpp
inline int sharedCounter = 0;
```

`inline` on a variable means "one of these, however many translation units this
appears in". Before C++17 it was `extern int sharedCounter;` in the header plus
exactly one definition in a `.cpp`.

</details>

:::keypoints
- `//` to the end of the line, `/* */` for a block, and block comments do not
  nest.
- `#include` is a textual paste performed before compiling, which is why a
  missing include is a name error.
- Every header needs `#pragma once` or an `#ifndef` guard.
- `using namespace std` collides with ordinary words like `count`; never put it
  in a header.
- Comment why, not what.
:::
