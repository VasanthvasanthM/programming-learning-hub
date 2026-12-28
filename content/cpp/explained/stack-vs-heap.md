---
title: "C++: stack vs heap"
description: Where a variable actually lives, why the stack is faster, and the three questions that decide which one you should be using.
kind: concept
track: cpp
slug: stack-vs-heap
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: A local variable lives in the stack frame and is destroyed at the closing brace. The heap is what you get from new or a container, and it lasts until something frees it. Prefer the stack, and let containers own the heap for you.
related:
  - pointer-vs-reference
  - new-vs-smart-pointers
  - why-no-garbage-collector
faq:
  - question: How do I know whether something is on the stack?
    answer: If you declared it as a local variable, it is. The only way to get heap memory is to ask, with new, make_unique, or a container that allocates internally.
  - question: Why is the stack faster?
    answer: Allocation is one instruction moving a pointer, and the memory is already in cache because it was used moments ago. A heap allocation searches a data structure and may take a lock.
  - question: How big is the stack?
    answer: One megabyte per thread on Windows, eight on most Linux systems. It is fixed when the thread is created.
  - question: Does a vector live on the stack or the heap?
    answer: Both. The vector object — three pointers — is wherever you declared it, and its elements are always on the heap.
  - question: When do I actually need the heap?
    answer: When the object must outlive the scope, when it is too large for the stack, or when the size is not known until run time.
---

A local variable lives in the function's stack frame. Heap memory is something
you ask for.

```cpp main.cpp
#include <iostream>
#include <memory>
#include <vector>

int main() {
    int onStack = 42;
    int array[3] = {1, 2, 3};

    auto onHeap = std::make_unique<int>(42);
    std::vector<int> elements{1, 2, 3};

    std::cout << onStack << ' ' << array[0] << '\n';
    std::cout << *onHeap << ' ' << elements[0] << '\n';

    std::cout << sizeof(onStack) << ' ' << sizeof(array) << '\n';
    std::cout << sizeof(onHeap) << ' ' << sizeof(elements) << '\n';
}
```

```output
42 1
42 1
4 12
8 24
```

Look at the last line. `sizeof(onHeap)` is 8 — a pointer — and
`sizeof(elements)` is 24, which is exactly the vector's three pointers: the
start of the buffer, the end of the used elements, and the end of the allocation.

Neither number includes what they point at. The `int` and the three elements are
on the heap, and `sizeof` cannot see them.

## The comparison

| | Stack | Heap |
| --- | --- | --- |
| Allocation cost | one instruction | a search, sometimes a lock |
| Freed | at the closing brace | when something frees it |
| Size limit | 1 MB per thread on Windows | available memory |
| Size known at | compile time | run time |
| Fragmentation | impossible | possible |
| Cache behaviour | excellent | depends |
| How you get it | declare a variable | `new`, `make_unique`, a container |
| Leaks possible | no | yes |

## Destroyed at the brace

```cpp main.cpp
#include <iostream>
#include <string>

struct Noisy {
    std::string name;
    explicit Noisy(std::string n) : name{std::move(n)} {
        std::cout << "made " << name << '\n';
    }
    ~Noisy() { std::cout << "destroyed " << name << '\n'; }
};

void onStack() {
    Noisy local{"stack"};
    std::cout << "-- inside onStack\n";
}

int main() {
    onStack();
    std::cout << "back in main\n";
}
```

```output
made stack
-- inside onStack
destroyed stack
back in main
```

The destructor ran at the closing brace, before `main` continued. That is
deterministic — the compiler emits the call there, and it happens on every exit
path including an exception.

A heap object has no such moment. Something must free it, which is why
`std::unique_ptr` exists: it puts the `delete` in a destructor and gets the
determinism back.

## The stack is genuinely small

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    int small[1000] = {};
    std::cout << sizeof(small) << " bytes on the stack\n";

    std::vector<int> large(1000000);
    std::cout << large.size() * sizeof(int) << " bytes on the heap\n";

    std::cout << "int huge[1000000] would need 4 MB of a 1 MB stack\n";
}
```

```output
4000 bytes on the stack
4000000 bytes on the heap
int huge[1000000] would need 4 MB of a 1 MB stack
```

Four kilobytes is unremarkable. Four megabytes does not fit, and the program
dies on **entry** to the function, before its first line runs.

The threshold worth remembering: a few kilobytes of local array is fine,
anything larger belongs in a `std::vector`.

## A container is both

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<int> values;
    std::cout << "empty vector capacity: " << values.capacity() << '\n';

    values.push_back(1);
    std::cout << "after one push: " << values.capacity() << '\n';

    std::string shortText = "short";
    std::string longText = "long enough to need the heap for certain, definitely";

    std::cout << "short string capacity at least 15: " << (shortText.capacity() >= 15) << '\n';
    std::cout << "long string capacity bigger: " << (longText.capacity() > shortText.capacity()) << '\n';
}
```

```output
empty vector capacity: 0
after one push: 1
short string capacity at least 15: 1
long string capacity bigger: 1
```

An empty vector has allocated nothing. The first `push_back` allocates.

A short `std::string` allocates nothing at all — most implementations store up to
about fifteen characters inside the string object itself, which is on the stack
if the string is. That is the small-string optimisation, and it is why string
handling in C++ is faster than the allocation count suggests.

## The three questions

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Session {
    std::string id;
};

std::unique_ptr<Session> makeSession(const std::string& id) {
    return std::make_unique<Session>(Session{id});
}

int main() {
    auto session = makeSession("abc");
    std::cout << session->id << '\n';

    std::vector<std::unique_ptr<Session>> sessions;
    sessions.push_back(makeSession("one"));
    sessions.push_back(makeSession("two"));

    for (const auto& each : sessions) {
        std::cout << each->id << ' ';
    }
    std::cout << '\n';
}
```

```output
abc
one two 
```

Ask three things, in order:

**Does it need to outlive this scope?** If not, make it a local. This is the
answer most of the time.

**Is it large, or is the size known only at run time?** Then use a container,
which owns heap memory on your behalf.

**Does something else need to own it, or is it polymorphic?** Then a
`std::unique_ptr`, which is the case above — a factory returning ownership, and a
container of objects whose exact type varies.

What is not on that list is a bare `new` with a matching `delete`. It is the
option that can leak, and there is a better answer for every case.
