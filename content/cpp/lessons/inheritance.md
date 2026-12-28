---
title: C++ inheritance and virtual functions
description: What virtual actually changes, the destructor that must be virtual or the program leaks, and the copy that silently cuts a derived object down to its base.
kind: lesson
track: cpp
block: F · Objects
order: 38
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Inheritance with virtual functions lets a base-class pointer call the derived version. Without virtual the base version runs instead, and a base class you delete through must have a virtual destructor.
faq:
  - question: What does virtual do?
    answer: It makes the call go to the object's real type rather than the type of the pointer or reference holding it. Without it the compiler picks by the static type.
  - question: Why must a base destructor be virtual?
    answer: Because deleting a derived object through a base pointer with a non-virtual destructor is undefined behaviour — the derived part is never destroyed.
  - question: What is slicing?
    answer: Copying a derived object into a base-class variable. Only the base part fits, so everything the derived class added is cut away.
  - question: What does override do?
    answer: It asks the compiler to check that this function really does override a base virtual. A typo or a missing const then becomes an error instead of a new function.
  - question: Should I use inheritance?
    answer: Less often than you think. It couples the derived class to the base's internals; composition, or a std::variant, is usually easier to change later.
---

A derived class inherits the base class's members.

```cpp main.cpp
#include <iostream>
#include <string>

class Shape {
public:
    explicit Shape(std::string name) : name_{std::move(name)} {}

    virtual ~Shape() = default;

    virtual double area() const { return 0; }

    const std::string& name() const { return name_; }

private:
    std::string name_;
};

class Rectangle : public Shape {
public:
    Rectangle(double width, double height)
        : Shape{"rectangle"}, width_{width}, height_{height} {}

    double area() const override { return width_ * height_; }

private:
    double width_;
    double height_;
};

class Square : public Rectangle {
public:
    explicit Square(double side) : Rectangle{side, side} {}
};

int main() {
    Rectangle rectangle{3, 4};
    Square square{5};

    std::cout << rectangle.name() << ' ' << rectangle.area() << '\n';
    std::cout << square.name() << ' ' << square.area() << '\n';
}
```

```output
rectangle 12
rectangle 25
```

`Rectangle` got `name()` from `Shape` without writing it, and `Square` got
`area()` from `Rectangle`.

`Shape{"rectangle"}` in the initialiser list constructs the base part. A derived
constructor must do that first — and it happens before any of the derived
fields, whatever order you write.

## virtual, and what it changes

```cpp main.cpp
#include <iostream>

class Base {
public:
    virtual ~Base() = default;
    virtual std::string virtualName() const { return "Base"; }
    std::string plainName() const { return "Base"; }
};

class Derived : public Base {
public:
    std::string virtualName() const override { return "Derived"; }
    std::string plainName() const { return "Derived"; }
};

int main() {
    Derived derived;
    Base& asBase = derived;

    std::cout << derived.virtualName() << ' ' << derived.plainName() << '\n';
    std::cout << asBase.virtualName() << ' ' << asBase.plainName() << '\n';
}
```

```output
Derived Derived
Derived Base
```

The last value is the whole lesson. Through a `Base&`, the `virtual` function ran
the derived version and the plain one ran the **base** version.

Without `virtual`, the compiler decides which function to call from the type of
the reference. With it, the decision happens at run time from the type of the
object.

| Called through | `virtual` | not `virtual` |
| --- | --- | --- |
| the real type | derived | derived |
| a base reference or pointer | **derived** | base |

In Java every method is virtual by default. In C++ none is, which is why
forgetting the keyword produces a program that compiles, runs, and quietly does
the wrong thing.

## override

```cpp main.cpp
#include <iostream>
#include <string>

class Base {
public:
    virtual ~Base() = default;
    virtual std::string describe() const { return "Base"; }
};

class Derived : public Base {
public:
    std::string describe() override { return "Derived"; }
};

int main() {
    Derived derived;
    std::cout << derived.describe() << '\n';
}
```

```output
main.cpp:12:17: error: 'std::string Derived::describe()' marked 'override', but does not override
   12 |     std::string describe() override { return "Derived"; }
      |                 ^~~~~~~~
```

The `const` is missing, so `Derived::describe()` is a **different function** that
happens to share a name.

