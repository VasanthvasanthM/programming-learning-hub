---
title: "C++: no matching function for call to ..."
description: How to read the candidate list, why an exact match beats a conversion, and the const that makes a perfectly good function invisible.
kind: error
track: cpp
slug: no-matching-function
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: A function with that name exists and none of them accepts these arguments. Read the candidate list under the error — GCC prints why each one was rejected, and the reason is usually a const, a reference, or an argument count.
related:
  - invalid-conversion
  - passing-const-discards-qualifiers
  - not-declared-in-this-scope
faq:
  - question: How do I read the candidate list?
    answer: Each "candidate:" line is a function GCC considered, followed by the reason it did not fit. Match the reason against your call rather than re-reading the function.
  - question: Why is my const object rejected?
    answer: Because a const object can only be passed to a const reference or by value. A function taking T& cannot accept it, and that is the commonest cause of this error.
  - question: What does "cannot bind non-const lvalue reference to an rvalue" mean?
    answer: You passed a temporary to a T& parameter. A temporary has nowhere to live after the call, so C++ refuses. Take const T& instead.
  - question: Why does it list a constructor when I called a function?
    answer: Because building the argument needs a conversion, and the conversion is a constructor. The failure is in making the argument, not in finding the function.
  - question: Is this the same as "ambiguous"?
    answer: No. Ambiguous means two candidates fit equally well. This means none fits at all.
---

```cpp main.cpp
#include <iostream>
#include <string>

void show(const std::string& text) {
    std::cout << text << '\n';
}

int main() {
    show("a literal");
    show(42);
}
```

```output
main.cpp: In function 'int main()':
main.cpp:10:10: error: invalid initialization of reference of type 'const std::string&' {aka 'const std::__cxx11::basic_string<char>&'} from expression of type 'int'
   10 |     show(42);
      |          ^~
main.cpp:4:30: note: in passing argument 1 of 'void show(const std::string&)'
    4 | void show(const std::string& text) {
      |           ~~~~~~~~~~~~~~~~~~~^~~~
```

One function, one argument that cannot become a `std::string`.

With a single candidate GCC reports the conversion directly. With several, you
get the candidate list — and that list is the useful part.

## Cause 1 · a const object to a non-const reference

```cpp main.cpp
#include <iostream>
#include <vector>

void modify(std::vector<int>& values) {
    values.push_back(1);
}

int main() {
    const std::vector<int> frozen{1, 2};
    modify(frozen);
}
```

```output
main.cpp: In function 'int main()':
main.cpp:10:12: error: binding reference of type 'std::vector<int>&' to 'const std::vector<int>' discards qualifiers
   10 |     modify(frozen);
      |            ^~~~~~
main.cpp:4:31: note: initializing argument 1 of 'void modify(std::vector<int>&)'
    4 | void modify(std::vector<int>& values) {
      |             ~~~~~~~~~~~~~~~~~~^~~~~~
```

`modify` promises to change its argument and `frozen` promises not to change.
One of the two has to give.

If the function really does modify, the caller's object cannot be `const`. If it
does not, the parameter should be `const std::vector<int>&` — and the compiler is
telling you which of your two statements is wrong.

## Cause 2 · a temporary to a non-const reference

```cpp main.cpp
#include <iostream>
#include <string>

void takesReference(std::string& text) {
    text += "!";
}

void takesConstReference(const std::string& text) {
    std::cout << text << '\n';
}

int main() {
    takesConstReference(std::string{"a temporary"});
    takesReference(std::string{"a temporary"});
}
```

```output
main.cpp: In function 'int main()':
main.cpp:14:25: error: cannot bind non-const lvalue reference of type 'std::string&' {aka 'std::__cxx11::basic_string<char>&'} to an rvalue of type 'std::string' {aka 'std::__cxx11::basic_string<char>'}
   14 |     takesReference(std::string{"a temporary"});
      |                         ^~~~~~~~~~~~~~~~~~~~~
main.cpp:4:34: note: initializing argument 1 of 'void takesReference(std::string&)'
    4 | void takesReference(std::string& text) {
      |                     ~~~~~~~~~~~~~^~~~
```

`std::string{"a temporary"}` is a temporary, and a temporary cannot bind to a
plain `T&`.

The rule exists to stop you modifying something that is about to disappear. A
`const T&` may bind to a temporary — and extends its life to the end of the
call — which is why the first line compiled.

## Cause 3 · the wrong number of arguments

```cpp main.cpp
#include <iostream>

int addUp(int a, int b) {
    return a + b;
}

int addUp(int a, int b, int c) {
    return a + b + c;
}

int main() {
    std::cout << addUp(1, 2) << '\n';
    std::cout << addUp(1, 2, 3) << '\n';
    std::cout << addUp(1) << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:14:23: error: no matching function for call to 'addUp(int)'
   14 |     std::cout << addUp(1) << '\n';
      |                  ~~~~~^~~
  • there are 2 candidates
    • candidate 1: 'int addUp(int, int)'
      main.cpp:3:5:
          3 | int addUp(int a, int b) {
            |     ^~~~~
      • candidate expects 2 arguments, 1 provided
    • candidate 2: 'int addUp(int, int, int)'
      main.cpp:7:5:
          7 | int addUp(int a, int b, int c) {
            |     ^~~~~
      • candidate expects 3 arguments, 1 provided
```

This is the candidate list, and it does the work for you: two candidates, each
with the reason it was rejected.

Read the reasons, not the functions. `expects 2 arguments, 1 provided` is the
whole diagnosis.

## Cause 4 · calling a non-const member on a const object

```cpp main.cpp
#include <iostream>

class Counter {
public:
    int get() { return value_; }
    int getConst() const { return value_; }

private:
    int value_ = 7;
};

int main() {
    const Counter frozen;
    std::cout << frozen.getConst() << '\n';
    std::cout << frozen.get() << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:15:28: error: passing 'const Counter' as 'this' argument discards qualifiers [-fpermissive]
   15 |     std::cout << frozen.get() << '\n';
      |                  ~~~~~~~~~~^~
main.cpp:5:9: note:   in call to 'int Counter::get()'
    5 |     int get() { return value_; }
      |         ^~~
```

`get()` reads a field and changes nothing, and it is still unavailable on a
`const` object — because it did not say `const`.

The fix is one word on the member function, not a cast at the call site. Mark
every member function that only reads as `const` and this error disappears from
your codebase.

## How to fix it, in 20 seconds

1. Count the arguments against each candidate.
2. Look for `discards qualifiers` — a `const` object to a non-`const` parameter,
   or a missing `const` on a member function.
3. Look for `cannot bind non-const lvalue reference` — a temporary to a `T&`;
   change it to `const T&`.
4. Look for `could not convert` — the argument type is simply wrong.
5. If a constructor appears among the candidates, the failure is in building the
   argument.
