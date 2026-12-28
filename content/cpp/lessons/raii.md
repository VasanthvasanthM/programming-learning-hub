---
title: C++ RAII and closing things properly
description: Why C++ has no finally and does not need one, what unique_ptr replaces, and the rule that says the best class writes no destructor at all.
kind: lesson
track: cpp
block: E · Errors, files, debugging
order: 33
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Tie every resource to the lifetime of an object. The constructor acquires it and the destructor releases it, so leaving the scope — by return, by break or by exception — always cleans up. That pattern is called RAII and it is what replaces finally.
faq:
  - question: What does RAII stand for?
    answer: Resource acquisition is initialisation. The name is poor; the idea is that a resource is owned by an object and released by its destructor.
  - question: Do I ever need to write delete?
    answer: Almost never. std::unique_ptr, std::vector and std::string own their memory and free it. A raw new in modern code is usually a bug waiting to leak.
  - question: What is the rule of zero?
    answer: If your class owns nothing directly, write no destructor, no copy and no move — the compiler generates correct ones. Most classes should be like this.
  - question: unique_ptr or shared_ptr?
    answer: unique_ptr unless two owners genuinely exist. It costs nothing over a raw pointer, while shared_ptr pays for an atomic reference count.
  - question: Why must a destructor not throw?
    answer: Because it may run while an exception is already unwinding, and two exceptions in flight terminate the program. Destructors are noexcept by default.
---

A resource owned by an object is released when that object is destroyed.

```cpp main.cpp
#include <iostream>
#include <string>

class Connection {
public:
    explicit Connection(std::string name) : name_{std::move(name)} {
        std::cout << "open " << name_ << '\n';
    }

    ~Connection() {
        std::cout << "close " << name_ << '\n';
    }

    void send(const std::string& text) const {
        std::cout << name_ << " <- " << text << '\n';
    }

private:
    std::string name_;
};

void work() {
    Connection db{"database"};
    db.send("select 1");
}

int main() {
    work();
    std::cout << "back in main\n";
}
```

```output
open database
database <- select 1
close database
back in main
```

No `close()` call anywhere. Leaving `work` destroys `db`, and destruction is
what closes it.

That is the whole pattern. The name is poor — resource acquisition is
initialisation — and what it means in practice is: **if you have to remember to
release it, wrap it in a class that releases it for you.**

## Every exit path, including the exception

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>

struct Tracer {
    std::string name;
    explicit Tracer(std::string n) : name{std::move(n)} {}
    ~Tracer() { std::cout << "released " << name << '\n'; }
};

void returnsEarly() {
    Tracer t{"early"};
    if (true) {
        return;
    }
    std::cout << "never reached\n";
}

void throwsOut() {
    Tracer t{"thrown"};
    throw std::runtime_error{"failed"};
}

int main() {
    returnsEarly();

    try {
        throwsOut();
    } catch (const std::exception& e) {
        std::cout << "caught: " << e.what() << '\n';
    }
}
```

```output
released early
released thrown
caught: failed
```

Both destructors ran, and the second ran **before** the handler.

A `finally` block has to be written at every function that needs one, and
forgetting it is silent. A destructor is written once, in the class, and cannot
be forgotten by a caller.

| Language | Releases with |
| --- | --- |
| Java | `try`-with-resources, or `finally` |
| Python | `with`, or `finally` |
| C# | `using`, or `finally` |
| C++ | the destructor, always |

## unique_ptr

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>

struct Node {
    std::string name;
    explicit Node(std::string n) : name{std::move(n)} {
        std::cout << "made " << name << '\n';
    }
    ~Node() { std::cout << "destroyed " << name << '\n'; }
};

int main() {
    {
        auto owned = std::make_unique<Node>("owned");
        std::cout << "name is " << owned->name << '\n';
        std::cout << "pointer is not null: " << (owned != nullptr) << '\n';
    }

    std::cout << "--\n";

    auto first = std::make_unique<Node>("moved");
    auto second = std::move(first);
    std::cout << "first is now null: " << (first == nullptr) << '\n';
    std::cout << "second holds " << second->name << '\n';
}
```

```output
made owned
name is owned
pointer is not null: 1
destroyed owned
--
made moved
first is now null: 1
second holds moved
destroyed moved
```

