---
title: C++ for loops and the range-based for
description: The three parts of a for loop, why the range-based form needs const auto& rather than auto, and the dangling reference a range-for can create.
kind: lesson
track: cpp
block: B · Control flow
order: 11
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A for loop keeps its counter, condition and step on one line. The range-based for drops the counter entirely — and whether you write auto, auto& or const auto& decides whether you get a copy, can modify the element, or neither.
faq:
  - question: Should I write auto or const auto& in a range-for?
    answer: const auto& for reading, auto& to modify in place, and plain auto only when you deliberately want a copy. Plain auto copies every element, which for strings or vectors is real work.
  - question: Why does my range-for not change the vector?
    answer: Because auto copies each element. Write auto& to get a reference to the element itself.
  - question: What is the dangling reference problem?
    answer: A range-for over a temporary that is a member of another temporary. The outer temporary dies before the loop runs, so the loop iterates over freed memory. C++23 fixed some of these cases.
  - question: Can I get the index in a range-for?
    answer: Not directly. Keep a counter yourself, or use the indexed form. C++20 views::enumerate addresses it where available.
  - question: Is ++i faster than i++?
    answer: For an int, no — they compile to the same thing. For an iterator or a class type, i++ must copy the old value, so ++i is the habit worth having.
---

A `for` loop keeps the three parts of counting together.

```cpp main.cpp
#include <iostream>

int main() {
    for (int i = 0; i < 3; ++i) {
        std::cout << "pass " << i << '\n';
    }
}
```

```output
pass 0
pass 1
pass 2
```

`int i = 0` runs once. `i < 3` is checked before every pass. `++i` runs after
every pass.

`++i` rather than `i++` is the habit worth having. For an `int` they compile
identically; for an iterator, `i++` has to copy the old value first.

## Walking a container by index

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> readings{12, 7, 19};
    int total = 0;

    for (std::size_t i = 0; i < readings.size(); ++i) {
        std::cout << "readings[" << i << "] = " << readings[i] << '\n';
        total += readings[i];
    }

    std::cout << "total " << total << '\n';
}
```

```output
readings[0] = 12
readings[1] = 7
readings[2] = 19
total 38
```

`std::size_t` rather than `int`, because `size()` returns an unsigned type and
comparing a signed `int` with it produces a warning — and, for a negative value, a
wrong answer.

## The range-based for

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> names{"ana", "bo", "cy"};

    for (const auto& name : names) {
        std::cout << name << ' ';
    }
    std::cout << '\n';

    for (auto& name : names) {
        name += "!";
    }

    for (const auto& name : names) {
        std::cout << name << ' ';
    }
    std::cout << '\n';
}
```

```output
ana bo cy 
ana! bo! cy! 
```

No counter, no bound, and no way to run off the end.

The three forms mean different things, and choosing wrongly is the most common
mistake in modern C++:

| Form | You get | Use when |
| --- | --- | --- |
| `const auto& x` | a reference you cannot modify | reading — the default |
| `auto& x` | a reference you can modify | changing elements in place |
| `auto x` | a **copy** | you deliberately want one |

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> numbers{1, 2, 3};

    for (auto n : numbers) {
        n *= 2;
    }
    for (const auto& n : numbers) {
        std::cout << n << ' ';
    }
    std::cout << '\n';

    for (auto& n : numbers) {
        n *= 2;
    }
    for (const auto& n : numbers) {
        std::cout << n << ' ';
    }
    std::cout << '\n';
}
```

```output
1 2 3 
2 4 6 
```

The first loop ran three times and did nothing. `auto n` is a copy, so doubling
it changed the copy.

`auto& n` is a reference to the element itself, so the second loop stuck.

## Why const auto& matters for performance

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

struct Counted {
    std::string name;
    static inline int copies = 0;

    Counted(std::string n) : name(std::move(n)) {}
    Counted(const Counted& other) : name(other.name) { ++copies; }
};

int main() {
    std::vector<Counted> items;
    items.emplace_back("one");
    items.emplace_back("two");
    Counted::copies = 0;

    for (auto item : items) {
        (void) item;
    }
    std::cout << "with auto:        " << Counted::copies << " copies\n";

    Counted::copies = 0;
    for (const auto& item : items) {
        (void) item;
    }
    std::cout << "with const auto&: " << Counted::copies << " copies\n";
}
```

```output
with auto:        2 copies
with const auto&: 0 copies
```

Two copies for two elements, measured rather than asserted. With a vector of
strings or of vectors, each of those copies is an allocation.

That is why `const auto&` is the default and plain `auto` is the deliberate
choice.

## The dangling reference

This is the sharp edge of the range-based for.

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

struct Order {
    std::vector<std::string> items{"cables", "adapter"};
};

Order makeOrder() {
    return Order{};
}

