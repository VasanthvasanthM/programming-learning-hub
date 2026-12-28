---
title: "Why C++ has no garbage collector"
description: What deterministic destruction buys that collection cannot, why RAII makes a collector largely unnecessary, and the costs C++ pays instead.
kind: concept
track: cpp
slug: why-no-garbage-collector
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Because destruction at a known moment is worth more than automatic memory management. A destructor runs at the closing brace, so files, locks and sockets are released predictably — which a garbage collector cannot promise for anything but memory.
related:
  - new-vs-smart-pointers
  - stack-vs-heap
  - raii
faq:
  - question: Is it just about performance?
    answer: No. The bigger reason is timing. A collector frees memory eventually; C++ needs a file handle or a mutex released now, at a point in the program you can point to.
  - question: Does C++ leak more then?
    answer: It can, if you write raw new. With containers and smart pointers, ownership is in the type and leaks are rare — and unlike a collector, cycles are a design problem rather than an invisible one.
  - question: Could C++ have one?
    answer: It briefly had hooks for one, added in C++11 and removed in C++23 because nothing used them. The language is designed so that you do not need it.
  - question: What about reference cycles with shared_ptr?
    answer: They leak, and that is the one place C++ has the same problem as reference counting elsewhere. std::weak_ptr is the answer, and the cycle has to be designed away.
  - question: Which does the work instead?
    answer: Scope. Every local object is destroyed at the closing brace, in reverse order, on every exit path including an exception. That mechanism is called RAII.
---

A garbage collector frees memory **eventually**. C++ releases resources at a
point you can point to.

```cpp main.cpp
#include <iostream>
#include <string>

struct Resource {
    std::string name;

    explicit Resource(std::string n) : name{std::move(n)} {
        std::cout << "acquired " << name << '\n';
    }

    ~Resource() {
        std::cout << "released " << name << '\n';
    }
};

void work() {
    Resource file{"data.txt"};
    Resource lock{"the mutex"};
    std::cout << "-- doing work\n";
}

int main() {
    work();
    std::cout << "work() has returned; both are already released\n";
}
```

```output
acquired data.txt
acquired the mutex
-- doing work
released the mutex
released data.txt
work() has returned; both are already released
```

Both resources were released **before** `main` continued, in reverse order of
acquisition.

That is the property a collector cannot provide. In a collected language the
finaliser for a file object runs at an unspecified time, or never, which is why
those languages add `try`-with-resources, `using` and `with` — a second mechanism
for the non-memory case.

## Memory is not the interesting resource

| Resource | C++ | Collected languages |
| --- | --- | --- |
| memory | destructor | the collector |
| a file handle | destructor | `with` / `using` / `finally` |
| a mutex | destructor | `with` / `using` / `finally` |
| a socket | destructor | `with` / `using` / `finally` |
| a database transaction | destructor | `with` / `using` / `finally` |

One mechanism against two. C++ chose to make the scope rule strong enough that
memory is just another resource, rather than the only one handled
automatically.

## What that costs you

```cpp main.cpp
#include <iostream>
#include <memory>
#include <vector>

struct Node {
    int value = 0;
    std::shared_ptr<Node> next;
    ~Node() { std::cout << "destroyed " << value << '\n'; }
};

int main() {
    {
        auto a = std::make_shared<Node>();
        a->value = 1;
        auto b = std::make_shared<Node>();
        b->value = 2;

        a->next = b;
        std::cout << "use counts: " << a.use_count() << ' ' << b.use_count() << '\n';
    }

    std::cout << "-- both destroyed above, because there is no cycle\n";
}
```

```output
use counts: 1 2
destroyed 1
destroyed 2
-- both destroyed above, because there is no cycle
```

Reference counting handles this chain correctly: `a` holds `b`, and when both
names go out of scope the counts reach zero in order.

Make `b->next = a` as well and neither count ever reaches zero. Nothing is
printed, nothing is destroyed, and the memory is gone for the life of the
program — a leak a tracing collector would have reclaimed.

:::warning
That is the honest cost. `std::shared_ptr` is reference counting, and reference
counting cannot collect cycles. `std::weak_ptr` breaks one by holding a
non-owning reference, and the cycle still has to be noticed by a person.
:::

## The other cost · you can still get it wrong

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};
    std::string text = "owned by the string";
    auto node = std::make_unique<int>(42);

    std::cout << values.size() << ' ' << text.size() << ' ' << *node << '\n';
    std::cout << "none of these three can leak\n";

    int* raw = new int{7};
    std::cout << *raw << '\n';
    delete raw;
    std::cout << "this one could have\n";
}
```

```output
3 19 42
none of these three can leak
7
this one could have
```

A collected language removes a whole class of bug by construction. C++ removes it
by convention — containers and smart pointers — and the convention can be broken
by anyone who writes `new`.

So the trade is real in both directions:

| | C++ | Collected |
| --- | --- | --- |
| When destruction happens | a known point | unspecified |
| Non-memory resources | the same mechanism | a second mechanism |
| Pause times | none | occasional |
| Memory overhead | the objects | a heap with headroom |
| Leaks from forgotten frees | possible | no |
| Leaks from cycles | with `shared_ptr` | no |
| Use after free | possible | no |

## The standard removed the hooks

C++11 added a small interface for a garbage collector — `std::declare_reachable`
and friends — on the assumption that implementations might want one.

None did. C++23 removed the interface, on the grounds that no compiler
implemented it and no code used it.

That is the clearest statement of the design: the language is not short of a
collector, it is built so that scope and ownership do the job, and the reason it
works is that destruction is **deterministic**.

## What to take from it

Write locals. Let containers own their elements. Use `std::unique_ptr` when an
object must outlive a scope, and `std::shared_ptr` only when there genuinely are
several owners.

Do that and you have automatic memory management with no collector, no pauses,
and — the part that matters most in practice — your files closed and your locks
released at a line you can put a finger on.
