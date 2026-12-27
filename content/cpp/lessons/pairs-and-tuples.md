---
title: C++ pair, tuple and structured bindings
description: How to return two values from a function, why a struct is usually better than a tuple, and the one line that unpacks either into named variables.
kind: lesson
track: cpp
block: C · Data structures
order: 18
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: std::pair and std::tuple hold a fixed number of values of different types, and structured bindings unpack them into named variables. For anything a reader has to understand, a small struct with real field names is better than either.
faq:
  - question: Should I return a tuple or a struct?
    answer: A struct, almost always. first and second tell a reader nothing, while a struct with named fields documents itself and can gain methods later.
  - question: What are structured bindings?
    answer: auto [a, b] = thing; which declares a and b from the parts of a pair, tuple, array or plain struct. Added in C++17 and the main reason pairs are tolerable.
  - question: Can I modify through a structured binding?
    answer: Yes, with auto&. Plain auto copies the whole object first, which is the same trap as in a range-based for.
  - question: Why does std::tie still exist?
    answer: For assigning to variables that already exist, and for writing comparison operators compactly. Structured bindings always declare new variables.
  - question: What does std::ignore do?
    answer: It discards one element in a std::tie. With structured bindings you simply name the variable and accept the unused-variable warning, or mark it [[maybe_unused]].
---

A `std::pair` holds two values, which may be of different types.

```cpp main.cpp
#include <iostream>
#include <string>
#include <utility>

int main() {
    std::pair<std::string, int> entry{"ana", 30};

    std::cout << entry.first << ' ' << entry.second << '\n';

    auto made = std::make_pair("bo", 25);
    std::cout << made.first << ' ' << made.second << '\n';

    entry.second = 31;
    std::cout << entry.second << '\n';
}
```

```output
ana 30
bo 25
31
```

`first` and `second` are the names you get, and they are the problem with pairs:
nothing in the code says which is the name and which is the age.

## Structured bindings

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>
#include <utility>

int main() {
    std::pair<std::string, int> entry{"ana", 30};

    auto [name, age] = entry;
    std::cout << name << " is " << age << '\n';

    std::map<std::string, int> stock{{"apples", 3}, {"pears", 7}};

    for (const auto& [item, count] : stock) {
        std::cout << item << '=' << count << ' ';
    }
    std::cout << '\n';

    for (auto& [item, count] : stock) {
        count *= 2;
    }
    std::cout << stock["apples"] << '\n';
}
```

```output
ana is 30
apples=3 pears=7 
6
```

`auto [name, age] = entry;` unpacks the pair into two named variables. That is
C++17, and it is what makes pairs bearable to read.

The same `auto` versus `auto&` rule applies as in a range-based for: plain `auto`
copies, `auto&` references. The second loop doubled the real values because it
used `auto&`.

## Tuples

```cpp main.cpp
#include <iostream>
#include <string>
#include <tuple>

std::tuple<std::string, int, double> describe() {
    return {"ana", 30, 1.72};
}

int main() {
    auto [name, age, height] = describe();
    std::cout << name << ' ' << age << ' ' << height << '\n';

    auto record = describe();
    std::cout << std::get<0>(record) << ' ' << std::get<1>(record) << '\n';
    std::cout << std::tuple_size_v<decltype(record)> << " elements\n";
}
```

```output
ana 30 1.72
ana 30
3 elements
```

A tuple holds any number of values. Without structured bindings you reach them
with `std::get<0>` — by **position**, with no name at all.

That is why the first line reads so much better than the second, and why a tuple
with more than two or three elements is usually a design to reconsider.

## A struct is usually better

```cpp main.cpp
#include <iostream>
#include <string>
#include <tuple>

struct Person {
    std::string name;
    int age;
    double heightMetres;
};

Person findPerson() {
    return {"ana", 30, 1.72};
}

int main() {
    Person person = findPerson();
    std::cout << person.name << " is " << person.age << '\n';

    auto [name, age, height] = findPerson();
    std::cout << name << ' ' << age << ' ' << height << '\n';

    std::cout << "a struct works with structured bindings too\n";
}
```

```output
ana is 30
ana 30 1.72
a struct works with structured bindings too
```

The third line is the one to notice. A plain `struct` with public fields
supports structured bindings exactly as a tuple does, **and** gives real field
names at every other use.

So the choice is not "tuple for convenience, struct for clarity". The struct has
both. Prefer it for anything that crosses a function boundary, and keep tuples for
the cases where the parts genuinely have no names.

## Returning several values

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

struct ParseResult {
    bool ok;
    int value;
    std::string error;
};

ParseResult parse(const std::string& text) {
    try {
        return {true, std::stoi(text), ""};
    } catch (const std::exception&) {
        return {false, 0, "not a number: " + text};
    }
}

int main() {
    for (const std::string& input : {"42", "thirty"}) {
        auto [ok, value, error] = parse(input);
        if (ok) {
            std::cout << "parsed " << value << '\n';
        } else {
            std::cout << error << '\n';
        }
    }
}
```

```output
parsed 42
not a number: thirty
```

The named fields make the function readable at the call site as well as inside
it.

