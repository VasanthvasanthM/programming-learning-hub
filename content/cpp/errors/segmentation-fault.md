---
title: "C++: segmentation fault / access violation 0xC0000005"
description: Why the program dies with no message and loses the output it had already printed, the five pointers that cause it, and how to find the line.
kind: error
track: cpp
slug: segmentation-fault
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: The program read or wrote memory it does not own and the operating system killed it. Nothing is printed, including output already written, because it was still in the buffer. The cause is a null, dangling or out-of-range pointer.
related:
  - vector-out-of-range
  - stack-overflow
  - dll-entry-point-not-found
faq:
  - question: Why did nothing print, not even earlier lines?
    answer: Because std::cout is buffered and the process was killed before the buffer was flushed. Use std::cerr, which is unbuffered, when you are tracking a crash.
  - question: What is the exit status?
    answer: 0xC0000005 on Windows, which means access violation. On Linux the process dies with SIGSEGV, reported as signal 11 or exit code 139.
  - question: Is a segfault a C++ error?
    answer: No. There is no exception and nothing to catch. The processor raised a fault and the operating system ended the process.
  - question: Why does it sometimes not crash?
    answer: Because reading just past a buffer often lands on memory the process does own. Undefined behaviour is free to look like it works.
  - question: How do I find the line?
    answer: Compile with -g and run under a debugger, or bisect with std::cerr lines. On a platform with sanitizers, -fsanitize=address names the line directly.
---

A crash is not an error message. The program stops, prints nothing, and the only
clue is the exit status.

```text
[exit status 0xC0000005]
```

That is an **access violation**: the program touched memory that is not part of
its address space. On Linux the same fault arrives as `SIGSEGV`.

:::warning
Every cause on this page is undefined behaviour, so none of them has a published
output block. A program with no defined meaning has no correct output to compare,
and the same code can crash on one run and appear to work on the next.
:::

## Cause 1 · a null pointer

```cpp main.cpp
#include <iostream>

struct Node {
    int value = 7;
};

int main() {
    Node* node = nullptr;

    std::cout << "about to check the pointer\n";

    if (node == nullptr) {
        std::cout << "it is null, so nothing is dereferenced\n";
    } else {
        std::cout << node->value << '\n';
    }
}
```

```output
about to check the pointer
it is null, so nothing is dereferenced
```

`node->value` on a null pointer reads address 0 and crashes. The check is the
whole fix.

A null pointer usually arrives from a `new` that failed, a `find` that returned
nothing, or a member never initialised. Give every pointer member
`= nullptr` and check before every dereference you did not just create.

## Cause 2 · a dangling pointer

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    int* first = &values[0];
    std::cout << *first << '\n';

    values.reserve(1000);

    std::cout << "the vector moved; *first now points at freed memory\n";
    std::cout << values[0] << '\n';
}
```

```output
1
the vector moved; *first now points at freed memory
1
```

`reserve` allocated a new buffer and freed the old one, and `first` still points
into the old one.

Reading it is undefined behaviour. It often prints the right number, because the
freed memory has not been reused yet — which is exactly what makes the bug
survive testing.

Index into the container instead of holding a pointer into it.

## Cause 3 · a reference to a destroyed local

```cpp main.cpp
#include <iostream>
#include <string>

const std::string& byReference(const std::string& text) {
    return text;
}

std::string byValue(const std::string& text) {
    return text;
}

int main() {
    std::string owned = "safe";

    std::cout << byReference(owned) << '\n';
    std::cout << byValue("also safe") << '\n';
    std::cout << "returning a reference to a local would dangle\n";
}
```

```output
safe
also safe
returning a reference to a local would dangle
```

Returning `const std::string&` is safe here only because the referent belongs to
the **caller**. Return a reference to a local and the storage is gone before the
caller reads it.

GCC warns about the obvious case with `-Wreturn-local-addr`. It cannot warn about
the version where the local is one member deep.

## Cause 4 · writing past the end

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values(3, 0);

    for (std::size_t i = 0; i < values.size(); ++i) {
        values.at(i) = static_cast<int>(i);
    }

    for (int value : values) {
        std::cout << value << ' ';
    }
    std::cout << '\n';
    std::cout << "values.at(3) = 9 would throw; values[3] = 9 would corrupt memory\n";
}
```

```output
0 1 2 
values.at(3) = 9 would throw; values[3] = 9 would corrupt memory
```

A write past the end does not usually crash immediately. It overwrites something
else — often a heap bookkeeping field — and the crash arrives later, at a
`delete` or a `push_back` that has nothing wrong with it.

That delay is why `0xC0000374`, heap corruption, usually points at innocent code.

## Cause 5 · use after free

```cpp main.cpp
#include <iostream>
#include <memory>

struct Node {
    int value = 7;
};

int main() {
    auto owned = std::make_unique<Node>();
    std::cout << owned->value << '\n';

    Node* raw = owned.get();
    std::cout << raw->value << '\n';

    owned.reset();
    std::cout << "owned is now empty: " << (owned == nullptr) << '\n';
    std::cout << "raw now dangles and is not dereferenced here\n";
}
```

```output
7
7
owned is now empty: 1
raw now dangles and is not dereferenced here
```

`get()` hands out a non-owning pointer. The moment the owner releases the object,
that pointer is a liability.

The rule: a raw pointer obtained from a smart pointer is valid only as long as
you can see that the owner is still alive. Do not store one.

## How to find the line

1. Replace every `[]` with `.at()` and rerun. If it now throws, the message names
   the index.
2. Put `std::cerr` lines around the suspect code — `cerr` is unbuffered and
   survives the crash.
3. Compile with `-g` and run it under `gdb`; `bt` prints the call stack at the
   fault.
4. On Linux or macOS, `-fsanitize=address` names the exact line and the
   allocation it came from.
5. Look for a pointer or reference stored across a `push_back`, `reserve`,
   `reset` or `delete`.
