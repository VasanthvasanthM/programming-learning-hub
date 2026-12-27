---
title: C++ indexing and iterators
description: What begin and end actually are, why the loop condition is != rather than <, and the four containers that have no index at all.
kind: lesson
track: cpp
block: C · Data structures
order: 21
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: An iterator is a position in a container. begin() is the first element, end() is one past the last, and every algorithm in the standard library takes a pair of them — which is why they work on a vector, a map and a raw array alike.
faq:
  - question: What is end() pointing at?
    answer: One position past the last element, which is a valid position but not a valid element. Dereferencing end() is undefined behaviour.
  - question: Why != and not < in the loop condition?
    answer: Because only random-access iterators support <. A map or list iterator can only be compared for equality, so != is the form that works everywhere.
  - question: Do I still need iterators now that range-based for exists?
    answer: For reading, rarely. You need them to erase while looping, to work on part of a container, and to use the algorithms, which all take iterator pairs.
  - question: What invalidates an iterator?
    answer: For a vector, any reallocation and any insert or erase before the position. For a map or set, only erasing that element. The container decides.
  - question: What is the difference between an iterator and a pointer?
    answer: A pointer into an array is an iterator. For other containers the iterator is a small class that behaves like one, which is the whole point of the design.
---

An iterator is a **position** in a container.

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    auto it = values.begin();
    std::cout << *it << '\n';

    ++it;
    std::cout << *it << '\n';

    std::cout << (values.end() - values.begin()) << " positions\n";
    std::cout << *(values.end() - 1) << " is the last element\n";
}
```

```output
10
20
3 positions
30 is the last element
```

`begin()` is the first element. `end()` is **one past the last** — a real
position, but not a real element, so `*values.end()` is undefined behaviour.

That off-by-one design is deliberate: it makes an empty container the case where
`begin() == end()`, with no special handling anywhere.

## The classic loop

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    for (auto it = values.begin(); it != values.end(); ++it) {
        std::cout << *it << ' ';
    }
    std::cout << '\n';

    for (std::size_t i = 0; i < values.size(); ++i) {
        std::cout << values[i] << ' ';
    }
    std::cout << '\n';

    for (int value : values) {
        std::cout << value << ' ';
    }
    std::cout << '\n';
}
```

```output
10 20 30 
10 20 30 
10 20 30 
```

Three ways to write the same loop. The third is what you should write.

The condition is `it != values.end()`, not `<`. Only random-access iterators
support `<` at all, so `!=` is the form that works on every container — and the
habit matters the first time you loop over a `std::map`.

## Containers with no index

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apples", 3}, {"pears", 7}};

    for (auto it = stock.begin(); it != stock.end(); ++it) {
        std::cout << it->first << '=' << it->second << ' ';
    }
    std::cout << '\n';

    auto found = stock.find("pears");
    std::cout << found->second << '\n';
    std::cout << (*found).second << '\n';
}
```

```output
apples=3 pears=7 
7
7
```

A `std::map` has no `operator[]` by position and no `.at(index)` — there is no
such thing as "the second element" to ask for. The iterator is the only way in.

`it->first` and `(*it).first` mean exactly the same thing. The arrow is the
short form, and it is what everyone writes.

:::note
A map iterator points at a `std::pair`, which is why `first` is the key and
`second` is the value. A structured binding is the readable alternative:
`for (const auto& [name, count] : stock)`.
:::

## Erasing while looping

This is the main reason to still write an iterator loop by hand.

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3, 4, 5, 6};

    for (auto it = values.begin(); it != values.end(); ) {
        if (*it % 2 == 0) {
            it = values.erase(it);
        } else {
            ++it;
        }
    }

    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';
}
```

```output
1 3 5 
```

Two details make it correct.

`erase` **returns** the iterator for the next element, so the loop assigns it
rather than incrementing. And the `for` header has no increment of its own,
because incrementing after an erase would skip an element.

Writing `++it` after erasing an element — or keeping the old iterator — is
undefined behaviour, not a wrong answer. The erased position is gone.

In C++20 this whole loop is one line:

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3, 4, 5, 6};

    std::erase_if(values, [](int n) { return n % 2 == 0; });

    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';
}
```

```output
1 3 5 
```

Prefer this. Write the manual loop only when the condition needs something
`erase_if` cannot express.
## Moving an iterator about

```cpp main.cpp
#include <iostream>
#include <iterator>
#include <set>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30, 40, 50};

    auto it = values.begin();
    std::cout << *(it + 2) << '\n';
    std::cout << *std::next(it, 3) << '\n';
    std::cout << std::distance(values.begin(), values.end()) << '\n';

    std::set<int> sorted{10, 20, 30};
    auto setIt = sorted.begin();
    std::cout << *std::next(setIt) << '\n';
    std::cout << std::distance(sorted.begin(), sorted.end()) << '\n';
}
```

```output
30
40
5
20
3
```

`it + 2` works on a vector and **does not compile** on a set, because a set
iterator can only step one position at a time.

`std::next`, `std::prev`, `std::advance` and `std::distance` work on both. They
are the portable forms, and on a vector they compile down to the same
arithmetic.

| Iterator kind | Containers | Supports |
| --- | --- | --- |
| Random access | `vector`, `array`, `deque`, raw arrays | `+ n`, `- n`, `<`, `[]` |
| Bidirectional | `map`, `set`, `list` | `++`, `--` |
| Forward | `forward_list`, unordered containers | `++` only |

That table explains most of the compile errors beginners get from the
algorithms: `std::sort` needs random access, so it works on a vector and not on
a `std::list`, which has its own `sort` method instead.

## Reverse and const

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    for (auto it = values.rbegin(); it != values.rend(); ++it) {
        std::cout << *it << ' ';
    }
    std::cout << '\n';

    for (auto it = values.cbegin(); it != values.cend(); ++it) {
        std::cout << *it << ' ';
    }
    std::cout << '\n';

    std::cout << *values.rbegin() << " is the last element\n";
}
```