`std::optional<int>` would be better still for this particular case, since it
puts the absence in the type — but a struct is the general answer when there is
more than one thing to report.

## std::tie

```cpp main.cpp
#include <iostream>
#include <string>
#include <tuple>

struct Version {
    int major;
    int minor;

    bool operator<(const Version& other) const {
        return std::tie(major, minor) < std::tie(other.major, other.minor);
    }
};

int main() {
    std::string name;
    int age = 0;

    std::tie(name, age) = std::make_pair("ana", 30);
    std::cout << name << ' ' << age << '\n';

    std::cout << (Version{1, 9} < Version{2, 0}) << '\n';
    std::cout << (Version{2, 0} < Version{2, 1}) << '\n';
    std::cout << (Version{2, 1} < Version{2, 1}) << '\n';
}
```

```output
ana 30
1
1
0
```

`std::tie` assigns to variables that **already exist**, which structured bindings
cannot do — they always declare new ones.

The comparison operator is the other common use: `std::tie(a, b) < std::tie(c,
d)` does the whole lexicographic comparison in one line, correctly, rather than
the nested `if` that people write wrongly.

In C++20 a defaulted `operator<=>` is shorter still, and this `tie` form is what
you will find in code written before it.

## Why it works

`std::pair` is a struct with two members called `first` and `second`.
`std::tuple` is a recursive template with members you reach by index. Neither is
magic.

Structured bindings are a compiler rewriting, not a new kind of variable. For a
plain struct, `auto [a, b] = thing;` creates a hidden copy and makes `a` and `b`
**names for its members** — they are not separate variables, which is why `auto&`
behaves as it does.

Three things follow:

**It works on anything with public members**: a pair, a tuple, a `std::array`, a
raw array, and any struct with no private data.

**The number of names must match exactly.** Too few or too many is a compile
error, which is a genuine safety improvement over `std::get<3>` on a two-element
tuple.

**The names cannot be used in a lambda capture** before C++20, which is an
occasional annoyance in older compilers.

```cpp main.cpp
#include <array>
#include <iostream>

int main() {
    std::array<int, 3> values{1, 2, 3};
    auto [a, b, c] = values;
    std::cout << a << b << c << '\n';

    int raw[2] = {7, 8};
    auto [x, y] = raw;
    std::cout << x << y << '\n';
}
```

```output
123
78
```

Both an array and a `std::array` unpack, because the rule is about public members
rather than about any particular library type.

## Common mistakes

**Returning a tuple where a struct would do.** `first` and `second` tell the
reader nothing.

**Plain `auto` in a structured binding when you meant `auto&`.** It copies.

**Expecting `std::tie` to declare variables.** It assigns to existing ones.

**Mismatching the number of names.** A compile error, usefully.

**`std::get<n>` with the wrong index.** Also a compile error — the index must be
a constant.

**Using a tuple with five elements.** Write a struct.

## Practice

```cpp main.cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apples", 3}};

    auto [iterator, inserted] = stock.insert({"apples", 99});
    std::cout << "inserted: " << inserted << '\n';
    std::cout << "value is still " << iterator->second << '\n';

    auto [it2, inserted2] = stock.insert({"pears", 7});
    std::cout << "inserted: " << inserted2 << ", value " << it2->second << '\n';
}
```

<details><summary>What does map::insert return, and what happens on a duplicate key?</summary>

```output
inserted: 0
value is still 3
inserted: 1, value 7
```

`insert` returns a `std::pair<iterator, bool>` — where the element is, and whether
it was actually added.

The first call did **not** insert, because the key was already there, and the
value stayed 3. A `std::map` never overwrites on `insert`; `operator[]` or
`insert_or_assign` does.

This is exactly the return type structured bindings were invented for. Before
C++17 you wrote `result.second` to ask "did it insert?" and nobody reading it knew
what `second` meant.

</details>

```cpp main.cpp
#include <iostream>
#include <string>

struct Point {
    int x;
    int y;
};

int main() {
    Point point{1, 2};

    auto [a, b] = point;
    a = 99;
    std::cout << point.x << ' ' << a << '\n';

    auto& [c, d] = point;
    c = 99;
    std::cout << point.x << ' ' << c << '\n';
}
```

<details><summary>auto then auto&. Which one changes the struct?</summary>

```output
1 99
99 99
```

The second.

`auto [a, b]` copied the whole `Point` first, so `a` names a member of that hidden
copy — assigning to it left the original alone.

`auto& [c, d]` bound to the original, so `c` is a name for `point.x` itself.

Same rule as a range-based for, and the same mistake: plain `auto` copies. Use
`const auto&` to read and `auto&` to modify.

</details>

:::keypoints
- `pair` and `tuple` hold a fixed number of values; `first` and `second` name
  nothing.
- Structured bindings unpack a pair, tuple, array **or plain struct** into named
  variables.
- A struct supports bindings too and keeps its field names everywhere else —
  prefer it.
- `auto [a, b]` copies; `auto& [a, b]` references.
- `std::tie` assigns to existing variables and writes a correct lexicographic
  comparison in one line.
:::
