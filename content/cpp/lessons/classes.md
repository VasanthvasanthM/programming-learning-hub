---
title: C++ classes and objects
description: What a class declares, why struct and class are the same thing with one difference, and where the object actually lives when you create one.
kind: lesson
track: cpp
block: F · Objects
order: 35
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: A class describes a type; an object is one value of that type. In C++ an object is a value like an int — it lives in the variable itself, not behind a reference — so copying one copies the object.
faq:
  - question: What is the difference between struct and class?
    answer: Default access only. Members of a struct are public by default and members of a class are private. Everything else is identical.
  - question: Where does an object live?
    answer: Wherever you declare it. A local object lives in the stack frame and is destroyed at the closing brace. You only get a heap object by asking with new or make_unique.
  - question: Do I need new to create an object?
    answer: No, and usually you should not. Writing Point p{1, 2}; creates a real object. new is for the cases where the lifetime must outlast the scope.
  - question: What does const after a member function mean?
    answer: That the function does not modify the object. Only const member functions can be called on a const object, so mark every reader const.
  - question: Should methods go inside the class or outside?
    answer: Short ones inside, for readability. Longer ones are declared inside and defined in a .cpp file, which keeps the header readable and the build fast.
---

A class describes a type. An object is one value of that type.

```cpp main.cpp
#include <iostream>
#include <string>

class Rectangle {
public:
    int width = 0;
    int height = 0;

    int area() const {
        return width * height;
    }

    void scaleBy(int factor) {
        width *= factor;
        height *= factor;
    }
};

int main() {
    Rectangle small{3, 4};
    Rectangle other;

    std::cout << small.area() << '\n';
    std::cout << other.area() << '\n';

    small.scaleBy(2);
    std::cout << small.width << 'x' << small.height << " = " << small.area() << '\n';
}
```

```output
12
0
6x8 = 48
```

`Rectangle small{3, 4};` creates an object. No `new`, no pointer, no
`nullptr` — the variable **is** the object.

`other` has no initialiser and is still usable, because the fields have default
member initialisers (`= 0`). Remove those and its fields would hold whatever was
in that memory.

## const member functions

```cpp main.cpp
#include <iostream>

class Counter {
public:
    int value = 0;

    int get() const {
        return value;
    }

    void increment() {
        ++value;
    }
};

int main() {
    Counter counter;
    counter.increment();
    counter.increment();
    std::cout << counter.get() << '\n';

    const Counter frozen{5};
    std::cout << frozen.get() << '\n';
    std::cout << "frozen.increment() would not compile\n";
}
```

```output
2
5
frozen.increment() would not compile
```

`int get() const` promises not to change the object, and that promise is what
makes it callable on `frozen`.

`increment()` has no `const`, so the compiler rejects calling it on a `const`
object. This is not a warning or a convention — it is the type system.

:::tip
Mark every member function that only reads as `const`. Code that takes your
class as `const Rectangle&` — which is the normal way to pass it — can call
nothing else.
:::

## struct and class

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
    std::cout << "b.value is private and will not compile\n";
    std::cout << sizeof(AsStruct) << ' ' << sizeof(AsClass) << '\n';
}
```

```output
1
1
b.value is private and will not compile
4 4
```

Same size, same layout, same everything — except that `struct` members are
`public` by default and `class` members are `private`.

The convention most codebases follow:

| Use | For |
| --- | --- |
| `struct` | plain data with no invariant to protect |
| `class` | anything with private state and methods that maintain it |

Nothing enforces that. A `struct` with private members and a `class` with public
ones are both legal, and both read as a mistake to the next person.

## Where the object lives

```cpp main.cpp
#include <iostream>
#include <memory>
#include <vector>

struct Point {
    int x = 0;
    int y = 0;
};

int main() {
    Point onStack{1, 2};
    auto onHeap = std::make_unique<Point>(Point{3, 4});
    std::vector<Point> inVector{{5, 6}};

    std::cout << onStack.x << '\n';
    std::cout << onHeap->x << '\n';
    std::cout << inVector[0].x << '\n';

    std::cout << sizeof(Point) << ' ' << sizeof(onStack) << ' ' << sizeof(onHeap) << '\n';
}
```

```output
1
3
5
8 8 8
```

Three objects in three places, reached with `.`, `->` and `[]` respectively.

Note the sizes. `sizeof(onStack)` is the whole `Point`, because the variable is
the object. `sizeof(onHeap)` is 8 because a `unique_ptr` is a pointer — the
`Point` it owns is elsewhere.

In Java every object is the second case and you have no choice. In C++ the first
case is the default and the right one almost always.

## Declaring and defining separately

```cpp main.cpp
#include <iostream>
#include "rectangle.h"

int main() {
    Rectangle r{3, 4};
    std::cout << r.area() << '\n';
    std::cout << r.describe() << '\n';
}

// === file: rectangle.h ===
#pragma once
#include <string>

