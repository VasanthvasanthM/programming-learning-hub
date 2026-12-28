---
title: "C++: is not a member of std"
description: The error that always means a missing include, how GCC names the header for you, and the four headers that cover most of these.
kind: error
track: cpp
slug: not-a-member-of-std
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: You used a standard library name without including its header. GCC names the header in a note under the error — add that include. Nothing else causes this except a typo or the wrong standard version.
related:
  - not-declared-in-this-scope
  - does-not-name-a-type
  - expected-semicolon
faq:
  - question: Is this always a missing include?
    answer: Almost always. The other two causes are a misspelling and a feature that needs a newer -std setting than you are compiling with.
  - question: It worked without the include yesterday. Why not now?
    answer: Because some headers include others as an implementation detail. That is never guaranteed, and it changes between library versions. Include what you use.
  - question: Which header do I need?
    answer: GCC tells you in the note. If it does not, the name is usually the header — vector, string, map, set, thread, optional.
  - question: Why do I get more errors after the first one?
    answer: Because the variable whose type failed does not exist, so every later use of it also fails. Fix the include and they all go.
  - question: Does this happen with my own namespaces?
    answer: Yes, with the same wording and your namespace's name. The cause is the same: the declaration has not been seen yet.
---

```cpp main.cpp
#include <iostream>

int main() {
    std::vector<int> values{1, 2, 3};
    std::cout << values.size() << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:4:10: error: 'vector' is not a member of 'std'
    4 |     std::vector<int> values{1, 2, 3};
      |          ^~~~~~
main.cpp:2:1: note: 'std::vector' is defined in header '<vector>'; this is probably fixable by adding '#include <vector>'
    1 | #include <iostream>
  +++ |+#include <vector>
    2 | 
main.cpp:4:17: error: expected primary-expression before 'int'
    4 |     std::vector<int> values{1, 2, 3};
      |                 ^~~
main.cpp:5:18: error: 'values' was not declared in this scope
    5 |     std::cout << values.size() << '\n';
      |                  ^~~~~~
```

The `note:` line is the answer. GCC knows which header declares the name, prints
it, and shows the line to add.

The two errors after it are consequences: the type failed, so `values` was never
declared, so using it failed too. One include fixes all three.

## The headers you will need most

| Name | Header |
| --- | --- |
| `std::vector` | `<vector>` |
| `std::string` | `<string>` |
| `std::map`, `std::multimap` | `<map>` |
| `std::set`, `std::multiset` | `<set>` |
| `std::unordered_map`, `std::unordered_set` | `<unordered_map>`, `<unordered_set>` |
| `std::sort`, `std::find`, `std::count` | `<algorithm>` |
| `std::optional` | `<optional>` |
| `std::pair`, `std::move` | `<utility>` |
| `std::tuple`, `std::tie` | `<tuple>` |
| `std::unique_ptr`, `std::make_unique` | `<memory>` |
| `std::thread`, `std::jthread` | `<thread>` |
| `std::runtime_error` | `<stdexcept>` |
| `std::accumulate`, `std::iota` | `<numeric>` |
| `std::setprecision`, `std::setw` | `<iomanip>` |

`<algorithm>` and `<numeric>` are the two people forget, because the names do not
look like the headers.

## Cause 1 · it worked by accident

```cpp main.cpp
#include <iostream>

int main() {
    std::string text = "this compiles without <string>";
    std::cout << text << '\n';
    std::cout << text.size() << '\n';
}
```

```output
this compiles without <string>
30
```

That compiles, and it should not be relied on. `<iostream>` includes `<string>`
on this implementation as an implementation detail — not because the standard
says so.

Compile the same file with a different library, or a newer version of this one,
and it can stop working. **Include what you use**, even when it already builds.

## Cause 2 · the standard version is too old

```cpp main.cpp
#include <iostream>
#include <optional>
#include <string>

std::optional<std::string> nameFor(int code) {
    if (code == 1) {
        return "one";
    }
    return std::nullopt;
}

int main() {
    std::cout << nameFor(1).value_or("none") << '\n';
    std::cout << nameFor(2).value_or("none") << '\n';
    std::cout << __cplusplus << '\n';
}
```

```output
one
none
202002
```

`std::optional` needs C++17 or later. Compile this with `-std=c++11` and the
header exists, the name does not, and the message is the same `is not a member of
'std'`.

If the include is clearly right, print `__cplusplus` and check which standard you
are actually compiling against.

| Value | Standard |
| --- | --- |
| `201103` | C++11 |
| `201402` | C++14 |
| `201703` | C++17 |
| `202002` | C++20 |

## Cause 3 · your own namespace

```cpp main.cpp
#include <iostream>

namespace storage {
int capacity() { return 10; }
}

int main() {
    std::cout << storage::capacity() << '\n';
    std::cout << storage::remaining() << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:9:27: error: 'remaining' is not a member of 'storage'
    9 |     std::cout << storage::remaining() << '\n';
      |                           ^~~~~~~~~
```

The same wording with your own namespace. There is no note naming a header,
because GCC only knows the standard library's.

The cause is identical: that name has not been declared in that namespace at this
point in the file.

## How to fix it, in 20 seconds

1. Read the `note:` line. It names the header.
2. Add that `#include`, alphabetically with the others.
3. Recompile before reading the errors below it.
4. No note, and the include looks right? Print `__cplusplus` — the feature may
   need a newer `-std`.
5. Your own namespace? The declaration is missing or lower in the file.
