---
title: C++ fields, methods and static members
description: What belongs to each object and what belongs to the class, why members are initialised in declaration order, and where the padding bytes come from.
kind: lesson
track: cpp
block: F · Objects
order: 36
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: A field exists once per object and a static member exists once for the whole class. Fields are always initialised in the order they are declared, whatever order the constructor lists them in.
faq:
  - question: What does static mean on a member?
    answer: That there is one of it for the whole class, not one per object. A static field is shared state; a static member function has no this pointer.
  - question: In what order are fields initialised?
    answer: In declaration order, always. The order you write them in a member initialiser list is ignored, which is why GCC warns when the two disagree.
  - question: Why is my class bigger than the sum of its fields?
    answer: Padding. Each field is aligned to its own size, so an int after a char leaves three unused bytes. Declaring fields largest first usually removes it.
  - question: Can a static member function use a field?
    answer: No. It has no object, so there is no field to read. It can use static members and anything passed to it.
  - question: What is mutable for?
    answer: Letting one field change inside a const member function — a cache or a lock. It is the escape hatch for logical constness and should be rare.
---

A field exists once per object. A `static` member exists once for the class.

```cpp main.cpp
#include <iostream>
#include <string>

class Account {
public:
    std::string owner;
    int balance = 0;

    static int accountCount;

    static std::string describe() {
        return "there are " + std::to_string(accountCount) + " accounts";
    }

    void deposit(int amount) {
        balance += amount;
    }
};

int Account::accountCount = 0;

int main() {
    Account first{"ana", 100};
    Account second{"bo", 50};
    Account::accountCount = 2;

    first.deposit(25);

    std::cout << first.owner << ' ' << first.balance << '\n';
    std::cout << second.owner << ' ' << second.balance << '\n';
    std::cout << Account::describe() << '\n';
    std::cout << first.accountCount << ' ' << second.accountCount << '\n';
}
```

```output
ana 125
bo 50
there are 2 accounts
2 2
```

`first.balance` and `second.balance` are two different values. `accountCount` is
one value that both objects see.

A `static` member function has no object and therefore no `this`, so it can use
`accountCount` and not `balance`. Call it as `Account::describe()`.

:::note
`int Account::accountCount = 0;` outside the class is the **definition**. The
line inside the class only declares it, so without this line the program compiles
and the linker reports an undefined reference. C++17 removes the need for it if
you write `inline static int accountCount = 0;` instead.
:::

## Declaration order wins

```cpp main.cpp
// flags: -Wall
#include <iostream>

class Ordered {
public:
    Ordered() : second_{1}, first_{second_ + 1} {}

private:
    int first_;
    int second_;
};

int main() {
    Ordered ordered;
}
```

```output
main.cpp: In constructor 'Ordered::Ordered()':
main.cpp:10:9: warning: 'Ordered::second_' will be initialized after [-Wreorder]
   10 |     int second_;
      |         ^~~~~~~
main.cpp:9:9: warning:   'int Ordered::first_' [-Wreorder]
    9 |     int first_;
      |         ^~~~~~
main.cpp:6:5: warning:   when initialized here [-Wreorder]
    6 |     Ordered() : second_{1}, first_{second_ + 1} {}
      |     ^~~~~~~
main.cpp:6:36: warning: member 'Ordered::second_' is used uninitialized [-Wuninitialized]
    6 |     Ordered() : second_{1}, first_{second_ + 1} {}
      |                                    ^~~~~~~
main.cpp: In constructor 'Ordered::Ordered()':
main.cpp:6:36: warning: '*this.Ordered::second_' is used uninitialized [-Wuninitialized]
    6 |     Ordered() : second_{1}, first_{second_ + 1} {}
      |                                    ^~~~~~~
```

The constructor lists `second_` first, and the compiler ignores that.

Fields are initialised in **declaration order**, so `first_` is initialised
first, from `second_ + 1` — and `second_` has not been initialised yet.

The second warning says so outright: `second_` is used uninitialised. The value
`first_` ends up with is whatever was in that memory, which is why this example
prints nothing — there is no correct number to publish.

`-Wreorder` is part of `-Wall` and catches exactly this. Keep the initialiser
list in the same order as the declarations and the problem cannot arise.

## Padding

```cpp main.cpp
#include <iostream>

struct Wasteful {
    char flag;
    int count;
    char other;
};

struct Packed {
    int count;
    char flag;
    char other;
};

int main() {
    std::cout << sizeof(char) << ' ' << sizeof(int) << '\n';
    std::cout << "sum of fields: " << (1 + 4 + 1) << '\n';
    std::cout << "Wasteful: " << sizeof(Wasteful) << '\n';
    std::cout << "Packed:   " << sizeof(Packed) << '\n';
    std::cout << "alignment: " << alignof(Wasteful) << '\n';
}
```

```output
1 4
sum of fields: 6
Wasteful: 12
Packed:   8
alignment: 4
```

Six bytes of fields, twelve bytes of object — and the only difference between the
two structs is the order of the fields.

An `int` must start at an address divisible by 4, so the `char` before it is
followed by three unused bytes. The whole struct is then rounded up to a multiple
of its alignment.

Declaring the largest fields first usually removes the gaps. It matters for an
array of a million of these and for nothing else, so do not contort a class for
it.

## mutable

