---
title: C++ constructors
description: Why the member initialiser list is not the same as assigning in the body, what explicit prevents, and the declaration that looks like an object and is a function.
kind: lesson
track: cpp
block: F · Objects
order: 37
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: A constructor runs when an object is created. Initialise fields in the member initialiser list rather than assigning in the body — for a const or reference field the list is the only option, and for everything else it avoids constructing the field twice.
faq:
  - question: What is a member initialiser list?
    answer: The part after the colon, before the body. It constructs each field with the value given, instead of default-constructing it and then assigning.
  - question: Why not just assign in the constructor body?
    answer: Because by then the fields already exist. For a string or vector that is a wasted construction, and for a const or reference field it does not compile at all.
  - question: What does explicit do?
    answer: It stops a one-argument constructor being used for an implicit conversion, so a function taking your type cannot be called with a bare int or string by accident.
  - question: When do I get a constructor for free?
    answer: A default constructor if you declare none at all, plus a copy and a move constructor unless you declare something that suppresses them. Declaring any constructor removes the free default one.
  - question: Why does MyClass obj(); not create an object?
    answer: Because it declares a function taking nothing and returning MyClass. Use braces — MyClass obj; or MyClass obj{};
---

A constructor runs when an object is created.

```cpp main.cpp
#include <iostream>
#include <string>

class Account {
public:
    Account() {
        std::cout << "default\n";
    }

    Account(std::string owner, int balance)
        : owner_{std::move(owner)}, balance_{balance} {
        std::cout << "two arguments\n";
    }

    const std::string& owner() const { return owner_; }
    int balance() const { return balance_; }

private:
    std::string owner_ = "nobody";
    int balance_ = 0;
};

int main() {
    Account empty;
    Account named{"ana", 100};

    std::cout << empty.owner() << ' ' << empty.balance() << '\n';
    std::cout << named.owner() << ' ' << named.balance() << '\n';
}
```

```output
default
two arguments
nobody 0
ana 100
```

The part after the colon is the **member initialiser list**. It constructs each
field with the value given.

The default constructor's body is empty and the fields still have sensible
values, because they have default member initialisers.

## The list is not the body

```cpp main.cpp
#include <iostream>
#include <string>

struct Noisy {
    Noisy() { std::cout << "  default-constructed\n"; }
    Noisy(int) { std::cout << "  constructed from an int\n"; }
    Noisy& operator=(const Noisy&) {
        std::cout << "  assigned\n";
        return *this;
    }
};

class UsesList {
public:
    UsesList() : member_{1} { std::cout << "list done\n"; }
private:
    Noisy member_;
};

class UsesBody {
public:
    UsesBody() {
        member_ = Noisy{1};
        std::cout << "body done\n";
    }
private:
    Noisy member_;
};

int main() {
    std::cout << "UsesList:\n";
    UsesList a;

    std::cout << "UsesBody:\n";
    UsesBody b;
}
```

```output
UsesList:
  constructed from an int
list done
UsesBody:
  default-constructed
  constructed from an int
  assigned
body done
```

Count the lines. The list built the member **once**. The body default-built it,
built a second one, assigned it across, and destroyed the temporary.

For an `int` that costs nothing. For a `std::string`, a `std::vector` or a class
of your own it is real work, done every time an object is created.

:::warning
For a `const` field or a reference field the list is not an optimisation, it is
the only option. Neither can be assigned after it exists, so a constructor that
tries to set one in the body does not compile.
:::

## Fields that must use the list

```cpp main.cpp
#include <iostream>
#include <string>

class Reading {
public:
    Reading(int value, const std::string& unit)
        : value_{value}, unit_{unit} {}

    void print() const {
        std::cout << value_ << ' ' << unit_ << '\n';
    }

private:
    const int value_;
    const std::string& unit_;
};

int main() {
    std::string celsius = "C";
    Reading reading{20, celsius};
    reading.print();
}
```

```output
20 C
```

`const int value_` and `const std::string& unit_` are both set in the list,
because neither can be assigned afterwards.

Note what the reference field costs: `reading` is only valid while `celsius` is
alive. A reference member also removes the assignment operator, since a reference
cannot be reseated. Prefer a value or a `std::string` unless you have a reason.

## explicit

```cpp main.cpp
#include <iostream>

class Implicit {
public:
    Implicit(int value) : value_{value} {}
    int value() const { return value_; }
private:
    int value_;
};

class Explicit {
public:
    explicit Explicit(int value) : value_{value} {}
    int value() const { return value_; }
private:
    int value_;
};

void takesImplicit(const Implicit& arg) {
    std::cout << "implicit: " << arg.value() << '\n';
}

void takesExplicit(const Explicit& arg) {
    std::cout << "explicit: " << arg.value() << '\n';
}

int main() {
    takesImplicit(42);
    takesExplicit(Explicit{42});
    std::cout << "takesExplicit(42) would not compile\n";
}
```

```output
implicit: 42
explicit: 42
takesExplicit(42) would not compile
```

`takesImplicit(42)` compiled because a one-argument constructor is a **conversion**
unless you say otherwise. The compiler silently built an `Implicit` from the
integer.

That is occasionally handy and usually a bug waiting to happen — it lets
`takesImplicit('x')` and `takesImplicit(3.7)` compile too.

Mark every single-argument constructor `explicit` unless the conversion is
genuinely wanted. `std::string` from `const char*` is the famous example of one
that is.

## Delegating, defaulting, deleting

