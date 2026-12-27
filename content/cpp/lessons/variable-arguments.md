---
title: C++ functions that take any number of arguments
description: initializer_list for a list of one type, parameter packs and fold expressions for a mixture, and why printf needs a format string at all.
kind: lesson
track: cpp
block: D · Functions
order: 27
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Use std::initializer_list when every argument has the same type, and a variadic template with a fold expression when they do not. The C ellipsis that printf uses still exists, has no type checking at all, and should not appear in new code.
faq:
  - question: Which should I use for a list of numbers?
    answer: std::initializer_list<int>, or just take a std::vector or std::span. Braces at the call site make it read like a list.
  - question: What is a parameter pack?
    answer: A template parameter that stands for any number of types. typename... Ts declares it and Ts... args uses it, which lets one function take a mixture of types.
  - question: What is a fold expression?
    answer: A C++17 shorthand for applying an operator across a whole pack. (... + values) sums it; (f(values), ...) calls f on each in turn.
  - question: Why should I not use the C ellipsis?
    answer: Because it discards all type information. The function cannot tell what it was given, and a mismatched printf format is undefined behaviour rather than a compile error.
  - question: How do I know how many arguments arrived?
    answer: sizeof...(args) for a pack, or .size() for an initializer_list. The C ellipsis cannot tell you at all, which is why printf needs a format string.
---

When every argument has the same type, take a `std::initializer_list`.

```cpp main.cpp
#include <initializer_list>
#include <iostream>

int total(std::initializer_list<int> values) {
    int sum = 0;
    for (int value : values) {
        sum += value;
    }
    return sum;
}

int main() {
    std::cout << total({1, 2, 3}) << '\n';
    std::cout << total({10, 20}) << '\n';
    std::cout << total({}) << '\n';
}
```

```output
6
30
0
```

The braces at the call site are part of the deal: an `initializer_list`
parameter is always called with `{ }`.

It is a lightweight window over a temporary array, so it is cheap to pass and
read-only. It also cannot be indexed — you iterate it, or call `begin()` and
`size()`.

## Or just take a container

```cpp main.cpp
#include <iostream>
#include <numeric>
#include <span>
#include <vector>

int total(std::span<const int> values) {
    return std::accumulate(values.begin(), values.end(), 0);
}

int main() {
    std::vector<int> fromVector{1, 2, 3};
    int raw[] = {10, 20};

    std::cout << total(fromVector) << '\n';
    std::cout << total(raw) << '\n';
}
```

```output
6
30
```

A `std::span` accepts a vector, an array, a `std::array` or part of any of them,
without a copy.

Before reaching for variadics, ask whether the caller already has the values in
a container. Usually they do, and then a span is the simpler interface.

## A mixture of types

```cpp main.cpp
#include <iostream>
#include <string>

template <typename... Ts>
void printAll(const Ts&... values) {
    ((std::cout << values << ' '), ...);
    std::cout << '\n';
}

template <typename... Ts>
int countOf(const Ts&... values) {
    return sizeof...(values);
}

int main() {
    printAll(1, "two", 3.5, 'x');
    printAll(std::string{"only one"});
    std::cout << countOf(1, 2, 3) << ' ' << countOf() << '\n';
}
```

```output
1 two 3.5 x 
only one 
3 0
```

`typename... Ts` declares a **parameter pack** — any number of types, decided at
each call. `const Ts&... values` is the matching list of parameters.

`((std::cout << values << ' '), ...)` is a fold expression: it expands to the
same statement once per argument, separated by the comma operator. The outer
brackets are required.

`sizeof...(values)` gives the count, at compile time.

## Folds

```cpp main.cpp
#include <iostream>

template <typename... Ts>
auto sum(const Ts&... values) {
    return (... + values);
}

template <typename... Ts>
bool allTrue(const Ts&... values) {
    return (... && values);
}

template <typename... Ts>
auto biggest(const Ts&... values) {
    return (... > values);
}

int main() {
    std::cout << sum(1, 2, 3, 4) << '\n';
    std::cout << sum(1.5, 2.5) << '\n';
    std::cout << allTrue(true, true) << ' ' << allTrue(true, false) << '\n';
    std::cout << biggest(3, 2) << '\n';
}
```

```output
10
4
1 0
1
```

`(... + values)` applies `+` across the whole pack, so four arguments become
`((1 + 2) + 3) + 4`.

The third function is a trap worth seeing. `(... > values)` does not give the
largest value — it folds `>` into `(3 > 2)`, a `bool`, which is why the answer is
1 rather than 3. A fold is only sensible for operators that chain meaningfully,
such as `+`, `*`, `&&`, `||` and `<<`.

For an actual maximum, use `std::max({3, 2, 9})` with an initializer list.

