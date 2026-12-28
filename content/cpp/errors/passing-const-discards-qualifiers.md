---
title: "C++: passing const as this argument discards qualifiers"
description: The error that means a member function forgot its const, why the fix is never a cast, and how one missing keyword spreads through a codebase.
kind: error
track: cpp
slug: passing-const-discards-qualifiers
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: You called a non-const member function on a const object. Add const to the member function if it only reads — that is the fix in almost every case, and a const_cast is almost never one.
related:
  - no-matching-function
  - invalid-conversion
  - does-not-name-a-type
faq:
  - question: What are the qualifiers it is discarding?
    answer: The const on the object. Calling a non-const member function would hand it a non-const this pointer, which would throw the const away.
  - question: Where do I put the const?
    answer: After the parameter list — int get() const. It must appear in both the declaration and the definition, or they are different functions.
  - question: Should I use const_cast instead?
    answer: No. It compiles and then modifying an object that was genuinely declared const is undefined behaviour. Fix the member function.
  - question: Why does this appear all over my code at once?
    answer: Because const spreads. One function taking const& needs every member it calls to be const, and each of those needs the same of the members it calls.
  - question: What if the function needs to cache something?
    answer: Mark that one field mutable. It is the designed exception, and it is for caches and mutexes rather than for anything that changes what the object means.
---

```cpp main.cpp
#include <iostream>

class Counter {
public:
    int get() { return value_; }

private:
    int value_ = 7;
};

int main() {
    const Counter frozen;
    std::cout << frozen.get() << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:13:28: error: passing 'const Counter' as 'this' argument discards qualifiers [-fpermissive]
   13 |     std::cout << frozen.get() << '\n';
      |                  ~~~~~~~~~~^~
main.cpp:5:9: note:   in call to 'int Counter::get()'
    5 |     int get() { return value_; }
      |         ^~~
```

`get()` reads one field and modifies nothing. The compiler does not care what it
does — only what it **declared**.

Every member function receives a hidden `this` pointer. Without `const` that
pointer is `Counter*`, and handing a `const Counter` to it would discard the
`const`.

## The fix is one word

```cpp main.cpp
#include <iostream>

class Counter {
public:
    int get() const { return value_; }

    void increment() { ++value_; }

private:
    int value_ = 7;
};

int main() {
    Counter counter;
    counter.increment();
    std::cout << counter.get() << '\n';

    const Counter frozen;
    std::cout << frozen.get() << '\n';
    std::cout << "frozen.increment() would not compile, correctly\n";
}
```

```output
8
7
frozen.increment() would not compile, correctly
```

`int get() const` works on both. `increment()` stays non-`const` and is correctly
unavailable on the frozen object.

**Mark every member function that only reads as `const`**, as you write it. It
costs nothing and prevents this error entirely.

## Why it spreads

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

class Order {
public:
    std::size_t itemCount() const { return items_.size(); }

    bool isEmpty() const { return itemCount() == 0; }

    std::string summary() const {
        return std::to_string(itemCount()) + " items";
    }

    void add(const std::string& item) { items_.push_back(item); }

private:
    std::vector<std::string> items_;
};

void report(const Order& order) {
    std::cout << order.summary() << '\n';
    std::cout << order.isEmpty() << '\n';
}

int main() {
    Order order;
    order.add("book");
    report(order);
}
```

```output
1 items
0
```

`report` takes a `const Order&`, so `summary()` must be `const`. `summary()`
calls `itemCount()`, so that must be `const` too. `isEmpty()` calls
`itemCount()` as well.

That is what people mean by const-correctness spreading: one `const&` parameter
at the top requires `const` on everything beneath it.

The direction matters. Adding `const` from the bottom up is a few keystrokes per
function; removing a `const&` parameter to make the error go away gives up the
guarantee for every caller.

## Cause 2 · a const reference member

```cpp main.cpp
#include <iostream>
#include <vector>

class View {
public:
    explicit View(const std::vector<int>& values) : values_{values} {}

    std::size_t size() const { return values_.size(); }

    int at(std::size_t index) const { return values_.at(index); }

private:
    const std::vector<int>& values_;
};

int main() {
    std::vector<int> numbers{10, 20, 30};
    View view{numbers};

    std::cout << view.size() << ' ' << view.at(1) << '\n';
    std::cout << "view cannot modify numbers at all\n";
}
```

```output
3 20
view cannot modify numbers at all
```

A `const` reference member makes every path through the class read-only. Any
member function that tried to `push_back` would fail with the same error.

That is usually the intent for a view type. Note the cost: `view` is valid only
while `numbers` is alive.

## Cause 3 · the definition forgot the const

```cpp main.cpp
#include <iostream>
#include "counter.h"

int main() {
    const Counter frozen;
    std::cout << frozen.get() << '\n';
}

// === file: counter.h ===
#pragma once

class Counter {
public:
    int get() const;

private:
    int value_ = 7;
};

// === file: counter.cpp ===
#include "counter.h"

int Counter::get() const {
    return value_;
}
```

```output
7
```

The `const` appears in both the declaration and the definition, and it has to.

Leave it off the definition and it is a **different function**: the declared one
is never defined, so you get an undefined reference from the linker rather than
this error from the compiler.

## Why const_cast is not the fix

```cpp main.cpp
#include <iostream>

class Counter {
public:
    int get() { return value_; }

private:
    int value_ = 7;
};

int main() {
    const Counter frozen;

    std::cout << const_cast<Counter&>(frozen).get() << '\n';
    std::cout << "that compiled, and it is the wrong answer\n";
}
```

```output
7
that compiled, and it is the wrong answer
```

The cast silences the compiler and keeps the bug.

Here it happens to work, because `get()` really does only read. Had it written
to a field, modifying an object **declared** `const` is undefined behaviour — the
compiler is allowed to have put it in read-only memory, or to have cached its
value.

`const_cast` has one legitimate use: calling an old C API that takes a
`char*` and does not modify it. Everything else is a missing `const` somewhere.

## How to fix it, in 20 seconds

1. Read the `note:` line. It names the member function.
2. Does that function modify the object? Almost certainly not.
3. Add `const` after its parameter list, in the declaration **and** the
   definition.
4. New errors appear in the functions it calls. Add `const` to those too, from
   the bottom up.
5. Do not reach for `const_cast`, and do not remove the `const&` from the
   parameter.
