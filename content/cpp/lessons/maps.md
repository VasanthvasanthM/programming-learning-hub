---
title: C++ std::map and unordered_map
description: Which map to choose, why operator[] inserts when you only meant to read, and the iteration order each one does and does not promise.
kind: lesson
track: cpp
block: C · Data structures
order: 19
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: std::map keeps keys sorted and std::unordered_map hashes them. The trap in both is operator[], which inserts a default-constructed value when the key is missing — so use find or at to read.
faq:
  - question: Which should I use, map or unordered_map?
    answer: unordered_map for plain lookups, since hashing is faster than tree walking. map when you need the keys in sorted order, or ranges of keys.
  - question: Why did reading from a map insert something?
    answer: Because operator[] is defined to insert a default-constructed value when the key is absent. Use find or at to read without changing the map.
  - question: Can I rely on the iteration order?
    answer: For std::map, yes — it is sorted by key. For unordered_map, no, and it changes with the number of elements and between library versions.
  - question: What can be a key?
    answer: For map, anything with operator< or a comparator. For unordered_map, anything with a std::hash specialisation and operator== — which your own types do not have until you write them.
  - question: Why is at() the odd one out?
    answer: Because it throws std::out_of_range for a missing key, while operator[] inserts and find returns end(). Three functions, three different answers to the same question.
---

A map stores values under keys. C++ has two, and they differ in how they find
things.

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock;

    stock["apples"] = 3;
    stock["pears"] = 12;
    stock.insert({"plums", 7});
    stock.emplace("cherries", 2);

    std::cout << stock.size() << '\n';
    std::cout << stock["apples"] << '\n';
    std::cout << stock.count("pears") << ' ' << stock.contains("plums") << '\n';

    for (const auto& [name, count] : stock) {
        std::cout << name << '=' << count << ' ';
    }
    std::cout << '\n';
}
```

```output
4
3
1 1
apples=3 cherries=2 pears=12 plums=7 
```

The output is **alphabetical**, not insertion order. `std::map` is a sorted
container — that is its defining property, and it is why these examples are safe
to publish with exact output.

`contains` is C++20; `count` returning 0 or 1 is the older way to ask.

## operator[] inserts

This is the trap, and it has no equivalent in Java.

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apples", 3}};

    std::cout << "size before: " << stock.size() << '\n';

    int count = stock["plums"];

    std::cout << "read gave: " << count << '\n';
    std::cout << "size after: " << stock.size() << '\n';
    std::cout << "plums is now present: " << stock.contains("plums") << '\n';
}
```

```output
size before: 1
read gave: 0
size after: 2
plums is now present: 1
```

Reading a missing key **inserted** it, with a value-initialised zero.

That is by design: `operator[]` returns a reference, so it has to have something
to refer to. It is what makes `++counts[word]` work for counting.

But it means a `const` map has no `operator[]` at all, and that a lookup in a loop
can silently double the size of your map.

## The three ways to read

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apples", 3}};

    std::cout << stock.at("apples") << '\n';

    try {
        std::cout << stock.at("plums") << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << "at() threw for a missing key\n";
    }

    if (auto found = stock.find("plums"); found == stock.end()) {
        std::cout << "find() returned end()\n";
    }

    std::cout << "size is still " << stock.size() << '\n';
}
```

```output
3
at() threw for a missing key
find() returned end()
size is still 1
```

| Call | Missing key |
| --- | --- |
| `map[key]` | **inserts** a default value |
| `map.at(key)` | throws `std::out_of_range` |
| `map.find(key)` | returns `end()`, changes nothing |
| `map.contains(key)` | `false`, changes nothing |

Use `find` when you want the value if it is there, `at` when its absence is an
error, and `[]` only when inserting is what you intend.

## Counting

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> words{"red", "blue", "red", "green", "red"};
    std::map<std::string, int> counts;

    for (const auto& word : words) {
        ++counts[word];
    }

    for (const auto& [word, count] : counts) {
        std::cout << word << '=' << count << ' ';
    }
    std::cout << '\n';
}
```

```output
blue=1 green=1 red=3 
```

`++counts[word]` is the idiom, and it relies on the inserting behaviour: the first
time a word appears, `[]` creates a zero and `++` makes it one.

## unordered_map

```cpp main.cpp
#include <iostream>
#include <string>
#include <unordered_map>

int main() {
    std::unordered_map<std::string, int> stock{
        {"apples", 3}, {"pears", 12}, {"plums", 7}};

    std::cout << stock.at("pears") << '\n';
    std::cout << stock.size() << ' ' << stock.contains("plums") << '\n';
    std::cout << "bucket count is at least size: " << (stock.bucket_count() >= stock.size()) << '\n';
}
```

```output
12
3 1
bucket count is at least size: 1
```

The iteration order is **not** printed here, and that is the point of the
example. A `std::unordered_map` promises no order, and the order it happens to
produce depends on the number of buckets, the hash function and the library
version.

When the output order matters, either use a `std::map` or collect the keys and
sort them:

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <string>
#include <unordered_map>
#include <vector>