```output
30 20 10 
10 20 30 
30 is the last element
```

`rbegin()` walks backwards, and note that `++it` still moves it **along** — a
reverse iterator reverses the meaning of increment rather than asking you to
decrement.

`cbegin()` gives a `const_iterator`, through which you cannot write. Use it when
the loop only reads; a `const` container gives you one automatically.

## Why algorithms take two of them

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{5, 3, 9, 1, 7};

    std::sort(values.begin(), values.end());
    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';

    std::sort(values.begin(), values.begin() + 3, std::greater<int>());
    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';

    auto found = std::find(values.begin(), values.end(), 9);
    std::cout << (found != values.end()) << ' ' << *found << '\n';
    std::cout << std::count(values.begin(), values.end(), 7) << '\n';
}
```

```output
1 3 5 7 9 
5 3 1 7 9 
1 9
1
```

A pair of iterators is a **range**, and a range can be part of a container. The
second sort reordered only the first three elements, which no method taking a
whole container could express.

That is the whole reason the standard library is built this way: one `std::sort`
works on a vector, an array, part of either, and any type that provides the
right iterators.

`std::find` returns `end()` when there is no match, which is why the result is
always compared against `end()` before being dereferenced.

## Why it works

An iterator is whatever behaves like a position. For a `std::vector` it is
usually a plain pointer, or a thin class wrapping one in debug builds. For a
`std::map` it is a pointer to a tree node that knows how to find the next node
in order.

The operators are the interface: `*`, `++`, `!=`. A type providing those is an
iterator, and the algorithms are templates that ask for nothing else.

A range-based for is rewritten by the compiler into roughly this:

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    {
        auto first = values.begin();
        auto last = values.end();
        for (; first != last; ++first) {
            int value = *first;
            std::cout << value << ' ';
        }
    }
    std::cout << '\n';
}
```

```output
10 20 30 
```

Two consequences follow from that rewriting. `end()` is called **once**, before
the loop, so changing the container inside the loop invalidates it. And `auto`
versus `auto&` in the loop variable is simply `int value = *first` versus
`int& value = *first`.

## Common mistakes

**Dereferencing `end()`.** It is a position, not an element.

**`<` instead of `!=`.** Only random-access iterators support it.

**`++it` after `it = container.erase(it)`.** It skips an element.

**Using an iterator after a `push_back`.** A reallocation invalidates it.

**Forgetting to compare `std::find` against `end()`.** The miss case
dereferences an invalid position.

**`std::sort` on a `std::list`.** Use the member `sort`; the iterators are not
random access.

## Practice

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    for (std::size_t i = 0; i < values.size(); ++i) {
        if (values[i] == 2) {
            values.push_back(99);
        }
    }

    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';
    std::cout << values.size() << '\n';
}
```

<details><summary>Growing a vector while looping over it by index.</summary>

```output
1 2 3 99 
4
```

This one is correct, and the same loop written with iterators would not be.

The index version re-reads `size()` on every iteration and re-indexes the
vector each time, so a reallocation changes nothing it is holding. An iterator
loop caches `end()` before the first iteration and holds a position into the
buffer, both of which a `push_back` can invalidate.

So when a loop has to add to the container it is reading, loop by index. When it
only reads, use a range-based for.

</details>

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apples", 3}, {"pears", 7}, {"plums", 2}};

    for (auto it = stock.begin(); it != stock.end(); ) {
        if (it->second < 5) {
            it = stock.erase(it);
        } else {
            ++it;
        }
    }

    for (const auto& [name, count] : stock) {
        std::cout << name << '=' << count << ' ';
    }
    std::cout << '\n';
    std::cout << stock.size() << '\n';
}
```

<details><summary>The same erase loop, on a map this time.</summary>

```output
pears=7 
1
```

Identical shape, and that is the point. `map::erase` also returns the next
iterator, so the same pattern works unchanged.

The difference is what survives: erasing from a map invalidates **only** the
erased iterator, while erasing from a vector invalidates everything from that
position onwards. The loop is written to be safe either way.

In C++20, `std::erase_if(stock, ...)` does this in one line for a map as well.

</details>

:::keypoints
- `begin()` is the first element and `end()` is one past the last; never
  dereference `end()`.
- Compare with `!=`, because `<` needs a random-access iterator.
- `it = container.erase(it)` is the erase-while-looping pattern; do not increment
  as well.
- `std::next`, `std::prev` and `std::distance` work on containers where `+ n`
  does not.
- Algorithms take a pair of iterators so they can work on part of any container.
:::
