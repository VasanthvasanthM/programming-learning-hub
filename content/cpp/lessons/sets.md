---
title: C++ std::set and unordered_set
description: A container that stores each value once, keeps it sorted if you use std::set, and tells you whether an insert was new.
kind: lesson
track: cpp
block: C · Data structures
order: 20
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A set stores unique values. std::set keeps them sorted, std::unordered_set hashes them and promises no order at all. insert reports whether the value was new, which is the cheapest way to detect a duplicate.
faq:
  - question: What is the difference between set and unordered_set?
    answer: std::set is a sorted tree with logarithmic lookup; std::unordered_set is a hash table with constant average lookup and no order. Same rules as map and unordered_map.
  - question: How do I know whether insert added anything?
    answer: It returns a pair of an iterator and a bool. The bool is false when the value was already there, and nothing is overwritten.
  - question: Can I change an element of a set?
    answer: No. Elements are const, because changing one would break the ordering or the hash bucket it lives in. Erase it and insert the new value.
  - question: Is there a multiset?
    answer: Yes, std::multiset and std::unordered_multiset allow duplicates, and count then returns more than one.
  - question: How do I find common elements between two sets?
    answer: std::set_intersection, which works on any two sorted ranges. std::set is already sorted, which is what makes it the easy case.
---

A set stores each value **once**.

```cpp main.cpp
#include <iostream>
#include <set>
#include <string>

int main() {
    std::set<std::string> seen;

    seen.insert("pears");
    seen.insert("apples");
    seen.insert("pears");

    std::cout << seen.size() << '\n';
    std::cout << seen.contains("apples") << ' ' << seen.contains("plums") << '\n';

    for (const auto& item : seen) {
        std::cout << item << ' ';
    }
    std::cout << '\n';
}
```

```output
2
1 0
apples pears 
```

Three inserts, two elements. The duplicate was silently ignored — no error, no
overwrite.

The output is alphabetical because `std::set` is sorted, the same as `std::map`.
That is why exact output is safe to publish here.

## insert tells you whether it was new

```cpp main.cpp
#include <iostream>
#include <set>
#include <string>

int main() {
    std::set<std::string> seen;

    auto [first, firstIsNew] = seen.insert("ana");
    auto [second, secondIsNew] = seen.insert("ana");

    std::cout << firstIsNew << ' ' << secondIsNew << '\n';
    std::cout << *first << ' ' << *second << '\n';
    std::cout << (first == second) << '\n';
}
```

```output
1 0
ana ana
1
```

`insert` returns a pair: where the value is, and whether it was added.

Both iterators point at the **same element**, which is why the comparison is
true. The second insert found the existing one instead of making another.

That bool is the cheapest duplicate check there is — one lookup instead of a
`contains` followed by an `insert`.

```cpp main.cpp
#include <iostream>
#include <set>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> lines{"ana", "bo", "ana", "cy", "bo"};
    std::set<std::string> seen;

    for (const auto& line : lines) {
        if (!seen.insert(line).second) {
            std::cout << "duplicate: " << line << '\n';
        }
    }

    std::cout << seen.size() << " unique\n";
}
```

```output
duplicate: ana
duplicate: bo
3 unique
```

`.second` is the bool. This is the standard way to report duplicates while
collecting the unique values in one pass.

## Elements cannot be changed

A set element is `const`, even through a non-`const` iterator. Writing
`*found = "zed"` does not compile.

The reason is structural: the value of an element **is** its position. Changing
it would leave the tree out of order, or the hash table pointing at the wrong
bucket, and the container would quietly stop working.

To change a value, erase it and insert the new one.

```cpp main.cpp
#include <iostream>
#include <set>
#include <string>

int main() {
    std::set<std::string> seen{"ana", "bo"};

    seen.erase("ana");
    seen.insert("zed");

    for (const auto& item : seen) {
        std::cout << item << ' ';
    }
    std::cout << '\n';

    std::cout << seen.erase("missing") << " removed\n";
}
```

```output
bo zed 
0 removed
```

`erase` by value returns **how many** it removed, which is 0 or 1 for a set.
Erasing something absent is not an error.

The same rule applies to a `std::map` key: the key is `const` and the value is
not, which is why `for (auto& [key, value] : m)` lets you change `value` but not
`key`.

## unordered_set

```cpp main.cpp
#include <iostream>
#include <string>
#include <unordered_set>

int main() {
    std::unordered_set<std::string> seen{"ana", "bo", "cy"};

    std::cout << seen.size() << '\n';
    std::cout << seen.contains("bo") << '\n';
    std::cout << seen.insert("bo").second << '\n';
    std::cout << seen.count("zed") << '\n';
}
```

```output
3
1
0
0
```

Everything behaves the same except the order, and the order is not printed
because there is none to rely on.

Choose it for plain membership tests, where it is faster. Choose `std::set` when
you want the values sorted or need ranges of them.

| | `std::set` | `std::unordered_set` |
| --- | --- | --- |
| Order | sorted | none promised |
| Lookup | logarithmic | constant on average |
| Needs | `operator<` | `std::hash` and `operator==` |
| `lower_bound` | yes | no |

## Duplicates on purpose