## The C way, and why not

```cpp main.cpp
#include <cstdio>

int main() {
    std::printf("%s has %d items\n", "cart", 3);
    std::printf("%d\n", 42);
}
```

```output
cart has 3 items
42
```

`printf` takes its arguments through the C ellipsis, `...`, which carries **no
type information at all**. The format string is how the function is told what it
was given.

That is why a wrong format specifier is undefined behaviour rather than a
compile error: nothing in the mechanism knows what you passed.

| | Ellipsis `...` | Parameter pack `Ts...` |
| --- | --- | --- |
| Types known | no | yes |
| Count known | no | `sizeof...` |
| Class types allowed | undefined behaviour | yes |
| Errors found at | run time, maybe | compile time |

Modern GCC checks `printf` formats as a special case, which hides the problem
for that one function and not for any you write yourself.

In C++20, `std::format` does the same job with real type checking. Prefer it,
and prefer a parameter pack over `...` in anything you write.
## Why it works

A `std::initializer_list` is a pointer and a length pointing at a temporary
array the compiler builds at the call site. That is why it is cheap, why it is
read-only, and why keeping one past the end of the full expression is a dangling
view.

A parameter pack is a **compile-time** list. The compiler generates a separate
function for every distinct combination of argument types it sees, which is why:

- the types are known inside the function, and
- the code must live in a header, like any template, and
- two calls with different types produce two functions in the binary.

A fold expression is pure syntax. `(... + values)` with three arguments is
rewritten to `(values0 + values1) + values2` before anything else happens, which
is why it works on any type with the operator and costs nothing at run time.

| Mechanism | Types | Where the code lives | Added in |
| --- | --- | --- | --- |
| `std::initializer_list<T>` | one, fixed | anywhere | C++11 |
| parameter pack | any mixture | a header | C++11 |
| fold expression | any mixture | a header | C++17 |
| `...` ellipsis | none | anywhere | inherited from C |

## Common mistakes

**Forgetting the braces** when calling an `initializer_list` function.

**Indexing an `initializer_list`.** It has no `operator[]`; iterate it.

**Omitting the outer brackets of a fold.** `std::cout << values, ...` does not
parse as a fold.

**Folding an operator that does not chain,** such as `>`.

**Putting a variadic template in a `.cpp` file.** The definition must be visible
where it is called.

**Passing a `std::string` through `...` to `printf`.** Undefined behaviour; it
wants `c_str()`.

## Practice

```cpp main.cpp
#include <iostream>
#include <string>

template <typename... Ts>
std::string joinAll(const Ts&... parts) {
    std::string result;
    ((result += parts), ...);
    return result;
}

int main() {
    std::cout << joinAll(std::string{"a"}, "b", std::string{"c"}) << '\n';
    std::cout << joinAll() << "|\n";
}
```

<details><summary>A fold that builds a string. What does the empty call give?</summary>

```output
abc
|
```

An empty string, and no error.

A pack may be empty, and a comma fold over nothing expands to nothing at all —
the function returns the `result` it started with. That is why `joinAll()`
compiles and prints a bare separator.

Folds over `+` and `*` also have defined behaviour when empty, giving 0 and 1
respectively, but only in the `(... op values)` form with an initial value. A
fold over `&&` on an empty pack is `true`, and over `||` is `false`, which
occasionally surprises people writing validation helpers.

</details>

```cpp main.cpp
#include <initializer_list>
#include <iostream>

int biggest(std::initializer_list<int> values) {
    int best = *values.begin();
    for (int value : values) {
        if (value > best) {
            best = value;
        }
    }
    return best;
}

int main() {
    std::cout << biggest({3, 9, 2}) << '\n';
    std::cout << "biggest({}) would read *begin() on an empty list\n";
}
```

<details><summary>What happens if the list is empty?</summary>

```output
9
biggest({}) would read *begin() on an empty list
```

Undefined behaviour, which is why the page does not call it.

On an empty `initializer_list`, `begin()` equals `end()` and dereferencing it
reads memory that holds no element. There is no bounds check and no exception.

The fix is to decide what an empty list means. Either throw, return a
`std::optional<int>`, or require at least one argument in the signature:
`int biggest(int first, std::initializer_list<int> rest)`.

The standard library chose the last approach for `std::max` with a list, and
documents that the list must not be empty.

</details>

:::keypoints
- `std::initializer_list<T>` for many arguments of one type; the call needs
  braces.
- A `std::span` or a container is often simpler than either variadic mechanism.
- `typename... Ts` is a parameter pack, and `sizeof...(args)` counts it.
- `(... op pack)` folds an operator across the pack; the brackets are required.
- The C ellipsis carries no type information, which is why `printf` needs a
  format string.
:::