int main() {
    std::unordered_map<std::string, int> stock{
        {"pears", 12}, {"apples", 3}, {"plums", 7}};

    std::vector<std::string> keys;
    keys.reserve(stock.size());
    for (const auto& [name, count] : stock) {
        keys.push_back(name);
    }
    std::sort(keys.begin(), keys.end());

    for (const auto& key : keys) {
        std::cout << key << '=' << stock.at(key) << ' ';
    }
    std::cout << '\n';
}
```

```output
apples=3 pears=12 plums=7 
```

Sorting is a decision you made, so it is reproducible.

## Choosing between them

| | `std::map` | `std::unordered_map` |
| --- | --- | --- |
| Order | sorted by key | none promised |
| Lookup | logarithmic | constant on average |
| Needs | `operator<` | `std::hash` and `operator==` |
| Memory | lower overhead per element | buckets plus nodes |
| Range queries | `lower_bound`, `upper_bound` | not possible |

The names mislead slightly: `std::map` is a balanced tree, not a hash map, and it
is the **slower** of the two for plain lookups. Reach for `unordered_map` by
default and `map` when you need the order.

```cpp main.cpp
#include <iostream>
#include <map>

int main() {
    std::map<int, std::string> events{
        {10, "ten"}, {20, "twenty"}, {30, "thirty"}};

    auto from = events.lower_bound(15);
    auto to = events.upper_bound(25);

    for (auto it = from; it != to; ++it) {
        std::cout << it->first << '=' << it->second << ' ';
    }
    std::cout << '\n';

    std::cout << events.begin()->first << ' ' << events.rbegin()->first << '\n';
}
```

```output
20=twenty 
10 30
```

Range queries are what a sorted map is for, and an `unordered_map` cannot do them
at all.

## Keys of your own type

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

struct Version {
    int major;
    int minor;

    bool operator<(const Version& other) const {
        return major != other.major ? major < other.major : minor < other.minor;
    }
};

int main() {
    std::map<Version, std::string> releases{
        {{2, 1}, "current"}, {{1, 9}, "old"}, {{2, 0}, "previous"}};

    for (const auto& [version, label] : releases) {
        std::cout << version.major << '.' << version.minor << '=' << label << ' ';
    }
    std::cout << '\n';
}
```

```output
1.9=old 2.0=previous 2.1=current 
```

A `std::map` key needs `operator<` and nothing else. The map sorted the versions
correctly because that operator defines the order.

An `unordered_map` key needs a `std::hash` specialisation as well, which is
considerably more work — one reason `std::map` is often the easier choice for a
custom key.

## Why it works

`std::map` is a balanced binary search tree, usually a red-black tree. Each
element is a separately allocated node holding a key, a value and three pointers.

That is why it is sorted, why lookup is logarithmic rather than constant, and why
its iterators stay valid when you insert — the other nodes do not move.

`std::unordered_map` is a hash table: an array of buckets, each a list of nodes
whose keys hash to it. Lookup hashes the key and scans one short bucket.

| | `map` | `unordered_map` |
| --- | --- | --- |
| Insert invalidates iterators | no | **rehash does** |
| Erase invalidates | only the erased one | only the erased one |
| Elements move when it grows | never | never — the nodes stay put |

Both store elements as nodes, which is why neither has the vector's
reallocation problem. Only the *bucket array* is reallocated on a rehash, which
invalidates iterators but not references to the values.

## Common mistakes

**Reading with `[]`.** It inserts. Use `find` or `at`.

**Relying on `unordered_map` order.** There is none.

**Expecting `std::map` to be a hash map.** It is a tree, and it is slower for
plain lookups.

**`insert` expecting it to overwrite.** It does not; use `[]` or
`insert_or_assign`.

**A custom key in an `unordered_map` with no `std::hash`.** It will not compile,
and the error is long.

**`[]` on a `const` map.** There is no such overload.

## Practice

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apples", 3}};

    stock.insert({"apples", 99});
    std::cout << stock["apples"] << '\n';

    stock["apples"] = 99;
    std::cout << stock["apples"] << '\n';

    stock.insert_or_assign("apples", 42);
    std::cout << stock["apples"] << '\n';
}
```

<details><summary>Three ways to write to an existing key.</summary>

```output
3
99
42
```

`insert` did **nothing**, because the key already existed. It does not overwrite
and it does not complain — it just reports `false` in the pair you ignored.

`operator[]` and `insert_or_assign` both replaced the value.

That silent no-op is the other half of the `operator[]` trap: one function inserts
when you meant to read, and the other declines to write when you meant to update.

</details>

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

void report(const std::map<std::string, int>& stock) {
    std::cout << stock.at("apples") << '\n';
    std::cout << stock.contains("plums") << '\n';
}

int main() {
    std::map<std::string, int> stock{{"apples", 3}};
    report(stock);
    std::cout << "size after report: " << stock.size() << '\n';
}
```

<details><summary>Why does report take a const reference, and what can it not do?</summary>

```output
3
0
size after report: 1
```

The size is unchanged, which is the whole point.

Because the parameter is `const`, `operator[]` is not available inside `report` —
the compiler rejects `stock["plums"]` there. So a `const` reference makes the
inserting trap **impossible** rather than merely unlikely.

That is a good habit for any function that only reads a map: take it as
`const std::map<...>&` and let the compiler enforce it.

</details>

:::keypoints
- `operator[]` inserts a default value for a missing key; `find` and `at` do not.
- `std::map` is a sorted tree; `std::unordered_map` is a hash table and is faster
  to look up.
- Never rely on `unordered_map` iteration order.
- `insert` does not overwrite an existing key — use `insert_or_assign`.
- Taking a map as `const&` removes `operator[]` and with it the inserting trap.
:::