```cpp main.cpp
#include <iostream>
#include <set>

int main() {
    std::multiset<int> scores{5, 3, 5, 9, 5};

    std::cout << scores.size() << '\n';
    std::cout << scores.count(5) << '\n';

    for (int score : scores) {
        std::cout << score << ' ';
    }
    std::cout << '\n';

    scores.erase(scores.find(5));
    std::cout << scores.count(5) << '\n';

    std::cout << scores.erase(5) << " more removed\n";
    std::cout << scores.size() << '\n';
}
```

```output
5
3
3 5 5 5 9 
2
2 more removed
2
```

A `std::multiset` keeps duplicates and `count` becomes genuinely useful.

Notice the two erases. `erase(iterator)` removes **one** element, while
`erase(value)` removes **all** of them and returns how many. Mixing those up
deletes more than you expected.
## Comparing two sets

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <iterator>
#include <set>
#include <string>

int main() {
    std::set<std::string> monday{"ana", "bo", "cy"};
    std::set<std::string> tuesday{"bo", "cy", "dee"};

    std::set<std::string> both;
    std::set_intersection(monday.begin(), monday.end(),
                          tuesday.begin(), tuesday.end(),
                          std::inserter(both, both.begin()));

    std::set<std::string> mondayOnly;
    std::set_difference(monday.begin(), monday.end(),
                        tuesday.begin(), tuesday.end(),
                        std::inserter(mondayOnly, mondayOnly.begin()));

    for (const auto& name : both) std::cout << name << ' ';
    std::cout << '\n';
    for (const auto& name : mondayOnly) std::cout << name << ' ';
    std::cout << '\n';
}
```

```output
bo cy 
ana 
```

`set_intersection` and `set_difference` need **sorted** ranges, which a
`std::set` already is. They work on sorted vectors too, and not on an
`unordered_set` at all.

`std::inserter` is the adaptor that turns "write the results here" into inserts
rather than overwrites.

## Why it works

A `std::set` is the same red-black tree as a `std::map`, storing only the key. A
`std::unordered_set` is the same hash table as an `unordered_map`, with no
separate value.

That is not a metaphor — in most implementations they share the code. Everything
you know about one applies to the other:

| | `set` and `map` | `unordered_set` and `unordered_map` |
| --- | --- | --- |
| Structure | balanced tree | buckets of nodes |
| Iteration order | sorted | unspecified |
| Insert invalidates iterators | no | a rehash does |
| Element is `const` | yes | yes |

The one thing a set has that a map does not is `std::set_intersection` and its
relatives, and even those are algorithms over sorted ranges rather than anything
the container provides.

## Common mistakes

**Expecting `insert` to overwrite.** It declines, and says so in `.second`.

**Trying to modify an element.** They are `const`; erase and reinsert.

**`erase(iterator)` when you meant `erase(value)`,** or the reverse. One removes
a single element, the other every match.

**Relying on `unordered_set` order.** There is none.

**`set_intersection` on an `unordered_set`.** The ranges must be sorted.

**Using a set where a vector would do.** For a handful of values, a sorted
vector is usually faster and simpler.

## Practice

```cpp main.cpp
#include <iostream>
#include <set>
#include <vector>

int main() {
    std::vector<int> values{5, 1, 5, 3, 1};

    std::set<int> unique(values.begin(), values.end());

    for (int value : unique) std::cout << value << ' ';
    std::cout << '\n';
    std::cout << unique.size() << " of " << values.size() << '\n';
}
```

<details><summary>A set built straight from a vector.</summary>

```output
1 3 5 
3 of 5
```

Every container takes an iterator pair, so one line both **deduplicates and
sorts** the vector.

That is the shortest answer to "what distinct values are in here", and it is
worth remembering as an idiom rather than writing the loop.

If you want the result back as a vector, construct one from the set the same
way.

</details>

```cpp main.cpp
#include <iostream>
#include <set>

struct Version {
    int major;
    int minor;

    bool operator<(const Version& other) const {
        return major < other.major;
    }
};

int main() {
    std::set<Version> releases{{2, 0}, {2, 1}, {1, 9}};

    std::cout << releases.size() << '\n';
    for (const auto& v : releases) {
        std::cout << v.major << '.' << v.minor << ' ';
    }
    std::cout << '\n';
}
```

<details><summary>Three versions inserted. How many are in the set?</summary>

```output
2
1.9 2.0 
```

Two, and `2.1` is the one that vanished.

The comparator looks only at `major`, so as far as the set is concerned `2.0`
and `2.1` are the **same value** — neither is less than the other. A set calls
that equivalent and keeps the first.

This is the trap in writing your own `operator<`: a set does not use `==` at
all. It decides two values are the same when `a < b` and `b < a` are both false.
An incomplete comparator therefore loses data silently.

Compare every field that matters, in order, and `std::tie` makes that one line.

</details>

:::keypoints
- A set stores unique values; `insert` reports in `.second` whether it added one.
- `std::set` is sorted; `std::unordered_set` promises no order.
- Elements are `const` — erase and reinsert to change one.
- `erase(iterator)` removes one element, `erase(value)` removes every match.
- A set treats values as equal when neither is less than the other, so a partial
  `operator<` discards data.
:::