int main() {
    for (const auto& item : makeOrder().items) {
        std::cout << item << ' ';
    }
    std::cout << '\n';

    std::cout << "that loop read freed memory before C++23\n";
}
```

```output
cables adapter 
that loop read freed memory before C++23
```

It printed the right answer, which is the worst possible outcome.

`makeOrder()` returns a temporary `Order`. The loop binds to `.items`, a member
of that temporary — and before C++23 the temporary was destroyed before the loop
body ran, leaving the loop iterating over freed memory.

It appears to work because the memory has not yet been reused. That is what
undefined behaviour looks like in practice.

C++23 extends the lifetime of temporaries in a range-for to cover the loop, which
fixes this case. Until every compiler you target implements it, the safe form is
to name the object:

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

struct Order {
    std::vector<std::string> items{"cables", "adapter"};
};

Order makeOrder() {
    return Order{};
}

int main() {
    const Order order = makeOrder();

    for (const auto& item : order.items) {
        std::cout << item << ' ';
    }
    std::cout << '\n';
}
```

```output
cables adapter 
```

The object now has a name, so it lives until the end of `main`.

## Why it works

The compiler rewrites

```cpp
for (const auto& x : container) { body }
```

into roughly

```cpp
auto&& range = container;
auto first = std::begin(range);
auto last = std::end(range);
for (; first != last; ++first) {
    const auto& x = *first;
    body
}
```

Three things follow directly from that rewriting.

**`begin()` and `end()` are called once**, before the loop. Adding to a vector
inside a range-for can reallocate its storage and leave both iterators pointing
at freed memory.

**The element is bound by whatever you wrote.** `auto x` copies `*first`;
`auto& x` references it. There is no magic.

**The range expression is bound to `auto&&`.** That is what extends the lifetime
of a temporary container — and what did *not* extend the lifetime of a temporary
whose **member** is the range, which is the bug above.

## Modifying while iterating

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    std::cout << "capacity before: " << (values.capacity() >= 3) << '\n';

    std::erase_if(values, [](int n) { return n == 2; });

    for (const auto& n : values) {
        std::cout << n << ' ';
    }
    std::cout << '\n';
}
```

```output
capacity before: 1
1 3 
```

`std::erase_if` from C++20 is the safe way to remove while keeping the vector
valid. Pushing or erasing inside a range-for is not.

Unlike Java, nothing throws if you get this wrong. There is no
`ConcurrentModificationException` in C++ — the iterators simply become invalid
and the program carries on reading memory that is no longer the vector's.

## Common mistakes

**`auto` where you meant `const auto&`.** Every element is copied.

**`auto` where you meant `auto&`.** The loop modifies copies and the container is
unchanged.

**`int i` against `size()`.** Signed versus unsigned; use `std::size_t`.

**`i <= size()`.** One past the end.

**Adding to a vector inside a range-for.** Reallocation invalidates the
iterators, silently.

**Iterating over a temporary's member.** Dangling before C++23.

## Practice

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    for (const auto& n : values) {
        std::cout << n << ' ';
        if (n == 1) {
            values.push_back(99);
        }
    }
    std::cout << '\n';
    std::cout << "size is now " << values.size() << '\n';
}
```

<details><summary>Pushing to the vector during a range-for.</summary>

```output
1 2 3 
size is now 4
```

It printed what you would hope, and the program is still broken.

`push_back` may reallocate the vector's storage, which invalidates every iterator
the loop is holding. Here it happened not to — the capacity was large enough, or
the freed memory was still readable — so the loop finished and the size is
correct.

Nothing threw and nothing warned. In Java this is a
`ConcurrentModificationException`; in C++ it is undefined behaviour that usually
looks fine, which is why it reaches production.

Collect what you want to add and append after the loop, or reserve the capacity
up front.

</details>

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apples", 3}, {"pears", 7}};

    for (const auto& [name, count] : stock) {
        std::cout << name << '=' << count << ' ';
    }
    std::cout << '\n';

    for (auto& [name, count] : stock) {
        count *= 2;
    }

    for (const auto& [name, count] : stock) {
        std::cout << name << '=' << count << ' ';
    }
    std::cout << '\n';
}
```

<details><summary>Structured bindings over a map. Can both parts be modified?</summary>

```output
apples=3 pears=7 
apples=6 pears=14 
```

The counts doubled, so `count` was modifiable through `auto&`.

The key is not. A `std::map` element is a `std::pair<const Key, Value>` — the key
is `const` because changing it would put the element in the wrong place in the
tree. So `name` is read-only even under `auto&`, and trying to assign to it is a
compile error.

Note also that the output is in **alphabetical** order rather than insertion
order. `std::map` is a sorted container, which is why these outputs are stable
and safe to publish — `std::unordered_map` would not be.

</details>

:::keypoints
- `const auto&` to read, `auto&` to modify, plain `auto` only for a deliberate
  copy.
- `begin()` and `end()` are evaluated once, so adding during a range-for
  invalidates the loop.
- Nothing throws when you do — it is undefined behaviour that usually looks
  fine.
- Iterating over a member of a temporary dangles before C++23; name the object.
- A map's key is `const`, so only the value half of a structured binding can be
  changed.
:::
