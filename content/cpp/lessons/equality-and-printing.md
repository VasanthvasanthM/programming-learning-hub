---
title: C++ equality, ordering, hashing and printing
description: How a defaulted operator== gives you comparison for free, what the spaceship operator generates, and why a type needs a hash to go in an unordered_set.
kind: lesson
track: cpp
block: F · Objects
order: 40
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Write operator== = default for field-by-field equality and operator<=> = default for ordering. Printing needs an operator<< of your own, and an unordered container needs a std::hash specialisation.
faq:
  - question: How do I compare two objects of my class?
    answer: Declare bool operator==(const T&) const = default; and the compiler compares every field in order. That is C++20; before it you wrote the comparison by hand.
  - question: What is the spaceship operator?
    answer: operator<=>, which returns an ordering rather than a bool. Defaulting it generates <, <=, > and >= from one line, and == as well if you default that too.
  - question: Why does my type not work in an unordered_set?
    answer: Because std::hash has no specialisation for it. Write one in namespace std, combining the hashes of the fields.
  - question: Does C++ have toString?
    answer: No. Printing goes through operator<< taking a std::ostream, which is why your type works with std::cout, files and string streams alike.
  - question: Does == compare contents or addresses?
    answer: Whatever you define it to. For a class with no operator== it does not compile at all, which is safer than Java's silent reference comparison.
---

Default `operator==` and the compiler compares every field.

```cpp main.cpp
#include <iostream>
#include <string>

struct Point {
    int x = 0;
    int y = 0;

    bool operator==(const Point&) const = default;
};

struct Person {
    std::string name;
    int age = 0;

    bool operator==(const Person&) const = default;
};

int main() {
    Point a{1, 2};
    Point b{1, 2};
    Point c{3, 4};

    std::cout << (a == b) << ' ' << (a == c) << ' ' << (a != c) << '\n';

    Person ana{"ana", 30};
    Person alsoAna{"ana", 30};
    std::cout << (ana == alsoAna) << '\n';
}
```

```output
1 0 1
1
```

One line per class and equality works, including `!=`, which the compiler
generates from `==`.

It compares fields **in declaration order** and stops at the first difference.
For `Person` that means comparing the string by content, because that is what
`std::string`'s own `==` does.

:::note
This is C++20. Before it, every class needed `operator==` written out by hand,
which is why older code has so much of it — and why so much of that code
compares one field too few.
:::

## Ordering

```cpp main.cpp
#include <compare>
#include <iostream>
#include <set>
#include <string>
#include <vector>
#include <algorithm>

struct Version {
    int major = 0;
    int minor = 0;

    auto operator<=>(const Version&) const = default;
    bool operator==(const Version&) const = default;
};

int main() {
    Version a{1, 9};
    Version b{2, 0};

    std::cout << (a < b) << ' ' << (a > b) << ' ' << (a <= a) << '\n';

    std::vector<Version> versions{{2, 1}, {1, 9}, {2, 0}};
    std::sort(versions.begin(), versions.end());
    for (const auto& v : versions) {
        std::cout << v.major << '.' << v.minor << ' ';
    }
    std::cout << '\n';

    std::set<Version> sorted{{2, 0}, {1, 9}};
    std::cout << sorted.size() << ' ' << sorted.begin()->major << '\n';
}
```

```output
1 0 1
1.9 2.0 2.1 
2 1
```

`auto operator<=>(const Version&) const = default;` generates `<`, `<=`, `>` and
`>=`, comparing fields in order until one differs.

That one line is what makes the type sortable, usable as a `std::map` key and
usable in a `std::set`. Writing the four operators by hand is where the
"compares only the major version" bug comes from.

`<=>` does not generate `==`, so default that separately. The reason is
performance: comparing for equality can stop early in ways ordering cannot.

| Default | You get |
| --- | --- |
| `operator==` | `==` and `!=` |
| `operator<=>` | `<`, `<=`, `>`, `>=` |
| both | all six |

## Printing

```cpp main.cpp
#include <iostream>
#include <sstream>
#include <string>

struct Money {
    int pounds = 0;
    int pence = 0;
};

std::ostream& operator<<(std::ostream& out, const Money& money) {
    out << "£" << money.pounds << '.';
    if (money.pence < 10) {
        out << '0';
    }
    return out << money.pence;
}

int main() {
    Money price{12, 5};

    std::cout << price << '\n';
    std::cout << "total: " << price << " exactly\n";

    std::ostringstream text;
    text << price;
    std::cout << text.str().size() << " characters\n";
}
```

```output
£12.05
total: £12.05 exactly
7 characters
```

C++ has no `toString`. Printing goes through `operator<<`, and the signature is
always the same shape: take the stream by reference, take your type by `const&`,
return the stream.

Returning the stream is what lets it chain, so `"total: " << price << " exactly"`
works in one statement.

The payoff is that one function covers everything. `std::cout`, a file stream and
a `std::ostringstream` are all `std::ostream`, so the same operator serves all
three — which is how the character count above was measured.

:::note
The pound sign is written as a string, `"£"`, and not as a character. It is two
bytes in UTF-8, and a `char` holds one — written `'£'` it becomes a
multi-character constant and prints a large number instead.

That is also why the length above counts the bytes rather than the symbols.
:::

## Hashing

```cpp main.cpp
#include <iostream>
#include <string>
#include <unordered_set>

struct Point {
    int x = 0;
    int y = 0;

    bool operator==(const Point&) const = default;
};

template <>
struct std::hash<Point> {
    std::size_t operator()(const Point& point) const noexcept {
        std::size_t first = std::hash<int>{}(point.x);
        std::size_t second = std::hash<int>{}(point.y);
        return first ^ (second + 0x9e3779b9 + (first << 6) + (first >> 2));
    }
};

int main() {
    std::unordered_set<Point> points;

    points.insert({1, 2});
    points.insert({1, 2});
    points.insert({3, 4});

    std::cout << points.size() << '\n';
    std::cout << points.contains({1, 2}) << ' ' << points.contains({9, 9}) << '\n';

    Point sample{1, 2};
    std::cout << (std::hash<Point>{}(sample) == std::hash<Point>{}(Point{1, 2})) << '\n';
}
```

