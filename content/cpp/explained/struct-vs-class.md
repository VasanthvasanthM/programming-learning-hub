---
title: "C++: struct vs class"
description: The one difference the language defines, the conventions every codebase follows instead, and why the answer is about invariants rather than keywords.
kind: concept
track: cpp
slug: struct-vs-class
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: They differ in exactly one thing — members of a struct are public by default and members of a class are private. Everything else is convention: struct for plain data, class for a type with a rule to protect.
related:
  - encapsulation
  - pointer-vs-reference
  - equality-and-printing
faq:
  - question: Is there any other difference?
    answer: Only in inheritance, where struct Derived : Base is public inheritance and class Derived : Base is private. Both are spelled out explicitly in practice.
  - question: Can a struct have methods and constructors?
    answer: Yes, all of them, plus virtual functions, inheritance and access specifiers. It is a class whose default is public.
  - question: Which should I use?
    answer: struct when the fields are independent and a caller may set any of them. class when something must stay true between fields, which means private data and methods that maintain it.
  - question: Does it affect aggregate initialisation?
    answer: Indirectly. Braced initialisation of every field needs public members and no user-declared constructor, which a struct usually satisfies and a class usually does not.
  - question: Is a struct faster?
    answer: No. The layout, size and generated code are identical. Access control is a compile-time rule with no run-time cost at all.
---

The language defines one difference: the default access.

```cpp main.cpp
#include <iostream>

struct AsStruct {
    int value = 1;
};

class AsClass {
    int value = 1;

public:
    int get() const { return value; }
};

int main() {
    AsStruct a;
    AsClass b;

    std::cout << a.value << '\n';
    std::cout << b.get() << '\n';
    std::cout << sizeof(AsStruct) << ' ' << sizeof(AsClass) << '\n';
    std::cout << "b.value does not compile — it is private\n";
}
```

```output
1
1
4 4
b.value does not compile — it is private
```

Same size, same layout, same generated code. The only difference is that
`a.value` compiles and `b.value` does not.

## A struct can do everything

```cpp main.cpp
#include <iostream>
#include <string>

struct Account {
    explicit Account(std::string owner) : owner_{std::move(owner)} {}

    virtual ~Account() = default;

    virtual std::string describe() const {
        return owner_ + " with " + std::to_string(balance_);
    }

    void deposit(int amount) {
        if (amount > 0) {
            balance_ += amount;
        }
    }

private:
    std::string owner_;
    int balance_ = 0;
};

struct Savings : Account {
    using Account::Account;

    std::string describe() const override {
        return "savings: " + Account::describe();
    }
};

int main() {
    Savings savings{"ana"};
    savings.deposit(100);

    Account& asBase = savings;
    std::cout << asBase.describe() << '\n';
}
```

```output
savings: ana with 100
```

A constructor, a virtual destructor, private fields, inheritance, an override and
an inherited constructor — all in a `struct`.

There is nothing a `class` can do that a `struct` cannot. Anyone who tells you a
struct is "just data" is describing a convention, not a rule.

## The inheritance default

```cpp main.cpp
#include <iostream>

struct Base {
    int value = 7;
};

struct PublicByDefault : Base {};

class PrivateByDefault : Base {
public:
    int reveal() const { return value; }
};

int main() {
    PublicByDefault a;
    std::cout << a.value << '\n';

    PrivateByDefault b;
    std::cout << b.reveal() << '\n';
    std::cout << "b.value is inaccessible — the inheritance is private\n";
}
```

```output
7
7
b.value is inaccessible — the inheritance is private
```

`struct D : Base` is public inheritance; `class D : Base` is private. That is the
second and last difference the language defines.

It catches people rarely, because almost everyone writes `: public Base`
explicitly. Do that, and this difference never matters.

## The convention that does matter

```cpp main.cpp
#include <iostream>
#include <stdexcept>

struct Point {
    int x = 0;
    int y = 0;
};

class Percentage {
public:
    explicit Percentage(int value) {
        set(value);
    }

    void set(int value) {
        if (value < 0 || value > 100) {
            throw std::invalid_argument{"a percentage must be 0 to 100"};
        }
        value_ = value;
    }

    int get() const { return value_; }

private:
    int value_ = 0;
};

int main() {
    Point point{3, 4};
    point.x = -1000;
    std::cout << point.x << ',' << point.y << '\n';

    Percentage percentage{50};
    std::cout << percentage.get() << '\n';

    try {
        percentage.set(200);
    } catch (const std::exception& e) {
        std::cout << e.what() << '\n';
    }
    std::cout << percentage.get() << '\n';
}
```

```output
-1000,4
50
a percentage must be 0 to 100
50
```

`Point` has no rule. Any pair of integers is a valid point, including
`{-1000, 4}`, so making the fields public costs nothing and saves a great deal of
typing.

`Percentage` has a rule: the value is always between 0 and 100. That rule can
only hold if nothing can write the field directly, which is what `private` is
for — and the failed `set(200)` left the object unchanged.

| Use | When |
| --- | --- |
| `struct` with public fields | every combination of values is valid |
| `class` with private fields | something must stay true between them |

That is the whole decision, and it is about the data rather than the keyword.

## Aggregate initialisation

```cpp main.cpp
#include <iostream>
#include <string>

struct Config {
    std::string path = "default.ini";
    int version = 1;
    bool verbose = false;
};

int main() {
    Config a;
    Config b{"custom.ini"};
    Config c{"custom.ini", 2, true};
    Config d{.path = "named.ini", .verbose = true};

    std::cout << a.path << ' ' << a.version << '\n';
    std::cout << b.path << ' ' << b.version << '\n';
    std::cout << c.path << ' ' << c.version << ' ' << c.verbose << '\n';
    std::cout << d.path << ' ' << d.version << ' ' << d.verbose << '\n';
}
```

```output
default.ini 1
custom.ini 1
custom.ini 2 1
named.ini 1 1
```

An **aggregate** — public members, no user-declared constructor, no virtual
functions — can be initialised field by field with braces, and from C++20 by
name with `.path =`.

That is the practical reason options and configuration types are written as
structs. Add one constructor and all four of those lines stop working.

The named form must list fields in declaration order, and may skip any; the
skipped ones take their default member initialiser.

## In short

Write `struct` when you are describing data and `class` when you are describing
behaviour over data that must stay consistent. Then spell out `public` and
`private` anyway, and the distinction never has to be remembered again.
