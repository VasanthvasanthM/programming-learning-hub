---
title: C++ lambdas
description: The square brackets are the whole point — what capture by value and by reference each cost, and why auto beats std::function for storing one.
kind: lesson
track: cpp
block: D · Functions
order: 28
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A lambda is a function written where it is used. The square brackets list what it captures from the surrounding scope — by value with [x] or by reference with [&x] — and everything else behaves like an ordinary function.
faq:
  - question: What do the square brackets do?
    answer: They list the variables the lambda captures from the enclosing scope. An empty pair captures nothing, which makes the lambda convertible to a plain function pointer.
  - question: Should I capture by value or by reference?
    answer: By value unless the lambda must see later changes or the object is expensive to copy. By reference is only safe while the captured object is still alive.
  - question: Why can I not change a captured copy?
    answer: Because the call operator is const by default. Add mutable after the parameter list if the lambda needs to modify its own copy.
  - question: Should I store a lambda in a std::function?
    answer: Only when you need one variable to hold different callables. std::function costs an indirect call and often an allocation, while auto keeps the exact type.
  - question: Can a lambda call itself?
    answer: Not by its own name, because the variable does not exist yet inside the body. Use a named function, or pass the lambda to itself as a parameter.
---

A lambda is a function written where it is used.

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{5, 1, 4, 2};

    std::sort(values.begin(), values.end(),
              [](int a, int b) { return a > b; });

    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';

    auto isEven = [](int n) { return n % 2 == 0; };
    std::cout << isEven(4) << ' ' << isEven(5) << '\n';

    auto found = std::find_if(values.begin(), values.end(), isEven);
    std::cout << *found << '\n';
}
```

```output
5 4 2 1 
1 0
4
```

`[](int a, int b) { return a > b; }` is a complete function: no name, no return
type written, body in braces.

That is what the algorithms are designed around. Before lambdas you had to
define a comparison struct somewhere else in the file, which is why older C++
looks the way it does.

## Capturing

```cpp main.cpp
#include <iostream>

int main() {
    int limit = 10;

    auto byValue = [limit](int n) { return n > limit; };
    auto byReference = [&limit](int n) { return n > limit; };

    std::cout << byValue(11) << ' ' << byReference(11) << '\n';

    limit = 100;

    std::cout << byValue(11) << ' ' << byReference(11) << '\n';
}
```

```output
1 1
1 0
```

Both lambdas asked the same question and gave different answers after `limit`
changed.

`[limit]` copied the value when the lambda was **created**, so it still compares
against 10. `[&limit]` refers to the variable itself and sees 100.

| Capture | Meaning |
| --- | --- |
| `[x]` | a copy of `x`, taken now |
| `[&x]` | a reference to `x` |
| `[=]` | a copy of everything the body uses |
| `[&]` | a reference to everything the body uses |
| `[x = expr]` | a new member initialised from `expr` |
| `[]` | nothing |

Prefer naming what you capture. `[=]` and `[&]` save typing and hide exactly the
thing a reader needs to know.

:::warning
A reference capture is only valid while the captured object is alive. A lambda
stored in a container or returned from a function, capturing a local by
reference, dangles the moment that function returns — and nothing warns. Capture
by value when the lambda outlives the scope.
:::

## mutable

```cpp main.cpp
#include <iostream>

int main() {
    int count = 0;

    auto counter = [count]() mutable {
        ++count;
        return count;
    };

    std::cout << counter() << '\n';
    std::cout << counter() << '\n';
    std::cout << counter() << '\n';
    std::cout << "the outer count is still " << count << '\n';
}
```

```output
1
2
3
the outer count is still 0
```

Without `mutable`, `++count` does not compile: a lambda's call operator is
`const` by default, so its captured copies are read-only.

With it, the lambda keeps its own copy between calls — the three calls printed
different numbers — and the original variable is untouched.

The counter survives between calls because it is a member of the lambda object,
not a local inside the body. `counter` is a real object with state, which is the
thing that separates a lambda from a plain function.

Each call is on its own line because two calls to it in one `<<` chain would run
in an unspecified order.

## The type of a lambda

```cpp main.cpp
#include <functional>
#include <iostream>

int apply(const std::function<int(int)>& f, int value) {
    return f(value);
}

template <typename F>
int applyFast(F f, int value) {
    return f(value);
}

int main() {
    auto doubled = [](int n) { return n * 2; };

    std::cout << apply(doubled, 21) << '\n';
    std::cout << applyFast(doubled, 21) << '\n';

    std::function<int(int)> stored = doubled;
    std::cout << stored(5) << '\n';

    int (*plain)(int) = [](int n) { return n + 1; };
    std::cout << plain(5) << '\n';
}
```

```output
42
42
10
6
```

Every lambda has its own unique, unnameable type, which is why `auto` is the
normal way to hold one.

`std::function<int(int)>` is a box that can hold any callable with that
signature. It is the right tool when one variable must hold different things at
different times, and it costs an indirect call and often a heap allocation.

The template version takes the lambda by its real type and inlines it. That is
how the standard algorithms do it, and why a lambda passed to `std::sort` is as
fast as hand-written code.

The last line works because a lambda that captures **nothing** converts to a
plain function pointer. Add any capture and it no longer does.
## Generic lambdas

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    auto show = [](const auto& value) { std::cout << value << '\n'; };

    show(42);
    show(3.5);
    show(std::string{"text"});

    auto addUp = [](auto a, auto b) { return a + b; };
    std::cout << addUp(1, 2) << ' ' << addUp(1.5, 2.25) << '\n';
    std::cout << addUp(std::string{"a"}, "b") << '\n';
}
```