```output
2
1 0
1
```

An unordered container needs two things from a type: `operator==` and a
`std::hash` specialisation. Without the hash it does not compile, and the error
is long.

The combining expression is the one Boost popularised. Do **not** use
`first ^ second` alone — for a `Point`, `{1, 2}` and `{2, 1}` would then hash
identically, and every symmetric pair would collide.

The page checks that equal values hash equally, which is the rule that matters.
It does not print the hash itself: the value is unspecified and differs between
library versions.

:::warning
Equal objects must have equal hashes. Break that and an `unordered_set` will
hold duplicates, or fail to find something it contains. If you add a field to
`operator==`, add it to the hash in the same commit.
:::

## Why it works

A defaulted comparison is written by the compiler as a field-by-field comparison
in declaration order. That is all — there is no reflection and no run-time type
information involved, and the generated code is what you would have written.

`operator<=>` returns an **ordering** rather than a `bool`, which is what lets
one function generate four:

```cpp main.cpp
#include <compare>
#include <iostream>

int main() {
    auto result = 1 <=> 2;

    std::cout << (result < 0) << ' ' << (result == 0) << ' ' << (result > 0) << '\n';
    std::cout << ((2 <=> 2) == 0) << '\n';
    std::cout << std::is_same_v<decltype(1 <=> 2), std::strong_ordering> << '\n';
    std::cout << std::is_same_v<decltype(1.0 <=> 2.0), std::partial_ordering> << '\n';
}
```

```output
1 0 0
1
1
1
```

Integers give a `strong_ordering` — every pair is less, equal or greater.
Floating point gives a `partial_ordering`, because `NaN` compares as none of
those.

| Ordering | Means |
| --- | --- |
| `std::strong_ordering` | equal values are interchangeable |
| `std::weak_ordering` | equivalent values may differ in ways you ignore |
| `std::partial_ordering` | some pairs are not comparable at all |

A defaulted `<=>` picks the weakest one its fields need, which is why the return
type is written `auto`.

Hashing is a separate mechanism, not generated for you. `std::hash` is a template
that containers instantiate for the key type, and specialising it for your type
is how you plug in. That is also why adding a field to a class breaks nothing
until someone puts it in an `unordered_set` — the hash is only consulted there.

## Common mistakes

**Defaulting `<=>` and expecting `==`.** Default both.

**Comparing a subset of the fields.** Two different objects compare equal.

**`first ^ second` as a hash.** Symmetric pairs collide.

**Changing `operator==` and not the hash.** Unordered containers break quietly.

**An `operator<<` that does not return the stream.** Chaining stops compiling.

**A member `operator<<`.** The left operand is the stream, so it must be a free
function.

## Practice

```cpp main.cpp
#include <iostream>
#include <string>

struct User {
    std::string name;
    int id = 0;

    bool operator==(const User& other) const {
        return id == other.id;
    }
};

int main() {
    User a{"ana", 1};
    User renamed{"ana smith", 1};
    User other{"ana", 2};

    std::cout << (a == renamed) << '\n';
    std::cout << (a == other) << '\n';
    std::cout << (a != renamed) << '\n';
}
```

<details><summary>Equality written by hand, comparing only the id.</summary>

```output
1
0
0
```

Two users with different names compare equal, because the author decided the
`id` is the identity.

That is a legitimate choice — it is what a database row looks like — and it is
worth being deliberate about. A defaulted `operator==` would have compared the
name too and reported 0 on the first line.

Note that `!=` still works. The compiler generates it from `==` whether you
defaulted the comparison or wrote it, so there is never a reason to write `!=`
yourself in modern C++.

The trap with a partial equality is hashing: a `std::hash<User>` must then hash
**only the id**, or two equal users will hash differently and an
`unordered_set` will keep both.

</details>

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

struct Version {
    int major = 0;
    int minor = 0;

    bool operator<(const Version& other) const {
        return major < other.major;
    }
};

int main() {
    std::map<Version, std::string> releases;
    releases[{2, 0}] = "previous";
    releases[{2, 1}] = "current";
    releases[{1, 9}] = "old";

    std::cout << releases.size() << '\n';
    for (const auto& [version, label] : releases) {
        std::cout << version.major << '.' << version.minor << '=' << label << ' ';
    }
    std::cout << '\n';
}
```

<details><summary>A map keyed by a type whose operator&lt; reads one field.</summary>

```output
2
1.9=old 2.0=current 
```

Two entries, and `2.0` is labelled `current`.

The comparator looks only at `major`, so the map treats `{2, 0}` and `{2, 1}` as
the **same key** — neither is less than the other. The second assignment
therefore overwrote the first's value while keeping the first's key.

That is worse than the `std::set` version of this bug, because nothing is
obviously missing: the map has a key that was inserted and a value that belongs
to a different one.

`auto operator<=>(const Version&) const = default;` compares both fields and
makes the whole class of mistake impossible. Write that instead of a hand-rolled
`operator<`.

</details>

:::keypoints
- `bool operator==(const T&) const = default;` compares every field and gives you
  `!=`.
- `auto operator<=>(const T&) const = default;` gives the four relational
  operators.
- Default both — `<=>` does not generate `==`.
- Printing is a free `operator<<` taking `std::ostream&` and returning it.
- An unordered container needs a `std::hash` specialisation, and equal objects
  must hash equally.
:::