class Rectangle {
public:
    int width = 0;
    int height = 0;

    int area() const { return width * height; }

    std::string describe() const;
};

// === file: rectangle.cpp ===
#include "rectangle.h"

std::string Rectangle::describe() const {
    return std::to_string(width) + "x" + std::to_string(height);
}
```

```output
12
3x4
```

`std::string Rectangle::describe() const` defines, outside the class, a function
declared inside it. The `Rectangle::` prefix is what says which class it belongs
to, and the `const` must be repeated.

Short functions like `area()` stay in the header. Longer ones move to the `.cpp`
file so that changing them does not force every including file to recompile.
## this

```cpp main.cpp
#include <iostream>
#include <string>

class Builder {
public:
    Builder& add(const std::string& part) {
        text_ += part;
        return *this;
    }

    const std::string& result() const {
        return text_;
    }

private:
    std::string text_;
};

int main() {
    Builder builder;
    builder.add("one ").add("two ").add("three");

    std::cout << builder.result() << '\n';
}
```

```output
one two three
```

Inside a member function, `this` is a **pointer** to the object it was called
on, so `*this` is the object itself.

Returning `Builder&` lets the calls chain, because each one hands back the same
object. That is how `std::cout <<` works and how builder interfaces are written.

You rarely write `this` otherwise: members are in scope already, so `text_` and
`this->text_` mean the same thing.

## Why it works

A C++ object is **just its fields**, laid out in order, with no header, no type
tag and no reference count. That is why `sizeof(Point)` is 8 — two `int` values
and nothing else.

Member functions are not stored in the object. They are ordinary functions that
take a hidden first parameter, the `this` pointer:

| You write | The compiler calls, roughly |
| --- | --- |
| `r.area()` | `Rectangle::area(&r)` |
| `r.scaleBy(2)` | `Rectangle::scaleBy(&r, 2)` |
| `frozen.get()` | `Counter::get(&frozen)` with a `const` pointer |

That explains three things at once. Adding methods does not make objects bigger.
A `const` member function is one whose hidden parameter is `const Counter*`,
which is why it cannot assign to a field. And calling a member function on a null
pointer is undefined behaviour rather than a guaranteed crash — the function
runs, and only touching a field goes wrong.

The exception is a class with virtual functions, which gains one hidden pointer.
That is the inheritance lesson.

## Common mistakes

**Using `new` for every object.** A local object is simpler, faster and cannot
leak.

**Forgetting `const` on a reader.** Nobody can call it on a `const` reference.

**Expecting assignment to alias.** `Rectangle b = a;` copies in C++.

**Uninitialised fields.** Give every field a default member initialiser.

**Defining a long function in the header.** Every including file recompiles when
you change it.

**Forgetting `Rectangle::` on an out-of-class definition.** You have written an
unrelated free function.

## Practice

```cpp main.cpp
#include <iostream>

class Temperature {
public:
    double celsius = 0;

    double fahrenheit() const {
        return celsius * 9 / 5 + 32;
    }
};

int main() {
    Temperature today{20};
    Temperature copy = today;

    copy.celsius = 30;

    std::cout << today.celsius << ' ' << today.fahrenheit() << '\n';
    std::cout << copy.celsius << ' ' << copy.fahrenheit() << '\n';
}
```

<details><summary>An object copied, then one of them changed.</summary>

```output
20 68
30 86
```

Two independent objects. Changing `copy` left `today` alone.

That is the single biggest difference from Java, C# and Python, where
`copy = today` would give you a second name for one object and both lines would
print 30.

The compiler generated the copy for you, field by field, because `Temperature`
owns nothing that needs special handling. That is the rule of zero from the RAII
lesson, seen from the other side.

</details>

```cpp main.cpp
#include <iostream>

class Account {
public:
    int balance = 100;

    void withdraw(int amount) {
        balance -= amount;
    }

    int peek() const {
        return balance;
    }
};

void report(const Account& account) {
    std::cout << account.peek() << '\n';
}

int main() {
    Account account;
    account.withdraw(30);
    report(account);
    std::cout << "report() cannot call withdraw()\n";
}
```

<details><summary>report takes a const reference. What can it do?</summary>

```output
70
report() cannot call withdraw()
```

Only `peek()`. The `const` reference makes every non-`const` member function
unavailable, which is exactly the point.

Passing by `const&` is how you say "this function reads the object and does not
change it", and the compiler enforces it rather than trusting the name.

It also means a missing `const` on `peek()` would break `report`, with an error
about discarding qualifiers. When that error appears, the fix is almost always to
add `const` to the member function, not to remove it from the parameter.

</details>

:::keypoints
- A variable of a class type **is** the object; copying it copies the object.
- `struct` and `class` differ only in default access.
- Mark every reading member function `const`, or callers with a `const&` cannot
  use it.
- Member functions take a hidden `this` pointer and do not add to the object's
  size.
- Use `new` only when the lifetime must outlast the scope.
:::
