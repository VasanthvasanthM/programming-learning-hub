---
title: C++ parameters, defaults and overloading
description: Where a default argument is allowed to go, why two functions may share a name, and the call that is ambiguous because of both at once.
kind: lesson
track: cpp
block: D · Functions
order: 24
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Default arguments must be the trailing ones and are written once, in the declaration. Overloading lets several functions share a name as long as their parameters differ, and the compiler chooses by the argument types at each call.
faq:
  - question: Where can a default argument go?
    answer: Only at the end of the parameter list. Everything after a defaulted parameter must also have a default, because arguments are matched by position.
  - question: Should the default go in the header or the definition?
    answer: In the declaration the callers see, which is the header. Repeating it in the definition is an error, not a duplicate.
  - question: Can I overload on the return type?
    answer: No. The compiler chooses by the arguments, and a call can ignore the result, so the return type is not part of the decision.
  - question: Does C++ have named arguments?
    answer: No. Arguments are positional, which is why a function with five defaulted parameters is awkward to call and a small struct is often better.
  - question: Why is my call ambiguous?
    answer: Usually because a default argument makes two overloads match the same number of arguments, or because two conversions are equally good.
---

A default argument lets a caller leave the last arguments out.

```cpp main.cpp
#include <iostream>
#include <string>

void greet(const std::string& name, const std::string& greeting = "Hello",
           char punctuation = '.') {
    std::cout << greeting << ", " << name << punctuation << '\n';
}

int main() {
    greet("ana");
    greet("bo", "Welcome");
    greet("cy", "Goodbye", '!');
}
```

```output
Hello, ana.
Welcome, bo.
Goodbye, cy!
```

One function, three ways to call it. The compiler fills in the missing
arguments at each call site.

## Defaults must be trailing

```cpp main.cpp
#include <iostream>

void report(int count = 0, const char* label) {
    std::cout << label << ' ' << count << '\n';
}

int main() {
    report(1, "items");
}
```

```output
main.cpp:3:40: error: default argument missing for parameter 2 of 'void report(int, const char*)'
    3 | void report(int count = 0, const char* label) {
      |                            ~~~~~~~~~~~~^~~~~
main.cpp:3:17: note: ...following parameter 1 which has a default argument
    3 | void report(int count = 0, const char* label) {
      |             ~~~~^~~~~~~~~
```

Arguments are matched by **position**, so there is no way to say "skip the
first one". Everything after a defaulted parameter must have a default too.

## Written once, in the declaration

```cpp main.cpp
#include <iostream>
#include "report.h"

int main() {
    report("ready");
    report("late", 3);
}

// === file: report.h ===
#pragma once

void report(const char* label, int count = 1);

// === file: report.cpp ===
#include <iostream>
#include "report.h"

void report(const char* label, int count) {
    std::cout << label << " x" << count << '\n';
}
```

```output
ready x1
late x3
```

The default is in the **header**, and the definition does not repeat it.

That is the rule worth remembering: a default argument belongs where the callers
can see it. Repeating it in the definition is an error, because a default may be
supplied only once per parameter in a translation unit.

## Overloading

```cpp main.cpp
#include <iostream>
#include <string>

void show(int value) {
    std::cout << "int: " << value << '\n';
}

void show(double value) {
    std::cout << "double: " << value << '\n';
}

void show(const std::string& value) {
    std::cout << "string: " << value << '\n';
}

int main() {
    show(42);
    show(1.5);
    show(std::string{"text"});
    show('A');
}
```

```output
int: 42
double: 1.5
string: text
int: 65
```

Three functions with one name. The compiler picks by the argument types.

The last call is the interesting one. There is no `show(char)`, so the compiler
converted — and `char` to `int` is a better conversion than `char` to `double`,
so the `int` overload won and printed the character's numeric value.

That is overload resolution in one sentence: an exact match beats a promotion,
which beats a standard conversion.

## Where it goes wrong

```cpp main.cpp
#include <iostream>

void draw(int width) {
    std::cout << "one argument\n";
}

void draw(int width, int height = 1) {
    std::cout << "two arguments\n";
}

int main() {
    draw(4);
}
```

```output
main.cpp: In function 'int main()':
main.cpp:12:9: error: call of overloaded 'draw(int)' is ambiguous
   12 |     draw(4);
      |     ~~~~^~~
  • there are 2 candidates
    • candidate 1: 'void draw(int)'
      main.cpp:3:6:
          3 | void draw(int width) {
            |      ^~~~
    • candidate 2: 'void draw(int, int)'
      main.cpp:7:6:
          7 | void draw(int width, int height = 1) {
            |      ^~~~
```

Both overloads accept one argument — one because it takes one, the other because
its second has a default. Neither is better, so the compiler refuses to guess.

Defaults and overloads solve the same problem, and mixing them on the same name
is how you get this. Pick one.
## No named arguments

```cpp main.cpp
#include <iostream>

struct ChartOptions {
    int width = 80;
    int height = 24;
    bool grid = false;
    char fill = '#';
};

void drawChart(const ChartOptions& options) {
    std::cout << options.width << 'x' << options.height
              << " grid=" << options.grid << " fill=" << options.fill << '\n';
}

int main() {
    drawChart({});
    drawChart({.width = 40, .grid = true});
}
```

```output
80x24 grid=0 fill=#
40x24 grid=1 fill=#
```

C++ has no named arguments, so a function with four defaulted parameters is
called `drawChart(40, 24, true, '#')` and nobody can read it.

