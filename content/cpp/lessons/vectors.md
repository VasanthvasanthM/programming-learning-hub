---
title: C++ std::vector
description: The container you will use for almost everything, why push_back can invalidate every pointer into it, and what reserve is actually for.
kind: lesson
track: cpp
block: C · Data structures
order: 17
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A std::vector is a contiguous array that grows. Growing may move it, which invalidates every pointer, reference and iterator into it — the one rule that distinguishes it from a Java ArrayList.
faq:
  - question: When does push_back invalidate iterators?
    answer: Whenever it reallocates, which is whenever size would exceed capacity. Pointers, references and iterators into the vector are all invalid afterwards.
  - question: What does reserve do?
    answer: It allocates capacity without changing the size, so later push_backs do not reallocate. Use it when you know roughly how many elements are coming.
  - question: What is the difference between size and capacity?
    answer: Size is how many elements exist; capacity is how many fit before the next reallocation. resize changes the size, reserve changes only the capacity.
  - question: Why is vector<bool> different?
    answer: Because it is a bitset in disguise, packing eight values per byte. It does not behave like other vectors — operator [] returns a proxy, not a reference — so prefer vector<char> or std::bitset.
  - question: How do I remove elements?
    answer: std::erase or std::erase_if in C++20. Before that it was the erase-remove idiom, which is why older code contains v.erase(std::remove(...), v.end()).
---

A `std::vector` is a contiguous array that grows. It is the right default for a
sequence of values.

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> names{"ana", "bo"};

    names.push_back("cy");
    names.emplace_back("dee");

    std::cout << names.size() << '\n';
    std::cout << names[1] << ' ' << names.at(1) << '\n';
    std::cout << names.front() << ' ' << names.back() << '\n';
    std::cout << names.empty() << '\n';

    names.pop_back();
    std::cout << names.size() << '\n';
}
```

```output
4
bo bo
ana dee
0
3
```

`push_back` copies or moves a value in. `emplace_back` constructs it in place from
the arguments, which avoids a temporary for types that are expensive to build.

## Growth, and the rule that matters

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values;

    std::size_t lastCapacity = values.capacity();
    std::cout << "size capacity\n";

    for (int i = 0; i < 9; ++i) {
        values.push_back(i);
        if (values.capacity() != lastCapacity) {
            std::cout << values.size() << "    " << values.capacity() << "  (grew)\n";
            lastCapacity = values.capacity();
        }
    }
}
```

```output
size capacity
1    1  (grew)
2    2  (grew)
3    4  (grew)
5    8  (grew)
9    16  (grew)
```

The capacity doubles. Each doubling **allocates a new buffer and moves every
element into it**, which is why `push_back` is amortised constant rather than
constant.

The growth factor is not specified by the standard. GCC and Clang double;
Microsoft's library grows by 1.5. The page prints what this one did.

That reallocation is the rule that separates a `std::vector` from a Java
`ArrayList`:

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    int* first = &values[0];
    std::cout << "before: " << *first << '\n';

    values.push_back(4);

    std::cout << "the vector may have moved, so *first may dangle\n";
    std::cout << "size is now " << values.size() << '\n';
}
```

```output
before: 1
the vector may have moved, so *first may dangle
size is now 4
```

In Java, a reference to an element stays valid because the element is a separate
object on the heap. In C++ the elements **are** the buffer, so moving the buffer
invalidates every pointer, reference and iterator into it.

The page does not print `*first` after the push, because reading it is undefined
behaviour.

:::warning
After any `push_back`, `insert`, `resize` or `reserve` that changes the capacity,
every pointer, reference and iterator into the vector is invalid. This is the
most important sentence in the lesson.
:::

## reserve

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> grown;
    int reallocations = 0;
    std::size_t capacity = grown.capacity();

    for (int i = 0; i < 1000; ++i) {
        grown.push_back(i);
        if (grown.capacity() != capacity) {
            ++reallocations;
            capacity = grown.capacity();
        }
    }

    std::vector<int> reserved;
    reserved.reserve(1000);
    int reservedReallocations = 0;
    capacity = reserved.capacity();

    for (int i = 0; i < 1000; ++i) {
        reserved.push_back(i);
        if (reserved.capacity() != capacity) {
            ++reservedReallocations;
            capacity = reserved.capacity();
        }
    }

    std::cout << "without reserve: " << reallocations << " reallocations\n";
    std::cout << "with reserve:    " << reservedReallocations << " reallocations\n";
    std::cout << "both sizes: " << grown.size() << ' ' << reserved.size() << '\n';
}
```

```output
without reserve: 11 reallocations
with reserve:    0 reallocations
both sizes: 1000 1000
```

Eleven reallocations become none, measured rather than asserted.

`reserve` changes the **capacity** and not the size — the vector is still empty
afterwards. `resize` changes the size, creating elements.