Without `override` this compiles cleanly and `Base::describe` keeps being called
through base references — a bug that can survive for years. With it, the
compiler refuses.

Write `override` on every function that overrides. It costs nothing and turns a
silent behaviour change into an error.

## The virtual destructor

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>

class Good {
public:
    virtual ~Good() { std::cout << "~Good\n"; }
};

class GoodChild : public Good {
public:
    ~GoodChild() override { std::cout << "~GoodChild\n"; }
};

int main() {
    {
        std::unique_ptr<Good> owned = std::make_unique<GoodChild>();
        std::cout << "about to destroy through a base pointer\n";
    }

    std::cout << "both destructors ran\n";
}
```

```output
about to destroy through a base pointer
~GoodChild
~Good
both destructors ran
```

Both destructors ran, in the right order, because `~Good` is `virtual`.

Remove that keyword and only `~Good` runs. The derived part is never destroyed —
its strings and vectors leak, and the standard calls the whole thing undefined
behaviour. There is no output block showing it here for that reason.

:::warning
If a class has any `virtual` function, give it a `virtual` destructor. If it has
none and you never delete through a base pointer, do not add one. The rule is
about deletion, not about inheritance.
:::

## Slicing

```cpp main.cpp
#include <iostream>
#include <string>

class Shape {
public:
    virtual ~Shape() = default;
    virtual std::string name() const { return "Shape"; }
};

class Circle : public Shape {
public:
    std::string name() const override { return "Circle"; }
    double radius = 5;
};

void byValue(Shape shape) {
    std::cout << "by value: " << shape.name() << '\n';
}

void byReference(const Shape& shape) {
    std::cout << "by reference: " << shape.name() << '\n';
}

int main() {
    Circle circle;

    byReference(circle);
    byValue(circle);

    Shape sliced = circle;
    std::cout << "assigned: " << sliced.name() << '\n';
}
```

```output
by reference: Circle
by value: Shape
assigned: Shape
```

`byValue` received a `Shape`, not a `Circle`. The derived part did not fit in the
parameter and was **cut away**, along with the virtual behaviour.

This is the strongest practical reason to pass polymorphic types by reference or
pointer, never by value. A `std::vector<Shape>` has the same problem: every
`Circle` you push into it is sliced on the way in, which is why polymorphic
collections hold `std::unique_ptr<Shape>`.
## Abstract classes

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>
#include <vector>

class Shape {
public:
    virtual ~Shape() = default;
    virtual double area() const = 0;
    virtual std::string name() const = 0;
};

class Rectangle : public Shape {
public:
    Rectangle(double w, double h) : width_{w}, height_{h} {}
    double area() const override { return width_ * height_; }
    std::string name() const override { return "rectangle"; }
private:
    double width_;
    double height_;
};

class Circle : public Shape {
public:
    explicit Circle(double r) : radius_{r} {}
    double area() const override { return 3.14159 * radius_ * radius_; }
    std::string name() const override { return "circle"; }
private:
    double radius_;
};

int main() {
    std::vector<std::unique_ptr<Shape>> shapes;
    shapes.push_back(std::make_unique<Rectangle>(3, 4));
    shapes.push_back(std::make_unique<Circle>(1));

    double total = 0;
    for (const auto& shape : shapes) {
        std::cout << shape->name() << ' ' << shape->area() << '\n';
        total += shape->area();
    }
    std::cout << "total " << total << '\n';
    std::cout << "Shape s; would not compile\n";
}
```

```output
rectangle 12
circle 3.14159
total 15.1416
Shape s; would not compile
```

`= 0` makes a function **pure virtual**, and a class with one cannot be
instantiated. It is an interface: it says what a shape can do and nothing about
how.

The vector of `std::unique_ptr<Shape>` is the shape of every polymorphic
collection in C++. The pointers avoid slicing, the `unique_ptr` destroys each
object, and the virtual destructor makes that destruction correct.

## Why it works

A class with virtual functions gains one hidden pointer — the vtable pointer — to
a table of function addresses for its real type. A virtual call reads that table;
a non-virtual call jumps straight to a known address.

```cpp main.cpp
#include <iostream>

struct Plain {
    int value;
    void method() const {}
};

struct Virtual {
    int value;
    virtual ~Virtual() = default;
    virtual void method() const {}
};

int main() {
    std::cout << sizeof(int) << '\n';
    std::cout << sizeof(Plain) << '\n';
    std::cout << sizeof(Virtual) << '\n';
}
```