`std::unique_ptr` is a pointer that deletes what it points at. The first block
freed its node at the closing brace with no `delete` written anywhere.

It cannot be copied — there is exactly one owner — but it can be **moved**, which
transfers ownership and leaves the source null. That is what the second half
shows.

`std::make_unique<Node>(...)` is how to create one. It forwards its arguments to
the constructor and is exception-safe in ways that `std::unique_ptr<Node>{new
Node{...}}` is not.

:::warning
Writing `new` without immediately handing the pointer to an owner is how leaks
happen. In modern C++, `new` appears inside `make_unique`, `make_shared` and
container internals, and almost nowhere else.
:::

## The standard library is already RAII

```cpp main.cpp
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

int main() {
    {
        std::ofstream out{"owned.txt"};
        out << "written by a stream that closes itself\n";
    }

    std::ifstream in{"owned.txt"};
    std::string line;
    std::getline(in, line);
    std::cout << line << '\n';

    {
        std::vector<int> values(1000, 7);
        std::string text(1000, 'x');
        std::cout << values.size() << ' ' << text.size() << '\n';
    }

    std::cout << "the vector and string freed their memory at the brace\n";
}
```

```output
written by a stream that closes itself
1000 1000
the vector and string freed their memory at the brace
```

Every owning type in the standard library already does this. A `std::vector`
frees its buffer, a `std::string` frees its characters, a `std::fstream` closes
its file, a `std::lock_guard` releases its mutex.

So most code does not write destructors at all — it is made of components that
have them.
## The rule of zero

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

struct Order {
    std::string customer;
    std::vector<std::string> items;
};

int main() {
    Order first{"ana", {"book", "pen"}};
    Order second = first;

    second.items.push_back("lamp");

    std::cout << first.items.size() << ' ' << second.items.size() << '\n';
    std::cout << first.customer << ' ' << second.customer << '\n';
}
```

```output
2 3
ana ana
```

`Order` has no destructor, no copy constructor and no assignment operator, and
it is completely correct. Copying it copies the string and the vector, and
destroying it destroys both.

That is the **rule of zero**: a class whose members manage themselves needs none
of those functions. Write one and you take responsibility for all of them.

The counterpart is the **rule of five**: if you do write a destructor, you almost
certainly need a copy constructor, a copy assignment, a move constructor and a
move assignment too, because the compiler's defaults will copy your raw handle
and then release it twice.

| Your class holds | Write |
| --- | --- |
| only standard containers and values | nothing |
| a `unique_ptr` to something | nothing (it is already move-only) |
| a raw handle, such as a `FILE*` | all five, or wrap the handle |

The practical advice is the third row's second half: wrap the handle in a tiny
class of its own, and the class using it is back to the rule of zero.

## A wrapper of your own

```cpp main.cpp
#include <cstdio>
#include <iostream>
#include <stdexcept>
#include <string>

class CFile {
public:
    CFile(const std::string& path, const char* mode) {
        handle_ = std::fopen(path.c_str(), mode);
        if (!handle_) {
            throw std::runtime_error{"cannot open " + path};
        }
    }

    ~CFile() {
        if (handle_) {
            std::fclose(handle_);
            std::cout << "closed\n";
        }
    }

    CFile(const CFile&) = delete;
    CFile& operator=(const CFile&) = delete;

    std::FILE* get() const { return handle_; }

private:
    std::FILE* handle_ = nullptr;
};

int main() {
    {
        CFile out{"wrapped.txt", "w"};
        std::fputs("written through a C handle\n", out.get());
    }

    try {
        CFile missing{"no-such-directory/file.txt", "r"};
    } catch (const std::exception& e) {
        std::cout << e.what() << '\n';
    }
}
```

```output
closed
cannot open no-such-directory/file.txt
```

Two things make this a correct wrapper.

The constructor **throws** when the resource cannot be acquired, so an object
that exists always holds a valid handle. There is no half-constructed state to
check for.

The copy operations are `= delete`, so the handle cannot be duplicated and
closed twice. Deleting them is the minimum; a real wrapper would add move
operations to let ownership transfer.

Note the destructor prints nothing in the failure case, because the object was
never constructed — if a constructor throws, the destructor does not run.

## Why it works

Destruction is **deterministic**. The compiler knows where every object's scope
ends and emits the destructor call there, in reverse order of construction,
including on every `return`, `break`, and unwinding path.

That is the difference from a garbage-collected language, where the finaliser
runs at an unspecified time or not at all — which is precisely why those
languages need `finally`, `using` or `with` for files and locks.

`std::unique_ptr` costs nothing for this. It holds one pointer and its destructor
is one `delete`, all of which the optimiser inlines:

```cpp main.cpp
#include <iostream>
#include <memory>

