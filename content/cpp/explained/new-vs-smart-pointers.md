---
title: "C++: new and delete vs smart pointers"
description: Why a matched new and delete still leaks, what unique_ptr costs, and the one line that makes ownership visible in a function signature.
kind: concept
track: cpp
slug: new-vs-smart-pointers
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: A raw new leaks on any early return or thrown exception between it and the delete. std::unique_ptr puts the delete in a destructor, costs nothing over a raw pointer, and says in the type who owns the object.
related:
  - stack-vs-heap
  - pointer-vs-reference
  - why-no-garbage-collector
faq:
  - question: Does unique_ptr cost anything?
    answer: No. It is one pointer, the same size as a raw one, and its destructor is one delete that the optimiser inlines. shared_ptr is twice the size and keeps an atomic count.
  - question: When do I need shared_ptr?
    answer: Only when ownership is genuinely shared and the last owner is not known in advance. Reaching for it by default pays for a reference count nothing uses.
  - question: Should I ever write new?
    answer: Inside make_unique and make_shared it is already written for you. A bare new in application code is almost always a container or a smart pointer waiting to happen.
  - question: What is the difference between delete and delete[]?
    answer: delete[] is for arrays from new[]. Mixing them is undefined behaviour, which is one more reason to use a vector instead.
  - question: Why make_unique rather than unique_ptr with new?
    answer: It is shorter, it names the type once, and it is exception-safe in argument lists where the two-step form can leak.
---

A raw `new` is correct only if every path reaches the `delete`.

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

void manual() {
    Node* node = new Node{"manual"};
    std::cout << node->name << '\n';
    delete node;
}

void owned() {
    auto node = std::make_unique<Node>("owned");
    std::cout << node->name << '\n';
}

int main() {
    manual();
    owned();
}
```

```output
made manual
manual
destroyed manual
made owned
owned
destroyed owned
```

Both destroyed the object. One of them did it because a human remembered.

## The paths that skip the delete

```cpp main.cpp
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>

struct Node {
    std::string name;
    explicit Node(std::string n) : name{std::move(n)} {}
    ~Node() { std::cout << "destroyed " << name << '\n'; }
};

void leaks(bool fail) {
    Node* node = new Node{"leaked"};

    if (fail) {
        std::cout << "returning early, the delete never runs\n";
        return;
    }

    delete node;
}

void safe(bool fail) {
    auto node = std::make_unique<Node>("safe");

    if (fail) {
        std::cout << "returning early, the destructor still runs\n";
        return;
    }
}

int main() {
    leaks(true);
    safe(true);
}
```

```output
returning early, the delete never runs
returning early, the destructor still runs
destroyed safe
```

The output is the whole argument. `leaks` printed nothing about destruction,
because the object is still there and nothing will ever free it.

Three things skip a `delete`: an early `return`, a `break` or `continue`, and a
thrown exception. The last is the one that cannot be fixed by reading the
function carefully — any call in between might throw.

| | Raw `new`/`delete` | `std::unique_ptr` |
| --- | --- | --- |
| Early return | leaks | freed |
| Exception thrown | leaks | freed |
| Two owners by mistake | double free | will not compile |
| Forgotten entirely | leaks | n/a |
| Size | 8 bytes | 8 bytes |
| Who owns it | a comment, at best | the type |

## It costs nothing

```cpp main.cpp
#include <iostream>
#include <memory>

int main() {
    auto owned = std::make_unique<int>(42);
    int* raw = new int{42};

    std::cout << sizeof(owned) << ' ' << sizeof(raw) << '\n';
    std::cout << *owned << ' ' << *raw << '\n';
    std::cout << (owned != nullptr) << '\n';

    delete raw;

    auto shared = std::make_shared<int>(42);
    std::cout << sizeof(shared) << ' ' << shared.use_count() << '\n';
}
```

```output
8 8
42 42
1
16 1
```

A `unique_ptr` is exactly one pointer. A `shared_ptr` is two — the object and a
control block pointer — and it keeps an **atomic** reference count, which costs a
locked instruction on every copy.

That is why `unique_ptr` is the default and `shared_ptr` is the exception.

## Ownership in the signature

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>

struct Node {
    std::string name;
    ~Node() { std::cout << "destroyed " << name << '\n'; }
};

void borrows(const Node& node) {
    std::cout << "reading " << node.name << '\n';
}

void takesOwnership(std::unique_ptr<Node> node) {
    std::cout << "took " << node->name << '\n';
}

int main() {
    auto node = std::make_unique<Node>();
    node->name = "example";

    borrows(*node);
    takesOwnership(std::move(node));

    std::cout << "node is now null: " << (node == nullptr) << '\n';
    std::cout << "-- end of main\n";
}
```

```output
reading example
took example
destroyed example
node is now null: 1
-- end of main
```

Read the signatures and you know who frees the object.

`const Node&` borrows: the caller still owns it. `std::unique_ptr<Node>` by value
takes ownership, the caller must `std::move` it in, and afterwards the caller's
pointer is null — which the output confirms.

`void takesOwnership(Node*)` tells a reader none of that. That ambiguity is what
smart pointers remove, and it is a bigger win than the leak prevention.

## Arrays, and why not to

```cpp main.cpp
#include <iostream>
#include <memory>
#include <vector>

int main() {
    int* raw = new int[3]{1, 2, 3};
    std::cout << raw[0] << '\n';
    delete[] raw;

    auto owned = std::make_unique<int[]>(3);
    owned[0] = 1;
    std::cout << owned[0] << '\n';

    std::vector<int> values{1, 2, 3};
    std::cout << values[0] << ' ' << values.size() << '\n';
    values.push_back(4);
    std::cout << values.size() << '\n';
}
```

```output
1
1
1 3
4
```

All three work. Only the third knows its own size, can grow, can be copied, and
can be returned from a function.

`delete[]` must match `new[]`, and `delete` must match `new`. Mixing them is
undefined behaviour with no diagnostic — another problem that does not exist once
you use a `std::vector`.

## What to write instead

| Instead of | Write |
| --- | --- |
| `new T` and `delete` | a local variable, if the scope allows |
| `new T[n]` and `delete[]` | `std::vector<T>` |
| `new T` for a polymorphic object | `std::make_unique<T>()` |
| `T*` as a member that owns | `std::unique_ptr<T>` |
| `T*` as a parameter that borrows | `const T&` or `T&` |
| `T*` returned from a factory | `std::unique_ptr<T>` |

The pattern across all six rows: say who owns the object in the **type**, and the
compiler enforces the answer.