```cpp main.cpp
#include <iostream>
#include <string>

class Config {
public:
    Config() : Config{"default.ini", 1} {}

    Config(std::string path) : Config{std::move(path), 1} {}

    Config(std::string path, int version)
        : path_{std::move(path)}, version_{version} {}

    void print() const {
        std::cout << path_ << " v" << version_ << '\n';
    }

private:
    std::string path_;
    int version_;
};

class NoCopy {
public:
    NoCopy() = default;
    NoCopy(const NoCopy&) = delete;
    NoCopy& operator=(const NoCopy&) = delete;
    int value = 7;
};

int main() {
    Config a;
    Config b{"custom.ini"};
    Config c{"custom.ini", 2};

    a.print();
    b.print();
    c.print();

    NoCopy one;
    std::cout << one.value << '\n';
    std::cout << "NoCopy two = one; would not compile\n";
}
```

```output
default.ini v1
custom.ini v1
custom.ini v2
7
NoCopy two = one; would not compile
```

`Config() : Config{"default.ini", 1} {}` **delegates** to another constructor of
the same class, so the real work lives in one place.

`= default` asks for the compiler's generated version, which you need once you
have declared any other constructor. `= delete` removes a function, and the
error at the call site says it was deleted rather than something vague about
access.
## The declaration that is not an object

```cpp main.cpp
#include <iostream>

struct Widget {
    int value = 7;
};

int main() {
    Widget withBraces{};
    Widget bare;

    std::cout << withBraces.value << '\n';
    std::cout << bare.value << '\n';
    std::cout << "Widget withParens(); declares a function, not an object\n";
}
```

```output
7
7
Widget withParens(); declares a function, not an object
```

`Widget withParens();` looks like it creates an object with the default
constructor. It declares a **function** called `withParens` taking no arguments
and returning a `Widget`.

The compiler is required to read it that way, and the mistake is quiet: the next
line using `withParens.value` fails with an error about a function type, which
does not obviously point back at the declaration.

This is known as the most vexing parse. Avoid it by writing `Widget w;` or
`Widget w{};` and never `Widget w();`.

| You write | You get |
| --- | --- |
| `Widget w;` | an object, fields default-initialised |
| `Widget w{};` | an object, value-initialised |
| `Widget w();` | a **function declaration** |
| `Widget w{1};` | an object, from the one-argument form |

## Why it works

Creating an object happens in a fixed order, and it is worth memorising:

1. Memory for the object is set aside.
2. Base classes are constructed, in declaration order.
3. Fields are constructed, in **declaration** order, from the initialiser list or
   their default member initialisers.
4. The constructor body runs.

Destruction is the exact reverse. That is why a field cannot be initialised from
one declared after it, and why assigning in the body is always a second step
rather than the first.

If a constructor throws part-way through, every field already constructed is
destroyed, but **the destructor of the object itself does not run** — the object
never existed. That is why a constructor is the right place to fail: there is no
half-built object to guard against.

The compiler also writes functions you did not:

| You declare | You still get |
| --- | --- |
| nothing | default, copy, move, destructor |
| any constructor | copy, move, destructor — **not** the default |
| a copy constructor | no move constructor |
| a destructor | copy, but no move |

The middle row is the one people meet first: add a two-argument constructor and
`MyClass obj;` stops compiling. Add `MyClass() = default;` to get it back.

## Common mistakes

**Assigning fields in the body.** The field was already constructed.

**A `const` or reference field assigned in the body.** It does not compile.

**A single-argument constructor without `explicit`.** It becomes a silent
conversion.

**`MyClass obj();`** — a function declaration.

**An initialiser list in a different order from the declarations.** It is
ignored.

**Forgetting `= default` after adding a constructor.** The free default one is
gone.

## Practice

```cpp main.cpp
#include <iostream>
#include <string>

class Person {
public:
    Person(std::string name, int age) : name_{std::move(name)}, age_{age} {}

    const std::string& name() const { return name_; }

private:
    std::string name_;
    int age_;
};

int main() {
    Person named{"ana", 30};
    std::cout << named.name() << '\n';
    std::cout << "Person nobody; would not compile\n";
}
```

<details><summary>The class has a constructor. Why can it not be default-constructed?</summary>

```output
ana
Person nobody; would not compile
```

Because declaring **any** constructor suppresses the free default one.

The compiler generates a default constructor only for a class that declares no
constructors at all. Once you write one, you are saying how objects of this type
are made, and the compiler stops guessing.

Add `Person() = default;` if an empty `Person` is meaningful — but think first.
A `Person` with no name and an uninitialised age is probably not a valid object,
and refusing to create one is the class doing its job.

</details>

```cpp main.cpp
#include <iostream>
#include <string>

class Label {
public:
    explicit Label(std::string text) : text_{std::move(text)} {}

    Label(const char* text) : text_{text} {
        std::cout << "built from a literal\n";
    }

    const std::string& text() const { return text_; }

private:
    std::string text_;
};

void show(const Label& label) {
    std::cout << label.text() << '\n';
}

int main() {
    show("a literal");
    show(Label{std::string{"an explicit string"}});
}
```

<details><summary>One constructor is explicit and one is not.</summary>

```output
built from a literal
a literal
an explicit string
```

`show("a literal")` compiled by going through the **non**-explicit `const char*`
constructor, which the first line of output confirms.

The `std::string` constructor is `explicit`, so the second call has to name the
type. Mixing the two in one class like this is confusing and is here to show the
difference: in real code, pick one rule and apply it to every single-argument
constructor.

The conventional rule is `explicit` everywhere, with an exception only for a type
whose whole purpose is to be a thin wrapper that callers should not have to name.

</details>

:::keypoints
- Initialise fields in the member initialiser list, not by assigning in the body.
- `const` and reference fields can only be set in the list.
- Mark single-argument constructors `explicit` unless the conversion is wanted.
- Declaring any constructor removes the free default one; `= default` brings it
  back.
- `MyClass obj();` declares a function — use `MyClass obj;` or `MyClass obj{};`.
:::
