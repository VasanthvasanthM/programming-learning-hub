---
title: C++ copies and references
description: Why assigning a vector copies the whole thing, what the ampersand means in a parameter list, and the three ways to pass an argument.
kind: lesson
track: cpp
block: C · Data structures
order: 22
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: In C++ a variable holds the object itself, so assigning or passing one copies it. An ampersand in a declaration makes a reference — another name for the same object — which is how a function changes its caller's data or avoids copying it.
faq:
  - question: Why did my vector get copied?
    answer: Because a C++ variable holds the object, not a handle to it. Assignment and by-value parameters copy every element. Java only ever copies the reference.
  - question: What does the ampersand mean?
    answer: In a declaration it makes a reference, which is another name for an existing object. In an expression it is the address-of operator, which is unrelated.
  - question: When should I pass by const reference?
    answer: For anything bigger than a couple of machine words that the function only reads. For int, char, pointers and small structs, by value is cheaper.
  - question: Can a reference be null or reseated?
    answer: No. A reference must be initialised to an object and always refers to that object. That is the main practical difference from a pointer.
  - question: Does const reference stop the caller changing it?
    answer: No. It stops the function changing it. The caller still owns the object and can change it by other means.
---

In C++ a variable **holds the object**, not a handle to one.

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> original{1, 2, 3};
    std::vector<int> copy = original;

    copy[0] = 99;

    std::cout << original[0] << ' ' << copy[0] << '\n';
    std::cout << original.size() << ' ' << copy.size() << '\n';
}
```

```output
1 99
3 3
```

Two separate vectors. The assignment copied all three elements.

In Java the same two lines would give you two names for **one** list, and
changing either would show in both. This single difference explains most of the
surprises a Java programmer meets in C++.

## A reference is another name

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> original{1, 2, 3};
    std::vector<int>& alias = original;

    alias[0] = 99;
    alias.push_back(4);

    std::cout << original[0] << '\n';
    std::cout << original.size() << '\n';
    std::cout << (&original == &alias) << '\n';
}
```

```output
99
4
1
```

`std::vector<int>& alias = original;` creates no new vector. `alias` is a second
**name** for the same object, which is why `&original == &alias` — they have the
same address.

:::warning
The ampersand has two unrelated meanings. In a **declaration** it makes a
reference: `int& r = x`. In an **expression** it takes an address: `&x`. Same
character, different jobs, and reading one as the other is a common early
confusion.
:::

A reference must be initialised, and cannot be made to refer to something else
afterwards:

```cpp main.cpp
#include <iostream>

int main() {
    int a = 1;
    int b = 2;
    int& r = a;

    r = b;

    std::cout << a << ' ' << b << ' ' << r << '\n';
}
```

```output
2 2 2
```

`r = b` did not point `r` at `b`. It **assigned** `b`'s value through `r` into
`a`, so `a` became 2.

That is the rule worth memorising: once bound, every use of a reference is a use
of the object. There is no syntax for reseating one, which is exactly the
difference from a pointer.

## The three ways to pass an argument

```cpp main.cpp
#include <iostream>
#include <vector>

void byValue(std::vector<int> values) {
    values.push_back(99);
}

void byReference(std::vector<int>& values) {
    values.push_back(99);
}

void byConstReference(const std::vector<int>& values) {
    std::cout << "reading " << values.size() << " elements\n";
}

int main() {
    std::vector<int> values{1, 2, 3};

    byValue(values);
    std::cout << values.size() << '\n';

    byReference(values);
    std::cout << values.size() << '\n';

    byConstReference(values);
    std::cout << values.size() << '\n';
}
```

```output
3
4
reading 4 elements
4
```

Three signatures, three behaviours.

| Parameter | Copies | Function can change the caller's object |
| --- | --- | --- |
| `std::vector<int> v` | yes | no |
| `std::vector<int>& v` | no | **yes** |
| `const std::vector<int>& v` | no | no |

The `const` reference is the default for anything you only read and that is
bigger than a machine word or two. It avoids the copy and the compiler enforces
that you do not change it.
## When a copy is the cheaper choice

```cpp main.cpp
#include <iostream>

void byValue(int n) {
    n = 99;
}

void byReference(int& n) {
    n = 99;
}

int main() {
    int value = 1;

    byValue(value);
    std::cout << value << '\n';

    byReference(value);
    std::cout << value << '\n';
}
```

```output
1
99
```

For an `int`, by value is cheaper than a reference: the value fits in a register,
while a reference adds a level of indirection.

The rough rule:

| Type | Pass as |
| --- | --- |
| `int`, `double`, `char`, `bool`, a pointer | by value |
| a small struct of two or three of those | by value |
| `std::string`, `std::vector`, any container | `const&` to read |
| anything the function must change | `&` |
| a `std::string` the function only reads | `std::string_view` |

## Copies are deep

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

struct Order {
    std::string customer;
    std::vector<std::string> items;
};

