---
title: "C++: string vs string_view"
description: Which one to take as a parameter, the allocation a const string& quietly makes, and the dangling view that no compiler will warn you about.
kind: concept
track: cpp
slug: string-vs-string-view
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: std::string owns its characters; std::string_view only looks at characters someone else owns. Take a string_view for a parameter you only read, return a std::string, and never let a view outlive what it points at.
related:
  - array-vs-vector
  - pointer-vs-reference
  - stack-vs-heap
faq:
  - question: Why not just take const std::string&?
    answer: Because passing a string literal to it constructs a temporary std::string, which allocates. A string_view parameter takes the literal directly.
  - question: Is a string_view null-terminated?
    answer: Not necessarily. It is a pointer and a length, and a substring view points into the middle of something. Never pass data() to a C function expecting a terminator.
  - question: When should a function return string_view?
    answer: Almost never. Returning one is safe only when the characters outlive the call, which the caller cannot see from the signature. Return std::string.
  - question: Does substr on a view copy?
    answer: No. string::substr allocates a new string; string_view::substr just moves the pointer and length. That is the main performance difference.
  - question: Is it worth changing existing code?
    answer: Change parameters when you touch them. It is a local change with no downside; rewriting a whole codebase for it is not worth the risk of a dangling view.
---

A `std::string` owns characters. A `std::string_view` is a pointer and a length
pointing at characters someone else owns.

```cpp main.cpp
#include <iostream>
#include <string>
#include <string_view>

int main() {
    std::string owned = "a std::string";
    std::string_view view = owned;

    std::cout << owned << ' ' << owned.size() << '\n';
    std::cout << view << ' ' << view.size() << '\n';

    std::cout << sizeof(std::string) << ' ' << sizeof(std::string_view) << '\n';

    owned[0] = 'A';
    std::cout << view << '\n';
}
```

```output
a std::string 13
a std::string 13
32 16
A std::string
```

The last line shows what a view is: changing `owned` changed what `view` sees,
because the view holds no characters of its own.

A `std::string` is 32 bytes here — a pointer, a size, and room for a short
string. A view is 16: a pointer and a length, nothing else.

## The parameter question

```cpp main.cpp
#include <iostream>
#include <string>
#include <string_view>

int allocations = 0;

void* operator new(std::size_t size) {
    ++allocations;
    return std::malloc(size);
}

void operator delete(void* pointer) noexcept {
    std::free(pointer);
}

void takesConstRef(const std::string& text) {
    (void)text.size();
}

void takesView(std::string_view text) {
    (void)text.size();
}

int main() {
    allocations = 0;
    takesConstRef("a literal long enough to need the heap for certain");
    std::cout << "const std::string&: " << allocations << " allocation\n";

    allocations = 0;
    takesView("a literal long enough to need the heap for certain");
    std::cout << "std::string_view:   " << allocations << " allocations\n";
}
```

```output
const std::string&: 1 allocation
std::string_view:   0 allocations
```

Counted, not asserted. Passing a literal to a `const std::string&` constructs a
temporary string, and a long one allocates.

`std::string_view` takes the literal's pointer and length and does nothing else.
For a function that only reads, that is the whole argument.

| Parameter | A literal | A `std::string` | A `char` array |
| --- | --- | --- | --- |
| `const std::string&` | allocates a temporary | free | allocates |
| `std::string_view` | free | free | free |
| `std::string` by value | allocates | copies | allocates |

## substr, and where the cost went

```cpp main.cpp
#include <iostream>
#include <string>
#include <string_view>

int main() {
    std::string sentence = "the quick brown fox jumps over the lazy dog";
    std::string_view view = sentence;

    std::string copied = sentence.substr(4, 5);
    std::string_view window = view.substr(4, 5);

    std::cout << copied << '|' << window << '\n';
    std::cout << (copied.data() == sentence.data() + 4) << '\n';
    std::cout << (window.data() == sentence.data() + 4) << '\n';
}
```

```output
quick|quick
0
1
```

The same five characters, obtained two ways.

`string::substr` built a **new string** with its own storage, which is why its
`data()` is somewhere else. `string_view::substr` moved a pointer, so its
`data()` points into the original.

For parsing — splitting a line, scanning fields — that difference is the entire
performance story.

## The cost · it owns nothing

```cpp main.cpp
#include <iostream>
#include <string>
#include <string_view>

std::string safe() {
    std::string local = "returned by value";
    return local;
}

std::string_view alsoSafe(std::string_view text) {
    return text.substr(0, 4);
}

int main() {
    std::cout << safe() << '\n';

    std::string owned = "a long enough string to be interesting";
    std::cout << alsoSafe(owned) << '\n';

    std::cout << "returning a view of a local would dangle, and nothing warns\n";
}
```

```output
returned by value
a lo
returning a view of a local would dangle, and nothing warns
```

`safe()` returns a `std::string` by value, and the compiler builds it directly in
the caller — no copy.

`alsoSafe` returns a view into characters the **caller** owns, which is valid as
long as `owned` is.

A function returning a view of its own local returns a pointer to destroyed
storage. There is no output block for that here, and no warning from the
compiler in the general case.

:::warning
The subtlest version takes a `const std::string&` parameter and stores a
`string_view` of it. Call it with a literal and the temporary string dies at the
end of the statement, leaving the stored view dangling with nothing to point at.
:::

## Not null-terminated

```cpp main.cpp
#include <cstring>
#include <iostream>
#include <string>
#include <string_view>

int main() {
    std::string owned = "hello world";
    std::string_view window = std::string_view{owned}.substr(0, 5);

    std::cout << window << '\n';
    std::cout << window.size() << '\n';
    std::cout << std::strlen(owned.c_str()) << '\n';
    std::cout << "strlen(window.data()) would read past the window\n";
}
```

```output
hello
5
11
strlen(window.data()) would read past the window
```

`window` is the five characters `hello`, and `window.data()` points at the `h` of
a string that continues for six more characters.

A C function given that pointer reads until it finds a zero byte — and finds the
one at the end of `"hello world"`, eleven characters along.

So: `c_str()` exists on `std::string` and **not** on `std::string_view`. When a C
API needs a terminated string, construct a `std::string` from the view.

## The rule

**Take `std::string_view`, return `std::string`.**

| Want | Use |
| --- | --- |
| a read-only parameter | `std::string_view` |
| to store the characters | `std::string` |
| to return text | `std::string` |
| to modify the caller's string | `std::string&` |
| to pass to a C API | `std::string` and `.c_str()` |

The one exception to the parameter rule: if the function is going to make a copy
anyway — storing it in a member, say — take `std::string` **by value** and move
it in. The caller can then move rather than copy.
