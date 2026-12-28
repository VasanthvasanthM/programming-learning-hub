---
title: "C++: pointer vs reference"
description: The four differences that decide which to use, why a reference cannot be reseated, and the one case where only a pointer will do.
kind: concept
track: cpp
slug: pointer-vs-reference
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: A reference is another name for an existing object — it cannot be null, cannot be reseated and needs no dereferencing. A pointer can be null, can be reassigned and can be stored in a container. Prefer a reference unless you need one of those three things.
related:
  - stack-vs-heap
  - new-vs-smart-pointers
  - copy-vs-reference
faq:
  - question: Which should I use for a function parameter?
    answer: A const reference to read, a plain reference to modify. Use a pointer only when the argument is genuinely optional, and then null means "not provided".
  - question: Can a reference be null?
    answer: Not legitimately. It must be initialised with an object, so a function taking T& never has to check. Producing a null reference requires undefined behaviour first.
  - question: Why can a reference not be reseated?
    answer: Because there is no syntax for it. Assigning to a reference assigns through it, to the object it already refers to.
  - question: Is a reference just a pointer underneath?
    answer: Usually, yes — the compiler implements it as one and often erases it entirely. The difference is in what the language lets you do, not in the machine code.
  - question: When do I actually need a pointer?
    answer: For something optional, for something whose target changes, for storing in a container, and for owning a heap object — though for that last one, use a smart pointer.
---

A reference is another name for an existing object. A pointer is a variable
holding an address.

```cpp main.cpp
#include <iostream>

int main() {
    int value = 1;

    int& reference = value;
    int* pointer = &value;

    reference = 2;
    std::cout << value << '\n';

    *pointer = 3;
    std::cout << value << '\n';

    std::cout << (&reference == pointer) << '\n';
    std::cout << sizeof(reference) << ' ' << sizeof(pointer) << '\n';
}
```

```output
2
3
1
4 8
```

Both changed the same object. `&reference` is the address of `value`, because
the reference **is** `value` under another name.

`sizeof(reference)` reports the size of the `int`, not of the hidden pointer —
another sign that a reference is a name rather than an object of its own.

## The comparison

| | Reference | Pointer |
| --- | --- | --- |
| Must be initialised | yes | no |
| Can be null | no | yes |
| Can be reseated | **no** | yes |
| Syntax to use the object | `r` | `*p` |
| Syntax to get a member | `r.x` | `p->x` |
| Can be stored in a container | no | yes |
| Can be an array element | no | yes |
| Arithmetic | no | yes |
| `sizeof` gives | the object's size | 8 |

The first three rows are the ones that decide most choices.

## Reseating, and the trap in it

```cpp main.cpp
#include <iostream>

int main() {
    int a = 1;
    int b = 2;

    int& reference = a;
    reference = b;
    std::cout << a << ' ' << b << '\n';

    int* pointer = &a;
    pointer = &b;
    std::cout << *pointer << ' ' << a << '\n';
}
```

```output
2 2
2 2
```

Both print `2 2` and for opposite reasons.

`reference = b` **assigned** `b`'s value into `a`, so `a` became 2. The reference
still refers to `a` and always will.

`pointer = &b` pointed the pointer at `b`, leaving `a` as it was — except `a` was
already 2 from the line above.

That is the asymmetry to remember: assigning to a reference writes through it;
assigning to a pointer moves it.

## Null, and the check you do not need

```cpp main.cpp
#include <iostream>

void withReference(int& value) {
    std::cout << "reference: " << value << '\n';
}

void withPointer(int* value) {
    if (value == nullptr) {
        std::cout << "pointer: none\n";
        return;
    }
    std::cout << "pointer: " << *value << '\n';
}

int main() {
    int number = 7;

    withReference(number);
    withPointer(&number);
    withPointer(nullptr);
}
```

```output
reference: 7
pointer: 7
pointer: none
```

`withReference` has no null check because it cannot be called with nothing.
`withPointer` needs one at the top, and every caller has to decide what to pass.

That is the real argument for references in a parameter list: the signature
carries the guarantee, so the check disappears from the body.

A pointer parameter now **means** something: this argument is optional.

## Where only a pointer works

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    int a = 1;
    int b = 2;
    int c = 3;

    std::vector<int*> pointers{&a, &b, &c};

    for (int* pointer : pointers) {
        *pointer *= 10;
    }

    std::cout << a << ' ' << b << ' ' << c << '\n';
    std::cout << pointers.size() << '\n';

    int* walking = pointers[0];
    std::cout << *walking << '\n';
    walking = pointers[2];
    std::cout << *walking << '\n';
}
```

```output
10 20 30
3
10
30
```

`std::vector<int&>` does not compile. A container needs to assign and reseat its
elements, and a reference can do neither.

`std::reference_wrapper<int>` exists for that case and is what `std::ref`
produces. It is a pointer wearing a reference's interface.

## Which to use

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

void readOnly(const std::string& text) {
    std::cout << text.size() << '\n';
}

void modifies(std::vector<int>& values) {
    values.push_back(1);
}

void optional(const std::string* text) {
    std::cout << (text != nullptr ? *text : std::string{"none"}) << '\n';
}

int main() {
    std::string name = "ana";
    std::vector<int> values;

    readOnly(name);
    modifies(values);
    std::cout << values.size() << '\n';

    optional(&name);
    optional(nullptr);
}
```

```output
3
1
ana
none
```

| Want | Use |
| --- | --- |
| to read something large | `const T&` |
| to modify the caller's object | `T&` |
| an optional argument | `const T*`, or `std::optional<T>` |
| to store several targets | a container of pointers |
| to own a heap object | `std::unique_ptr<T>` |

The last row matters: a raw owning pointer is a leak waiting for an early return
or a throw. Use a smart pointer and the ownership is in the type.

## Underneath

A reference is almost always implemented as a pointer that is dereferenced for
you. The compiler frequently erases it completely once the function is inlined.

So the difference is not performance. It is what the language permits:

- a reference **must** refer to something, so no check is needed;
- a reference cannot change target, so nothing can be reseated by accident;
- a reference has no arithmetic, so it cannot wander past the end of an array.

Each of those is a bug a pointer allows and a reference does not, which is why
the advice is to use a reference by default and reach for a pointer when you need
one of the three things it alone can do.