A small struct with default member initialisers gives you the same thing with
names. The `.width = 40` form is a C++20 designated initialiser, and the fields
must appear in declaration order.

This is the standard answer to "a function with too many options".

## Choosing how to pass

```cpp main.cpp
#include <iostream>
#include <string>
#include <string_view>
#include <vector>

void readOnly(std::string_view text) {
    std::cout << "reading " << text.size() << '\n';
}

void modifies(std::vector<int>& values) {
    values.push_back(99);
}

void copies(std::string text) {
    text += " changed";
    std::cout << text << '\n';
}

int main() {
    std::string name = "ana";
    readOnly(name);
    readOnly("a literal");

    std::vector<int> values{1, 2};
    modifies(values);
    std::cout << values.size() << '\n';

    copies(name);
    std::cout << name << '\n';
}
```

```output
reading 3
reading 9
3
ana changed
ana
```

Four parameter styles and what each is for:

| Parameter | Use it when |
| --- | --- |
| `int`, `char`, `bool`, a pointer | the type is small; copying is free |
| `const T&` | the function only reads something large |
| `T&` | the function must change the caller's object |
| `std::string_view` | the function only reads characters |
| `T` by value | the function wants its own copy to modify |

`copies` is the last row used deliberately: it needed its own string, so taking
one by value is honest and lets the compiler move a temporary in.

## const parameters

```cpp main.cpp
#include <iostream>

void describe(const int count, int& out) {
    out = count * 2;
}

int main() {
    int result = 0;
    describe(21, result);
    std::cout << result << '\n';
}
```

```output
42
```

`const int count` promises only that the **function body** will not reassign its
own copy. The caller cannot tell, and it does not appear in the signature the
compiler matches.

So `const` on a by-value parameter is a note to the next reader of the body, not
part of the interface. `const` on a reference parameter is part of the
interface, and is the one that matters.

## Why it works

Overloading works because C++ encodes the parameter types into the linker
symbol. `show(int)` and `show(double)` become different names, which is why they
can coexist and why a C++ linker error quotes a full signature.

The return type is **not** encoded in the decision, because a call may discard
the result and there would be nothing to choose by. That is why overloading on
the return type alone is not allowed.

Default arguments are a compile-time rewriting at the call site. The compiler
inserts the missing arguments where the call appears, which has one consequence
worth knowing:

```cpp main.cpp
#include <iostream>

int next() {
    static int counter = 0;
    return ++counter;
}

void show(int value = next()) {
    std::cout << value << '\n';
}

int main() {
    show();
    show();
    show(99);
    show();
}
```

```output
1
2
99
3
```

The default expression is evaluated **at each call**, not once when the function
is defined. Three calls omitted the argument and `next()` ran three times.

A default that calls a function is legal and rarely a good idea, for exactly
this reason.

## Common mistakes

**A default on a parameter that is not last.** Everything after it needs one
too.

**Repeating the default in the definition.** Put it in the declaration only.

**Mixing a default with an overload of the same arity.** Ambiguous.

**Overloading on the return type.** Not allowed.

**Expecting named arguments.** Use a struct with default members.

**`const` on a by-value parameter, expecting it to protect the caller.** It
protects nothing outside the body.

## Practice

```cpp main.cpp
#include <iostream>
#include <string>

void log(const std::string& message, int level = 1);

void log(const std::string& message, int level) {
    std::cout << level << ": " << message << '\n';
}

int main() {
    log("starting");
    log("failed", 3);
}
```

<details><summary>The default appears in the declaration and the definition repeats the parameter without it.</summary>

```output
1: starting
3: failed
```

Correct, and this is the shape to copy.

The declaration carries `= 1`, so every caller below it may omit the argument.
The definition names the parameter and gives no default, which is exactly right
— adding `= 1` there as well would be an error saying the default argument was
given twice.

In a real project the declaration lives in a header and the definition in a
`.cpp` file, and this is why the two lines look slightly different.

</details>

```cpp main.cpp
#include <iostream>

void show(long value) {
    std::cout << "long\n";
}

void show(double value) {
    std::cout << "double\n";
}

int main() {
    show(42);
}
```

<details><summary>Neither overload takes an int. Which one does the compiler pick?</summary>

```output
main.cpp: In function 'int main()':
main.cpp:12:9: error: call of overloaded 'show(int)' is ambiguous
   12 |     show(42);
      |     ~~~~^~~~
  • there are 2 candidates
    • candidate 1: 'void show(long int)'
      main.cpp:3:6:
          3 | void show(long value) {
            |      ^~~~
    • candidate 2: 'void show(double)'
      main.cpp:7:6:
          7 | void show(double value) {
            |      ^~~~
```

Neither. `int` to `long` and `int` to `double` are both standard conversions of
the **same rank**, so there is no best match and the call is rejected.

Compare this with the `show('A')` call earlier, which was not ambiguous: `char`
to `int` is a promotion, and a promotion outranks a conversion.

The fix is to add the overload you actually want — `show(int)` — or to cast at
the call site. Adding more overloads to a set that is already ambiguous usually
makes it worse.

</details>

:::keypoints
- Default arguments must be trailing, and belong in the declaration callers see.
- Overloads differ by parameter types; the return type takes no part.
- A default plus an overload of the same arity is ambiguous.
- C++ has no named arguments — pass a struct with default members instead.
- A default expression is evaluated at every call that omits it.
:::