That distinction catches people:

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> reserved;
    reserved.reserve(5);
    std::cout << "after reserve(5): size " << reserved.size()
              << ", capacity " << reserved.capacity() << '\n';

    std::vector<int> resized;
    resized.resize(5);
    std::cout << "after resize(5):  size " << resized.size()
              << ", capacity " << resized.capacity() << '\n';
    std::cout << "resize filled with " << resized[0] << '\n';
}
```

```output
after reserve(5): size 0, capacity 5
after resize(5):  size 5, capacity 5
resize filled with 0
```

`reserved[0]` after `reserve` would be undefined behaviour — the space exists and
the element does not.

## Removing elements

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3, 2, 4};

    std::erase(values, 2);
    for (int v : values) std::cout << v << ' ';
    std::cout << '\n';

    std::erase_if(values, [](int n) { return n > 3; });
    for (int v : values) std::cout << v << ' ';
    std::cout << '\n';

    values.clear();
    std::cout << values.size() << ' ' << values.empty() << '\n';
}
```

```output
1 3 4 
1 3 
0 1
```

`std::erase` and `std::erase_if` arrived in C++20 and are what you should write.

Older code uses the erase-remove idiom — `v.erase(std::remove(v.begin(), v.end(),
2), v.end())` — which does the same thing in a form that needs explaining. You
will see it everywhere and now know what it is.

## vector<bool> is not a vector

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> ints{1, 0, 1};
    std::vector<bool> bools{true, false, true};

    std::cout << sizeof(ints[0]) << '\n';
    std::cout << "a vector<bool> packs 8 values per byte\n";

    auto intRef = ints[0];
    std::cout << "ints[0] gives a plain int: " << intRef << '\n';

    bool copied = bools[0];
    std::cout << "bools[0] must be copied into a bool: " << copied << '\n';
}
```

```output
4
a vector<bool> packs 8 values per byte
ints[0] gives a plain int: 1
bools[0] must be copied into a bool: 1
```

`std::vector<bool>` is a specialisation that packs eight values into a byte. It
saves memory and breaks the container rules: `operator[]` returns a **proxy
object**, not a reference, so `auto& b = bools[0]` does not compile and
`&bools[0]` is not a `bool*`.

It is widely regarded as a mistake in the standard. Use `std::vector<char>` or
`std::bitset` when you want predictable behaviour.

## Why it works

A vector holds three pointers: the start of the buffer, the end of the used
elements, and the end of the allocated space. `size()` and `capacity()` are
subtractions.

`push_back` writes at the used-end and advances it. When that reaches the
allocated-end it allocates a bigger buffer — typically double — moves every
element across, and frees the old one.

Doubling is what makes the amortised cost constant: growing to `n` elements does
about `2n` moves in total, so each element is moved about twice on average however
many times the vector grows.

| Operation | Cost |
| --- | --- |
| `operator[]`, `at()` | constant |
| `push_back`, `pop_back` | amortised constant |
| `insert` or `erase` at the front | linear — everything shifts |
| `find` by value | linear |
| growing past capacity | linear, and invalidates everything |

The front-insertion cost is why `std::deque` exists, and the invalidation rule is
why `std::list` still has users.

## Common mistakes

**Keeping a pointer or iterator across a `push_back`.** It may dangle.

**`reserve` when you meant `resize`.** Reserve leaves the vector empty.

**`v[0]` on an empty vector.** Undefined behaviour; `at(0)` throws.

**Using `vector<bool>` like other vectors.** It is a bitset in disguise.

**`erase` in a loop over the same vector.** Use `std::erase_if`.

**Not reserving when the count is known.** Eleven reallocations instead of
none.

## Practice

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values;
    values.reserve(10);

    std::cout << "size " << values.size() << ", capacity " << values.capacity() << '\n';
    std::cout << "values.empty() is " << values.empty() << '\n';

    try {
        std::cout << values.at(0) << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << "at(0) threw, because no element exists\n";
    }
}
```

<details><summary>Capacity 10 and size 0. Is there an element at index 0?</summary>

```output
size 0, capacity 10
values.empty() is 1
at(0) threw, because no element exists
```

No. `reserve` bought **space**, not elements.

`at(0)` threw because the vector is empty. `values[0]` would not have thrown —
it would have read memory that is allocated but holds no constructed element,
which is undefined behaviour and would probably have printed 0.

This is the clearest reason to prefer `.at()` while learning: the two calls differ
only in whether you are told.

</details>

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};
    values.reserve(100);

    int* first = &values[0];
    *first = 99;

    values.push_back(4);

    std::cout << values[0] << '\n';
    std::cout << "capacity was already 100, so no reallocation happened\n";
    std::cout << values.capacity() << '\n';
}
```

<details><summary>A pointer held across a push_back — but after a reserve.</summary>

```output
99
capacity was already 100, so no reallocation happened
100
```

It worked, and relying on that is still wrong.

The `reserve(100)` meant `push_back` had space, so no reallocation happened and
the pointer stayed valid. The code is correct **today** and breaks the moment
someone pushes a hundred and first element, or removes the reserve, or the growth
factor changes.

A rule that holds only while you can see every `push_back` in the function is not
a rule you can rely on. Index into the vector rather than holding a pointer into
it.

</details>

:::keypoints
- A vector is contiguous and grows by reallocating, typically doubling.
- Any capacity change invalidates every pointer, reference and iterator into it.
- `reserve` changes capacity, `resize` changes size — reserving leaves it empty.
- Use `std::erase` and `std::erase_if` rather than the erase-remove idiom.
- `std::vector<bool>` is a packed bitset and does not behave like a container.
:::