```cpp main.cpp
#include <iostream>
#include <string>

class Report {
public:
    explicit Report(std::string text) : text_{std::move(text)} {}

    const std::string& formatted() const {
        if (cache_.empty()) {
            ++timesBuilt_;
            cache_ = "[" + text_ + "]";
        }
        return cache_;
    }

    int timesBuilt() const { return timesBuilt_; }

private:
    std::string text_;
    mutable std::string cache_;
    mutable int timesBuilt_ = 0;
};

int main() {
    const Report report{"hello"};

    std::cout << report.formatted() << '\n';
    std::cout << report.formatted() << '\n';
    std::cout << report.timesBuilt() << '\n';
}
```

```output
[hello]
[hello]
1
```

`formatted()` is `const` and writes to two fields, which only compiles because
they are `mutable`.

The object is logically unchanged — it answers the same question with the same
value — while two of its bytes changed to cache the answer. That distinction is
called logical constness, and `mutable` is how you express it.

It is the right tool for a cache or a mutex and the wrong tool for everything
else. A `mutable` field that changes what the object *means* is a `const` lie.
## Overloading members, and const overloads

```cpp main.cpp
#include <iostream>
#include <vector>

class Store {
public:
    int& at(std::size_t index) {
        std::cout << "non-const at\n";
        return values_[index];
    }

    const int& at(std::size_t index) const {
        std::cout << "const at\n";
        return values_[index];
    }

private:
    std::vector<int> values_{10, 20, 30};
};

int main() {
    Store store;
    store.at(0) = 99;
    std::cout << store.at(0) << '\n';

    const Store frozen;
    std::cout << frozen.at(1) << '\n';
}
```

```output
non-const at
non-const at
99
const at
20
```

Two member functions differing only in `const`, and the compiler picks by
whether the object is `const`.

The non-`const` one returns `int&` so it can be assigned to; the `const` one
returns `const int&` so it cannot. That is exactly how `std::vector::at` and
`operator[]` are declared, and it is the standard way to give read-write access
to one caller and read-only access to another.

## Why it works

An object is its non-static fields, in declaration order, with padding inserted
for alignment. Nothing else is stored — not the methods, not the class name, not
the static members.

That is why declaration order governs initialisation: the compiler emits the
constructor as a straight run down the object's memory, and it cannot reorder
that without changing destruction order too, which must be the exact reverse.

| Member | Stored in | Has `this` |
| --- | --- | --- |
| field | each object | — |
| `static` field | one place for the program | — |
| member function | the code segment, once | yes |
| `static` member function | the code segment, once | no |

A `static` field is a global variable that happens to be spelled with a class
name in front of it. It has the same drawbacks — shared mutable state, awkward in
tests, and initialised in an unspecified order relative to other translation
units' globals.

## Common mistakes

**Declaring a `static` field and never defining it.** The linker reports an
undefined reference; use `inline static` instead.

**An initialiser list in a different order from the declarations.** It is
ignored, and `-Wreorder` warns.

**Reading one field to initialise another declared after it.** It has not been
initialised yet.

**A `static` member function that wants a field.** There is no object.

**`mutable` to work around a `const` you did not want.** Fix the design instead.

**Assuming `sizeof` is the sum of the fields.** Padding.

## Practice

```cpp main.cpp
#include <iostream>

class Counter {
public:
    Counter() {
        ++created_;
    }

    static int created() { return created_; }
    int idAtBirth() const { return idAtBirth_; }

private:
    inline static int created_ = 0;
    int idAtBirth_ = created_;
};

int main() {
    Counter a;
    Counter b;
    Counter c;

    std::cout << a.idAtBirth() << ' ' << b.idAtBirth() << ' ' << c.idAtBirth() << '\n';
    std::cout << Counter::created() << '\n';
}
```

<details><summary>Each object copies the shared count into a field. Where does the numbering start?</summary>

```output
0 1 2
3
```

At zero, because the field initialiser runs **before** the constructor body.

For the first object, `idAtBirth_ = created_` reads 0, and only then does
`++created_` make it 1. Each object therefore records the count as it was when
that object was born.

This is the ordering rule that catches people: everything in the initialiser list
and every default member initialiser happens first, in declaration order, and the
body runs last. Code in the body can never affect a field's initial value — only
reassign it.

Move `++created_` into the field list as `int idAtBirth_ = ++created_;` and the
numbering starts at 1 instead.

</details>

```cpp main.cpp
#include <iostream>

class Settings {
public:
    static void setLimit(int value) { limit_ = value; }
    static int limit() { return limit_; }

    int remaining() const { return limit_ - used_; }
    void use(int amount) { used_ += amount; }

private:
    inline static int limit_ = 10;
    int used_ = 0;
};

int main() {
    Settings first;
    Settings second;

    first.use(3);
    std::cout << first.remaining() << ' ' << second.remaining() << '\n';

    Settings::setLimit(100);
    std::cout << first.remaining() << ' ' << second.remaining() << '\n';
}
```

<details><summary>One static field and one per-object field, changed in turn.</summary>

```output
7 10
97 100
```

`use(3)` changed one object. `setLimit(100)` changed both, because there is only
one `limit_` in the entire program.

That is the whole distinction, and it is also the warning. A `static` field is
shared mutable state: any code anywhere can change what every object of the class
reports, and no caller of `remaining()` can see that from its signature.

Note that `remaining()` reads both kinds of member happily — a normal member
function has an object, so it can reach everything. Only a `static` member
function is restricted, because it has no object to reach into.

</details>

:::keypoints
- A field is per object; a `static` member is one per class and needs a
  definition unless it is `inline`.
- Fields are initialised in declaration order, never in initialiser-list order,
  and always before the constructor body.
- `sizeof` includes alignment padding, which field order can remove.
- A `const` and a non-`const` overload let one caller read and another write.
- `mutable` is for caches and mutexes, not for escaping `const`.
:::