int main() {
    auto owned = std::make_unique<int>(42);
    int* raw = new int{42};

    std::cout << sizeof(owned) << ' ' << sizeof(raw) << '\n';
    std::cout << *owned << ' ' << *raw << '\n';

    delete raw;
}
```

```output
8 8
42 42
```

Same size, same dereference, and one of them cannot leak.

`std::shared_ptr` is twice that size and keeps an atomic reference count, which
is why it is the wrong default. Reach for it only when ownership is genuinely
shared.

## Common mistakes

**Writing `new` and relying on a later `delete`.** An early return or a throw
skips it.

**A destructor that throws.** Two exceptions at once terminate the program.

**Writing a destructor and nothing else.** The compiler's copy will duplicate
your handle and release it twice.

**`shared_ptr` by default.** Pay for the reference count only when you use it.

**Releasing in a `catch` block instead of a destructor.** You will miss a path.

**A constructor that leaves the object half-built.** Throw instead, so every
object that exists is valid.

## Practice

```cpp main.cpp
#include <iostream>
#include <memory>
#include <vector>

struct Item {
    int id;
    explicit Item(int i) : id{i} { std::cout << "made " << id << '\n'; }
    ~Item() { std::cout << "destroyed " << id << '\n'; }
};

int main() {
    std::vector<std::unique_ptr<Item>> items;
    items.push_back(std::make_unique<Item>(1));
    items.push_back(std::make_unique<Item>(2));

    std::cout << items.size() << " held\n";
    items.pop_back();
    std::cout << items.size() << " held\n";
    std::cout << "-- end of main\n";
}
```

<details><summary>A vector of unique_ptr. When is each item destroyed?</summary>

```output
made 1
made 2
2 held
destroyed 2
1 held
-- end of main
destroyed 1
```

`pop_back` destroyed item 2 immediately, because removing the `unique_ptr`
destroyed it, and that deleted what it owned.

Item 1 survived until the vector itself was destroyed at the end of `main`.

This combination — a container of `unique_ptr` — is how you hold polymorphic
objects in C++. The vector owns the pointers, the pointers own the objects, and
nothing needs a destructor of your own.

</details>

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>

struct Node {
    std::string name;
    ~Node() { std::cout << "destroyed " << name << '\n'; }
};

void take(std::unique_ptr<Node> owned) {
    std::cout << "took " << owned->name << '\n';
}

int main() {
    auto node = std::make_unique<Node>();
    node->name = "example";

    take(std::move(node));

    std::cout << "after the call, node is null: " << (node == nullptr) << '\n';
    std::cout << "-- end of main\n";
}
```

<details><summary>A unique_ptr passed by value into a function.</summary>

```output
took example
destroyed example
after the call, node is null: 1
-- end of main
```

The node was destroyed **inside** `take`, before the next line of `main`.

Taking a `unique_ptr` by value is how a function says "I am taking ownership".
The caller must `std::move` it in — a copy would not compile — and afterwards
the caller's pointer is null.

That signature is self-documenting, which is the real argument for smart
pointers. `void take(Node*)` tells a reader nothing about who deletes it;
`void take(std::unique_ptr<Node>)` says exactly who.

</details>

:::keypoints
- A constructor acquires, a destructor releases, and leaving the scope always
  runs it.
- That is why C++ needs no `finally`, and why destruction order is predictable.
- `std::unique_ptr` is a pointer that deletes; it costs nothing and cannot be
  copied.
- The rule of zero: own nothing directly and the compiler's defaults are
  correct.
- Write a destructor and you owe the other four functions, or wrap the handle
  instead.
:::
