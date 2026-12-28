---
title: "C++: invalid use of incomplete type"
description: What a forward declaration does and does not buy you, why unique_ptr to an incomplete type needs a destructor in the .cpp file, and the include that fixes it.
kind: error
track: cpp
slug: incomplete-type
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: The compiler knows the name is a type and nothing else. A pointer or reference to it is fine; a member by value, a base class, sizeof, or any member access needs the full definition — so include the header.
related:
  - does-not-name-a-type
  - undefined-reference
  - not-a-member-of-std
faq:
  - question: What makes a type incomplete?
    answer: A forward declaration such as class Renderer; declares the name without the definition. The type stays incomplete until the compiler sees the class body.
  - question: What can I do with an incomplete type?
    answer: Declare pointers and references to it, and use it as a parameter or return type in a declaration. Everything that needs its size or members requires the definition.
  - question: Why does unique_ptr to an incomplete type fail in the destructor?
    answer: Because deleting the object requires the definition, and the implicit destructor is generated in the header where the type is still incomplete. Declare the destructor in the header and define it in the .cpp file.
  - question: Is std::vector of an incomplete type allowed?
    answer: Since C++17, declaring one is allowed, but using almost any member of it is not. Treat it as needing the definition.
  - question: Why forward declare at all then?
    answer: Build time. A header that forward declares instead of including does not drag its dependency into every file, which in a large project is the difference between minutes and seconds.
---

```cpp main.cpp
#include <iostream>

class Renderer;

class Window {
public:
    Renderer renderer;
};

int main() {
    Window window;
    std::cout << "never reached\n";
}
```

```output
main.cpp:7:14: error: field 'renderer' has incomplete type 'Renderer'
    7 |     Renderer renderer;
      |              ^~~~~~~~
main.cpp:3:7: note: forward declaration of 'class Renderer'
    3 | class Renderer;
      |       ^~~~~~~~
```

The `note:` line is the diagnosis: the compiler has only a forward declaration.

A member **by value** needs the size of the type, and the size is in the
definition. A pointer does not.

## What a forward declaration buys

```cpp main.cpp
#include <iostream>

class Renderer;

class Window {
public:
    Renderer* byPointer = nullptr;
    Renderer& byReference;

    explicit Window(Renderer& renderer) : byReference{renderer} {}

    void draw(Renderer& target);
};

class Renderer {
public:
    int id = 7;
};

void Window::draw(Renderer& target) {
    std::cout << "drawing with " << target.id << '\n';
}

int main() {
    Renderer renderer;
    Window window{renderer};

    window.byPointer = &renderer;
    std::cout << window.byPointer->id << '\n';
    window.draw(renderer);
}
```

```output
7
drawing with 7
```

Pointers, references, and a function **declaration** taking one — all fine with
nothing but the name.

`Window::draw` reads `target.id`, and that is allowed because by the time the
definition appears the compiler has seen the class body.

| With a forward declaration only | Needs the definition |
| --- | --- |
| `Renderer*`, `Renderer&` | `Renderer` by value |
| a parameter or return type in a **declaration** | a base class |
| `std::unique_ptr<Renderer>` as a member | `sizeof(Renderer)` |
| typedefs and aliases | any member access |
| | `new Renderer` or `delete` |

## unique_ptr and the destructor

```cpp main.cpp
#include <iostream>
#include "window.h"

int main() {
    Window window;
    std::cout << window.describe() << '\n';
}

// === file: window.h ===
#pragma once
#include <memory>
#include <string>

class Renderer;

class Window {
public:
    Window();
    ~Window();

    std::string describe() const;

private:
    std::unique_ptr<Renderer> renderer_;
};

// === file: window.cpp ===
#include "window.h"
#include "renderer.h"

Window::Window() : renderer_{std::make_unique<Renderer>()} {}

Window::~Window() = default;

std::string Window::describe() const {
    return "window using " + renderer_->name();
}

// === file: renderer.h ===
#pragma once
#include <string>

class Renderer {
public:
    std::string name() const { return "the software renderer"; }
};
```

```output
window using the software renderer
```

Note the two lines that make this work: `~Window();` declared in the header, and
`Window::~Window() = default;` defined in the `.cpp` file.

Leave the destructor out entirely and the compiler generates it **in the
header**, where `Renderer` is still incomplete — and deleting an incomplete type
is an error. The message mentions `std::default_delete` and sends people looking
in the wrong place.

This pattern is common enough to have a name: the pimpl idiom hides a class's
implementation behind a `unique_ptr`, and it always needs this destructor
arrangement.

## The simple fix

```cpp main.cpp
#include <iostream>
#include "renderer.h"

class Window {
public:
    Renderer renderer;
};

int main() {
    Window window;
    std::cout << window.renderer.name() << '\n';
    std::cout << sizeof(Renderer) << " bytes\n";
}

// === file: renderer.h ===
#pragma once
#include <string>

class Renderer {
public:
    std::string name() const { return "renderer"; }
};
```

```output
renderer
1 bytes
```

Include the header and the type is complete: a member by value works, `sizeof`
works, and member access works.

Including is always correct. Forward declaring is faster and only works for
indirection — so the rule is to forward declare where you can and include where
you must.

## Also incomplete · void and an unsized array

```cpp main.cpp
#include <iostream>

extern int sized[3];
int sized[3] = {1, 2, 3};

int main() {
    std::cout << sizeof(sized) / sizeof(sized[0]) << '\n';
    std::cout << sized[0] << '\n';
    std::cout << "extern int unsized[]; has an incomplete type until it is defined\n";
}
```

```output
3
1
extern int unsized[]; has an incomplete type until it is defined
```

An array declared without a bound is incomplete until a definition supplies one,
so `sizeof` on it is the same error.

`void` is the other incomplete type, permanently. That is why `void` cannot be a
member or a value, while `void*` and a `void` return type are both fine.

## How to fix it, in 20 seconds

1. Read the `note:` line. It points at the forward declaration.
2. Do you need the size or a member? Include the header.
3. Only a pointer or reference? The forward declaration is enough — look for an
   accidental by-value use.
4. A `unique_ptr` member? Declare the destructor in the header and define it in
   the `.cpp` file.
5. Mentions `default_delete`? Same cause: the generated destructor cannot see the
   definition.