```output
42
3.5
text
3 3.75
ab
```

`auto` as a parameter type makes the lambda a template. One lambda, every type
that supports the body.

This is C++14 and is now the ordinary way to write a small helper that does not
care about types.

## Capturing a computed value

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    std::string prefix = "item";

    auto label = [tag = prefix + ": "](int n) { return tag + std::to_string(n); };

    prefix = "changed";

    std::cout << label(1) << '\n';
    std::cout << label(2) << '\n';
    std::cout << prefix << '\n';
}
```

```output
item: 1
item: 2
changed
```

`[tag = prefix + ": "]` creates a new member from an expression. The work
happens once, when the lambda is created, not on every call.

This is also how you move something into a lambda: `[data = std::move(values)]`
takes ownership rather than copying, which matters for anything large.

## A lambda to initialise a const

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    int code = 2;

    const std::string name = [code] {
        if (code == 1) return "one";
        if (code == 2) return "two";
        return "unknown";
    }();

    std::cout << name << '\n';
}
```

```output
two
```

Note the `()` at the end: the lambda is created and called immediately.

That pattern exists for one reason — it lets a variable be `const` even though
working out its value takes several statements. The alternative is a
non-`const` variable assigned in an `if`, which loses the guarantee that nothing
changes it later.

## Why it works

A lambda is a compiler-generated struct. The captures become its members, and the
body becomes its `operator()`:

```cpp main.cpp
#include <iostream>

struct Written_by_hand {
    int limit;
    bool operator()(int n) const { return n > limit; }
};

int main() {
    int limit = 10;

    auto asLambda = [limit](int n) { return n > limit; };
    Written_by_hand byHand{limit};

    std::cout << asLambda(11) << ' ' << byHand(11) << '\n';
    std::cout << sizeof(asLambda) << ' ' << sizeof(byHand) << '\n';
}
```

```output
1 1
4 4
```

The same size and the same behaviour, because they are the same thing. The
compiler writes that struct for you.

Everything else follows from it:

| Lambda feature | What it really is |
| --- | --- |
| `[x]` | a member initialised by copy |
| `[&x]` | a member holding a reference |
| `mutable` | dropping `const` from `operator()` |
| `auto` parameters | a template `operator()` |
| no captures | an empty struct, convertible to a function pointer |
| each lambda a unique type | each is a separate generated struct |

`std::function` is the other side of that coin: since every lambda is a
different type, holding two of them in one variable needs a box that hides the
type, and hiding it costs an indirect call.

## Common mistakes

**`[&]` on a lambda that outlives the scope.** The references dangle.

**Modifying a captured copy without `mutable`.** The call operator is `const`.

**`std::function` where `auto` would do.** An allocation and an indirect call
for nothing.

**Expecting a capturing lambda to convert to a function pointer.** Only
capture-less ones do.

**Capturing `this` and outliving the object.** The same dangling problem, harder
to see.

**Calling a lambda recursively by name.** The variable is not in scope inside
its own body.

## Practice

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3, 4, 5};
    int total = 0;

    std::for_each(values.begin(), values.end(),
                  [total](int n) mutable { total += n; });
    std::cout << "after a by-value capture: " << total << '\n';

    std::for_each(values.begin(), values.end(),
                  [&total](int n) { total += n; });
    std::cout << "after a by-reference capture: " << total << '\n';
}
```

<details><summary>Two lambdas that look like they do the same thing.</summary>

```output
after a by-value capture: 0
after a by-reference capture: 15
```

The first added everything up inside its own copy and threw the result away. The
`mutable` keyword let it modify that copy, which is why it compiled, and the
copy died with the lambda.

The second captured by reference, so `total` really is the caller's variable.

This is the single most common lambda bug: `mutable` makes the error compile.
If you want a result out of a lambda, either capture by reference or return the
value — `std::accumulate(values.begin(), values.end(), 0)` is the right answer
for this particular loop.

</details>

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{1, 2, 3};

    auto printSize = [&values] { std::cout << values.size() << '\n'; };

    printSize();
    values.push_back(4);
    printSize();

    auto printSizeCopy = [values] { std::cout << values.size() << '\n'; };
    values.push_back(5);
    printSizeCopy();
    printSize();
}
```

<details><summary>One lambda captures the vector by reference, the other by value.</summary>

```output
3
4
4
5
```

The reference capture tracks the vector: 3, then 4, then 5 at the end.

The copy was taken when `printSizeCopy` was created, at which point the vector
held four elements — so it prints 4 even after the fifth is added.

Two things are worth taking from this. A by-value capture of a container is a
**full copy**, which is cheap here and would not be for a million elements. And a
by-reference capture stays correct only while the vector is alive, which is the
whole reason the choice exists.

</details>

:::keypoints
- A lambda is a generated struct: captures are members, the body is
  `operator()`.
- `[x]` copies at creation; `[&x]` tracks the variable and must not outlive it.
- `mutable` lets a lambda change its own copies, which is rarely what you want.
- Hold a lambda in `auto`; use `std::function` only when the type must vary.
- A capture-less lambda converts to a function pointer; a capturing one does
  not.
:::