int main() {
    Order first{"ana", {"book", "pen"}};
    Order second = first;

    second.customer = "bo";
    second.items.push_back("lamp");

    std::cout << first.customer << ' ' << first.items.size() << '\n';
    std::cout << second.customer << ' ' << second.items.size() << '\n';
}
```

```output
ana 2
bo 3
```

The copy went all the way down. `second` has its own string and its own vector
of its own strings, and nothing it does touches `first`.

This is the opposite of Java, where copying an object copies the references
inside it and both objects share whatever they point at. C++ gives you a deep
copy by default, and you pay for it in time rather than in surprises.

## Returning

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

std::vector<int> makeValues() {
    std::vector<int> values{1, 2, 3};
    return values;
}

const std::string& nameOf(const std::vector<std::string>& names) {
    return names.front();
}

int main() {
    auto values = makeValues();
    std::cout << values.size() << '\n';

    std::vector<std::string> names{"ana", "bo"};
    std::cout << nameOf(names) << '\n';
}
```

```output
3
ana
```

Returning a container **by value** is the normal thing to do and is not slow.
The compiler constructs it directly in the caller, so there is no copy at all —
that is guaranteed in C++17 for a temporary and done in practice for a named
local.

Returning a reference is only safe when it refers to something that outlives the
call, like an element of a container the caller owns. Returning a reference to a
local is a dangling reference, and the compiler warns about the obvious cases.

## Copies in a loop

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> names{"ana", "bo", "cy"};

    for (std::string name : names) {
        name += "!";
    }
    std::cout << names[0] << '\n';

    for (std::string& name : names) {
        name += "!";
    }
    std::cout << names[0] << '\n';

    for (const std::string& name : names) {
        std::cout << name << ' ';
    }
    std::cout << '\n';
}
```

```output
ana
ana!
ana! bo! cy! 
```

The first loop copied each string, changed the copy and threw it away.

This is the most common performance bug in C++ written by people new to it, and
it is invisible — the code is correct, it just copies every element of every
container it reads.

The habit: `const auto&` to read, `auto&` to change, plain `auto` only when you
want a copy on purpose.

## Why it works

A C++ variable **is** storage. `std::vector<int> v` reserves room for the
vector's three pointers right there, in the stack frame or inside the enclosing
object. Assigning it runs the copy constructor, which allocates a new buffer and
copies the elements.

A reference is implemented as a pointer that is always dereferenced for you and
cannot be changed. The compiler often erases it entirely, especially after
inlining.

| | Reference | Pointer |
| --- | --- | --- |
| Must be initialised | yes | no |
| Can be reseated | no | yes |
| Can be null | no | yes |
| Syntax to use the object | `r` | `*p` |
| Can be stored in a container | no | yes |

That table is the whole practical difference. Use a reference when there is
definitely an object and it is definitely the same one throughout; use a pointer
when either of those can be false.

## Common mistakes

**Plain `auto` or a value type in a range-based for.** It copies every element.

**Passing a container by value to a function that only reads it.** Use `const&`.

**Expecting `r = other` to reseat a reference.** It assigns through it.

**Returning a reference to a local.** Dangling.

**Taking `const&` for an `int`.** Slower than by value, for no benefit.

**Assuming assignment is shallow because Java's is.** A C++ copy goes all the
way down.

## Practice

```cpp main.cpp
#include <iostream>
#include <vector>

void grow(std::vector<int> values) {
    values.push_back(99);
    std::cout << "inside: " << values.size() << '\n';
}

int main() {
    std::vector<int> values{1, 2, 3};
    grow(values);
    std::cout << "outside: " << values.size() << '\n';
}
```

<details><summary>The function clearly pushed an element. Where did it go?</summary>

```output
inside: 4
outside: 3
```

Into a copy, which was destroyed when `grow` returned.

The parameter has no ampersand, so `grow` received its own vector built by
copying the caller's three elements. Everything it did was correct and local.

Add the ampersand — `std::vector<int>& values` — and both lines print 4. This is
the second-commonest beginner bug in the language, after the copying loop above,
and the compiler cannot warn about it because the code is perfectly legal.

</details>

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    int copied = values[0];
    int& referenced = values[1];

    copied = 90;
    referenced = 91;

    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';
}
```

<details><summary>Two local variables from the same vector. Which write lands?</summary>

```output
1 91 3 
```

The second.

`int copied = values[0]` copied the value out, so `copied` is an ordinary
variable with no further connection to the vector. `int& referenced =
values[1]` bound a name to the element itself.

So `operator[]` returning a reference is what makes `values[1] = 91` work at all
— the assignment goes through a reference, whether you store it in a named one
or not.

Be careful with the stored form: a reference into a vector is invalidated by a
`push_back` exactly as an iterator is.

</details>

:::keypoints
- A C++ variable holds the object, so assigning or passing one copies it, all the
  way down.
- `&` in a declaration makes a reference — another name for the same object.
- Pass small types by value, containers by `const&`, and use `&` when the
  function must change the caller's object.
- `const auto&` to read in a loop, `auto&` to change; plain `auto` copies.
- A reference cannot be null or reseated, which is the practical difference from
  a pointer.
:::
