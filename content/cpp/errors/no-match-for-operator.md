---
title: "C++: no match for operator<< (printing your own type)"
description: Why std::cout cannot print your struct, the signature of the function that fixes it, and the three operators people try to write as members and cannot.
kind: error
track: cpp
slug: no-match-for-operator
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: std::cout has no idea how to print your type. Write a free function — std::ostream& operator<<(std::ostream& out, const T& value) — that prints the fields and returns the stream.
related:
  - no-matching-function
  - invalid-conversion
  - not-a-member-of-std
faq:
  - question: Why can operator<< not be a member function?
    answer: Because the left operand is the stream, not your type. A member function's left operand is always the object it is called on, so this one has to be free.
  - question: Why must it return the stream?
    answer: So that calls chain. cout << a << b evaluates left to right, and the second << needs the stream the first one returned.
  - question: Does it need to be a friend?
    answer: Only if it reads private members. If the fields are public, or there are public accessors, a plain free function is enough.
  - question: Why does my sort of a struct fail the same way?
    answer: Same cause, different operator. std::sort needs operator< ; the C++20 fix is auto operator<=>(const T&) const = default.
  - question: Is there a toString equivalent?
    answer: No. operator<< is the convention, and because every output stream is a std::ostream, one function covers cout, files and string streams.
---

```cpp main.cpp
#include <iostream>

struct Point {
    int x = 1;
    int y = 2;
};

int main() {
    Point p;
    std::cout << p << '\n';
}
```

```text
main.cpp: In function 'int main()':
main.cpp:10:15: error: no match for 'operator<<' (operand types are 'std::ostream'
  {aka 'std::basic_ostream<char>'} and 'Point')
   10 |     std::cout << p << '
';
      |     ~~~~~~~~~ ^~ ~
      |          |       |
      |          |       Point
      |          std::ostream
...followed by about ninety lines of candidates from the standard library
```

GCC names both operands: a stream on the left, a `Point` on the right, and no
`operator<<` that takes those two.

Below that, a real build prints every `operator<<` the library provides, each
with the reason it does not fit, and each quoting the absolute path of the header
it lives in. Ignore all of it — the first two lines are the whole diagnosis,
which is why the block above is trimmed and is not one of this site's checked
outputs.

## The fix

```cpp main.cpp
#include <iostream>
#include <ostream>

struct Point {
    int x = 0;
    int y = 0;
};

std::ostream& operator<<(std::ostream& out, const Point& point) {
    return out << '(' << point.x << ", " << point.y << ')';
}

int main() {
    Point p{1, 2};

    std::cout << p << '\n';
    std::cout << "the point is " << p << " exactly\n";
}
```

```output
(1, 2)
the point is (1, 2) exactly
```

The signature is always the same shape:

| Part | Must be |
| --- | --- |
| return type | `std::ostream&` |
| first parameter | `std::ostream&` |
| second parameter | `const YourType&` |
| the body | prints, then returns the stream |

Returning the stream is what makes the second line work. Return `void` and
`"the point is " << p << " exactly"` stops compiling at the next `<<`.

## Why it cannot be a member

```cpp main.cpp
#include <iostream>

struct Point {
    int x = 0;
    int y = 0;

    std::ostream& operator<<(std::ostream& out) const {
        return out << '(' << x << ", " << y << ')';
    }
};

int main() {
    Point p{1, 2};

    p << std::cout;
    std::cout << '\n';
    std::cout << "that is backwards, and it is why the member form is wrong\n";
}
```

```output
(1, 2)
that is backwards, and it is why the member form is wrong
```

A member `operator<<` compiles, and it has to be called `p << std::cout`.

A member function's left operand is always the object. Since the left operand of
a stream insertion is the **stream**, the function cannot be a member of your
class — and it cannot be a member of `std::ostream` either, because you do not
own that.

A free function is the only option, which is why every C++ codebase has them
sitting next to the class.

## Private fields

```cpp main.cpp
#include <iostream>

class Temperature {
public:
    explicit Temperature(double celsius) : celsius_{celsius} {}

    friend std::ostream& operator<<(std::ostream& out, const Temperature& t) {
        return out << t.celsius_ << "C";
    }

private:
    double celsius_;
};

class Money {
public:
    explicit Money(int pence) : pence_{pence} {}

    int pence() const { return pence_; }

private:
    int pence_;
};

std::ostream& operator<<(std::ostream& out, const Money& money) {
    return out << money.pence() << "p";
}

int main() {
    std::cout << Temperature{21.5} << '\n';
    std::cout << Money{350} << '\n';
}
```

```output
21.5C
350p
```

Two ways to reach the data.

`friend` declares the free function inside the class and grants it access to the
private members. It is still a free function — `friend` is not a member.

The second takes the long way round through a public accessor, and needs no
`friend` at all. Prefer that when an accessor already exists.

## The same error with other operators

```cpp main.cpp
#include <algorithm>
#include <compare>
#include <iostream>
#include <vector>

struct Version {
    int major = 0;
    int minor = 0;

    auto operator<=>(const Version&) const = default;
    bool operator==(const Version&) const = default;
};

std::ostream& operator<<(std::ostream& out, const Version& v) {
    return out << v.major << '.' << v.minor;
}

int main() {
    std::vector<Version> versions{{2, 1}, {1, 9}, {2, 0}};

    std::sort(versions.begin(), versions.end());

    for (const auto& v : versions) {
        std::cout << v << ' ';
    }
    std::cout << '\n';
    std::cout << (Version{1, 9} == Version{1, 9}) << '\n';
}
```

```output
1.9 2.0 2.1 
1
```

`std::sort` on a type with no `operator<` produces the same shape of error,
pointing at a line inside the library rather than at your code.

| Missing | Error appears at | Fix |
| --- | --- | --- |
| `operator<<` | your `std::cout` line | a free function |
| `operator<` or `<=>` | inside `<algorithm>` | `= default` the spaceship |
| `operator==` | inside the container | `= default` it |
| `std::hash` | inside `<unordered_map>` | specialise `std::hash` |

The last three are one line each in C++20, and they are the ones to reach for
before writing comparison logic by hand.

## How to fix it, in 20 seconds

1. Read the two operand types in the first line of the error.
2. If one is `std::ostream`, write the free `operator<<` — stream in, stream out.
3. Put it next to the class, outside it, and mark it `friend` only if it needs
   private fields.
4. Make sure it returns `out`, or chaining will not compile.
5. If the error is inside a library header, the missing operator is `<`, `==` or
   `std::hash` — default the first two.