```output
4
4
16
```

A single `int` costs 4 bytes. Add one virtual function and the same class costs
16: an 8-byte vtable pointer, the `int`, and 4 bytes of padding to keep the
object 8-byte aligned.

So the cost of `virtual` is one pointer per object — plus whatever alignment
rounds up — and one indirection per call.

Three consequences follow from the mechanism:

**Slicing** is copying the fields without the vtable pointer, so the copy's
pointer is the base's.

**A non-virtual destructor** means `delete base` looks up nothing and calls the
base destructor directly.

**Calling a virtual function inside a constructor** calls the base version. The
derived vtable pointer is not installed until the derived constructor starts, so
the object is still "a Base" at that moment.

| | Virtual | Non-virtual |
| --- | --- | --- |
| Which function runs | the object's real type | the pointer's type |
| Cost per call | one indirect jump | a direct call |
| Cost per object | one pointer | nothing |
| Can be inlined | rarely | usually |

## Common mistakes

**A base class with virtual functions and a non-virtual destructor.** Undefined
behaviour on delete.

**Forgetting `virtual`.** The base version runs through base references.

**Omitting `override`.** A signature mismatch silently makes a new function.

**Passing a polymorphic type by value.** It is sliced.

**`std::vector<Base>` for derived objects.** Also sliced; hold pointers.

**Calling a virtual function from a constructor.** You get the base version.

## Practice

```cpp main.cpp
#include <iostream>
#include <string>

class Base {
public:
    Base() {
        std::cout << "Base ctor calls " << describe() << '\n';
    }

    virtual ~Base() = default;
    virtual std::string describe() const { return "Base"; }
};

class Derived : public Base {
public:
    Derived() {
        std::cout << "Derived ctor calls " << describe() << '\n';
    }

    std::string describe() const override { return "Derived"; }
};

int main() {
    Derived derived;
    std::cout << "outside: " << derived.describe() << '\n';
}
```

<details><summary>A virtual call from inside each constructor.</summary>

```output
Base ctor calls Base
Derived ctor calls Derived
outside: Derived
```

The base constructor called `Base::describe`, even though the object being built
is a `Derived`.

During `Base`'s constructor the derived part does not exist yet — its fields are
uninitialised and its vtable pointer is not installed. C++ makes the object "a
Base" for that moment, which is safer than calling a derived function that would
read uninitialised fields.

Java does the opposite and calls the derived override, which is why
initialisation bugs there are so hard to find. Either way, the lesson is the
same: do not call virtual functions from constructors or destructors.

</details>

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>
#include <vector>

class Animal {
public:
    virtual ~Animal() = default;
    virtual std::string sound() const = 0;
};

class Dog : public Animal {
public:
    std::string sound() const override { return "woof"; }
};

class Cat : public Animal {
public:
    std::string sound() const override { return "meow"; }
};

int main() {
    std::vector<std::unique_ptr<Animal>> animals;
    animals.push_back(std::make_unique<Dog>());
    animals.push_back(std::make_unique<Cat>());

    for (const auto& animal : animals) {
        std::cout << animal->sound() << ' ';
    }
    std::cout << '\n';

    const Animal& first = *animals[0];
    std::cout << first.sound() << '\n';
    std::cout << animals.size() << '\n';
}
```

<details><summary>The standard shape of a polymorphic collection.</summary>

```output
woof meow 
woof
2
```

Three things are worth copying from this.

The container holds `std::unique_ptr<Animal>`, so nothing is sliced and
everything is destroyed when the vector is.

`const auto&` in the loop avoids copying the `unique_ptr`, which would not
compile anyway — a `unique_ptr` cannot be copied, only moved.

`*animals[0]` dereferences the pointer to get an `Animal&`, through which the
virtual call still finds `Dog::sound`. A reference is as polymorphic as a
pointer.

</details>

:::keypoints
- `virtual` makes the call follow the object's real type; without it the
  pointer's type decides.
- A base class you delete through needs a `virtual` destructor, or the derived
  part leaks.
- `override` turns a signature mismatch into a compile error.
- Passing a polymorphic type by value slices it; use a reference or a pointer.
- A virtual call inside a constructor runs the base version.
:::
