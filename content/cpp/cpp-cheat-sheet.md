---
title: C++ cheat sheet
description: The C++ syntax you look up most often — types, strings, containers, loops, classes, smart pointers and files — on one page, with output you can check.
kind: reference
track: cpp
slug: cpp-cheat-sheet
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: One page of the C++ you look up most often. Every block here was compiled and run with GCC 16 at -std=c++20, so the output below each one is what it really prints rather than what it ought to.
faq:
  - question: Is this everything in C++?
    answer: No, deliberately. It is the subset you reach for weekly. Anything you use once a year is better looked up in cppreference than half-remembered from a sheet.
  - question: Why does the sheet show output as well as code?
    answer: Because a sheet that shows only the call makes you guess the result. Seeing both means you can check your memory rather than trusting it.
  - question: Which standard is this?
    answer: C++20, which is what most projects starting today use. Anything newer than C++17 is marked where it appears.
  - question: Why are some sizes different on my machine?
    answer: Because int, long and pointer sizes are implementation-defined. These figures are from 64-bit Windows, where long is 4 bytes — on 64-bit Linux it is 8.
  - question: Can I print this?
    answer: Yes — the page has a print stylesheet, so the code blocks keep their line breaks and nothing is cut off at the right margin.
---

Every block below was compiled with `g++ -std=c++20` and run. The output is what
it printed.

## Types and variables

```cpp main.cpp
#include <cstdint>
#include <iostream>

int main() {
    int count = 42;
    double ratio = 1.5;
    bool ready = true;
    char letter = 'A';
    auto deduced = 7;

    const int limit = 100;
    constexpr int compileTime = 10;

    std::int32_t exactly32 = 1;
    std::int64_t exactly64 = 2;
    std::size_t size = 3;

    std::cout << count << ' ' << ratio << ' ' << ready << ' ' << letter << '\n';
    std::cout << deduced << ' ' << limit << ' ' << compileTime << '\n';
    std::cout << sizeof(int) << ' ' << sizeof(long) << ' ' << sizeof(long long) << '\n';
    std::cout << sizeof(exactly32) << ' ' << sizeof(exactly64) << ' ' << sizeof(size) << '\n';
    std::cout << sizeof(void*) << '\n';
}
```

```output
42 1.5 1 A
7 100 10
4 4 8
4 8 8
8
```

`long` is 4 bytes here and 8 on 64-bit Linux. Use `std::int64_t` when the width
matters.

## Converting

```cpp main.cpp
#include <charconv>
#include <iostream>
#include <string>

int main() {
    int fromText = std::stoi("42");
    double fromTextDouble = std::stod("1.5");
    std::string fromNumber = std::to_string(42);

    int truncated = static_cast<int>(3.9);
    double widened = static_cast<double>(7) / 2;

    std::cout << fromText << ' ' << fromTextDouble << ' ' << fromNumber << '\n';
    std::cout << truncated << ' ' << widened << '\n';
    std::cout << 7 / 2 << ' ' << 7 % 2 << ' ' << 7.0 / 2 << '\n';

    int parsed = 0;
    std::string input = "123";
    auto result = std::from_chars(input.data(), input.data() + input.size(), parsed);
    std::cout << parsed << ' ' << (result.ec == std::errc{}) << '\n';
}
```

```output
42 1.5 42
3 3.5
3 1 3.5
123 1
```

`7 / 2` is integer division. One side must be a `double` to get 3.5.

## Strings

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    std::string text = "Order 1041 shipped";

    std::cout << text.size() << ' ' << text.empty() << '\n';
    std::cout << text.substr(6, 4) << '\n';
    std::cout << text.find("1041") << '\n';
    std::cout << (text.find("cancelled") == std::string::npos) << '\n';
    std::cout << text.starts_with("Order") << ' ' << text.ends_with("shipped") << '\n';

    text += " today";
    text[0] = 'o';
    std::cout << text << '\n';

    std::string a = "ana";
    std::cout << (a == "ana") << ' ' << (a < "bo") << '\n';

    std::cout << std::string(5, '-') << '\n';
}
```

```output
18 0
1041
6
1
1 1
order 1041 shipped today
1 1
-----
```

`substr(start, length)` takes a **length**, not an end position. `find` returns
`npos`, never −1.

## Formatting

```cpp main.cpp
#include <iomanip>
#include <iostream>
#include <sstream>

int main() {
    double value = 3.14159;

    std::cout << std::fixed << std::setprecision(2) << value << '\n';
    std::cout << std::defaultfloat;

    std::cout << std::setw(8) << 42 << '|' << '\n';
    std::cout << std::left << std::setw(8) << 42 << '|' << '\n';
    std::cout << std::right;

    std::cout << std::boolalpha << true << ' ' << false << '\n';
    std::cout << std::noboolalpha;

    std::cout << std::hex << 255 << ' ' << std::oct << 8 << ' ' << std::dec << 255 << '\n';

    std::ostringstream out;
    out << "built " << 42 << " in a stream";
    std::cout << out.str() << '\n';
}
```

```output
3.14
      42|
42      |
true false
ff 10 255
built 42 in a stream
```

The manipulators are **sticky** — `std::hex` stays until you set `std::dec`.

## Control flow

```cpp main.cpp
#include <iostream>
#include <optional>

int main() {
    int value = 7;

    if (value > 5) {
        std::cout << "greater\n";
    } else if (value == 5) {
        std::cout << "equal\n";
    } else {
        std::cout << "less\n";
    }

    std::cout << (value > 5 ? "ternary yes" : "ternary no") << '\n';

    switch (value) {
        case 7: {
            std::cout << "seven\n";
            break;
        }
        default:
            std::cout << "something else\n";
            break;
    }

    if (int doubled = value * 2; doubled > 10) {
        std::cout << "if with an initialiser: " << doubled << '\n';
    }

    std::optional<int> maybe = 3;
    if (auto found = maybe) {
        std::cout << "optional held " << *found << '\n';
    }
}
```

```output
greater
ternary yes
seven
if with an initialiser: 14
optional held 3
```

Brace every `case` — a declaration in an unbraced one does not compile.

## Loops

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{10, 20, 30};

    for (int i = 0; i < 3; ++i) {
        std::cout << i << ' ';
    }
    std::cout << '\n';

    for (int value : values) {
        std::cout << value << ' ';
    }
    std::cout << '\n';

    for (auto& value : values) {
        value *= 2;
    }
    std::cout << values[0] << '\n';

    int countdown = 3;
    while (countdown > 0) {
        std::cout << countdown-- << ' ';
    }
    std::cout << '\n';

    int attempts = 0;
    do {
        ++attempts;
    } while (attempts < 3);
    std::cout << attempts << '\n';

    for (int i = 0; i < 5; ++i) {
        if (i == 1) continue;
        if (i == 3) break;
        std::cout << i << ' ';
    }
    std::cout << '\n';
}
```

```output
0 1 2 
10 20 30 
20
3 2 1 
3
0 2 
```

`const auto&` to read, `auto&` to modify, plain `auto` copies.

## Containers

```cpp main.cpp
#include <iostream>
#include <map>
#include <set>
#include <string>
#include <unordered_map>
#include <vector>

int main() {
    std::vector<int> values{3, 1, 2};
    values.push_back(4);
    std::cout << values.size() << ' ' << values[0] << ' ' << values.back() << '\n';

    std::map<std::string, int> sorted{{"b", 2}, {"a", 1}};
    sorted["c"] = 3;
    std::cout << sorted.size() << ' ' << sorted.at("a") << ' ' << sorted.contains("z") << '\n';

    std::unordered_map<std::string, int> hashed{{"x", 1}};
    std::cout << hashed.size() << ' ' << hashed.contains("x") << '\n';

    std::set<int> unique{3, 1, 3, 2};
    std::cout << unique.size() << ' ' << *unique.begin() << '\n';

    for (const auto& [key, number] : sorted) {
        std::cout << key << '=' << number << ' ';
    }
    std::cout << '\n';
}
```

```output
4 3 4
3 1 0
1 1
3 1
a=1 b=2 c=3 
```

`map[key]` **inserts** when the key is missing. Use `at` or `find` to read.
`std::unordered_map` has no iteration order to rely on.

## Algorithms

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> values{5, 3, 9, 1, 7};

    std::sort(values.begin(), values.end());
    for (int value : values) std::cout << value << ' ';
    std::cout << '\n';

    std::sort(values.begin(), values.end(), std::greater<int>());
    std::cout << values.front() << '\n';

    std::cout << std::accumulate(values.begin(), values.end(), 0) << '\n';
    std::cout << *std::max_element(values.begin(), values.end()) << '\n';
    std::cout << std::count(values.begin(), values.end(), 9) << '\n';

    auto found = std::find(values.begin(), values.end(), 3);
    std::cout << (found != values.end()) << '\n';

    std::cout << std::any_of(values.begin(), values.end(),
                             [](int n) { return n > 8; }) << '\n';

    std::erase_if(values, [](int n) { return n % 2 == 0; });
    std::cout << values.size() << '\n';

    std::vector<int> counted(5);
    std::iota(counted.begin(), counted.end(), 1);
    std::cout << counted.back() << '\n';
}
```

```output
1 3 5 7 9 
9
25
9
1
1
1
5
5
```

Every algorithm takes a **pair of iterators**, which is why they work on part of
any container.

## Functions

```cpp main.cpp
#include <iostream>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

int addUp(int a, int b = 10) {
    return a + b;
}

void modifies(std::vector<int>& values) {
    values.push_back(1);
}

void reads(std::string_view text) {
    std::cout << text.size() << '\n';
}

std::optional<int> parse(std::string_view text) {
    if (text == "42") {
        return 42;
    }
    return std::nullopt;
}

template <typename T>
T doubled(T value) {
    return value + value;
}

int main() {
    std::cout << addUp(1) << ' ' << addUp(1, 2) << '\n';

    std::vector<int> values;
    modifies(values);
    std::cout << values.size() << '\n';

    reads("a literal");

    std::cout << parse("42").value_or(-1) << ' ' << parse("x").value_or(-1) << '\n';
    std::cout << doubled(21) << ' ' << doubled(std::string{"ab"}) << '\n';

    auto isEven = [](int n) { return n % 2 == 0; };
    std::cout << isEven(4) << '\n';
}
```

```output
11 3
1
9
42 -1
42 abab
1
```

Default arguments go in the declaration, and must be the trailing ones.

## Classes

```cpp main.cpp
#include <compare>
#include <iostream>
#include <string>

struct Point {
    int x = 0;
    int y = 0;

    bool operator==(const Point&) const = default;
    auto operator<=>(const Point&) const = default;
};

std::ostream& operator<<(std::ostream& out, const Point& p) {
    return out << '(' << p.x << ", " << p.y << ')';
}

class Account {
public:
    explicit Account(std::string owner, int opening = 0)
        : owner_{std::move(owner)}, balance_{opening} {}

    int balance() const { return balance_; }

    void deposit(int amount) {
        if (amount > 0) {
            balance_ += amount;
        }
    }

private:
    std::string owner_;
    int balance_ = 0;
};

int main() {
    Point a{1, 2};
    Point b{1, 2};
    std::cout << a << ' ' << (a == b) << ' ' << (a < Point{2, 0}) << '\n';

    Account account{"ana", 100};
    account.deposit(50);
    std::cout << account.balance() << '\n';

    const Account frozen{"bo"};
    std::cout << frozen.balance() << '\n';
}
```

```output
(1, 2) 1 1
150
0
```

`= default` on `==` and `<=>` generates all six comparisons. Mark every reading
member function `const`.

## Inheritance

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>
#include <vector>

class Shape {
public:
    virtual ~Shape() = default;
    virtual double area() const = 0;
    virtual std::string name() const = 0;
};

class Rectangle : public Shape {
public:
    Rectangle(double w, double h) : width_{w}, height_{h} {}
    double area() const override { return width_ * height_; }
    std::string name() const override { return "rectangle"; }

private:
    double width_;
    double height_;
};

int main() {
    std::vector<std::unique_ptr<Shape>> shapes;
    shapes.push_back(std::make_unique<Rectangle>(3, 4));

    for (const auto& shape : shapes) {
        std::cout << shape->name() << ' ' << shape->area() << '\n';
    }
}
```

```output
rectangle 12
```

A base class you delete through needs a `virtual` destructor. Always write
`override`.

## Smart pointers

```cpp main.cpp
#include <iostream>
#include <memory>
#include <string>

struct Node {
    std::string name = "node";
};

int main() {
    auto owned = std::make_unique<Node>();
    std::cout << owned->name << ' ' << (owned != nullptr) << '\n';

    auto moved = std::move(owned);
    std::cout << (owned == nullptr) << ' ' << moved->name << '\n';

    auto shared = std::make_shared<Node>();
    auto second = shared;
    std::cout << shared.use_count() << '\n';

    std::weak_ptr<Node> weak = shared;
    std::cout << (weak.lock() != nullptr) << '\n';

    std::cout << sizeof(moved) << ' ' << sizeof(shared) << '\n';
}
```

```output
node 1
1 node
2
1
8 16
```

`unique_ptr` is one pointer and cannot be copied. `shared_ptr` is two and keeps
an atomic count.

## Exceptions

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <vector>

int main() {
    std::vector<int> values{1, 2};

    try {
        std::cout << values.at(7) << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << "out_of_range caught\n";
    } catch (const std::exception& e) {
        std::cout << "something else\n";
    }

    try {
        throw std::runtime_error{"with a message"};
    } catch (const std::exception& e) {
        std::cout << e.what() << '\n';
    }

    std::cout << "execution continues\n";
}
```

```output
out_of_range caught
with a message
execution continues
```

Catch by `const` reference. Specific handlers first — the first match wins.

## Files

```cpp main.cpp
#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>

int main() {
    {
        std::ofstream out{"notes.txt"};
        out << "first line\nsecond line\n";
    }

    {
        std::ifstream in{"notes.txt"};
        if (!in) {
            std::cout << "could not open\n";
            return 1;
        }

        std::string line;
        while (std::getline(in, line)) {
            std::cout << "read: " << line << '\n';
        }
    }

    {
        std::ifstream again{"notes.txt"};
        std::ostringstream buffer;
        buffer << again.rdbuf();
        std::cout << buffer.str().size() << " characters\n";
    }

    std::cout << std::filesystem::exists("notes.txt") << '\n';
    std::filesystem::remove("notes.txt");
    std::cout << std::filesystem::exists("notes.txt") << '\n';
}
```

```output
read: first line
read: second line
23 characters
1
0
```

Always test `if (!file)` — a missing file reads as empty with no error.

## Input

```cpp main.cpp
#include <iostream>
#include <limits>
#include <sstream>
#include <string>

int main() {
    std::istringstream input{"42\nana smith\n7 8\n"};

    int number = 0;
    input >> number;
    input.ignore(std::numeric_limits<std::streamsize>::max(), '\n');

    std::string line;
    std::getline(input, line);

    int a = 0;
    int b = 0;
    input >> a >> b;

    std::cout << number << '\n';
    std::cout << line << '\n';
    std::cout << a + b << '\n';
}
```

```output
42
ana smith
15
```

After `>>`, the newline is still in the buffer — `ignore` it before a
`getline`, or the next line comes back empty. The same applies to `std::cin`.

## Threads

```cpp main.cpp
#include <future>
#include <iostream>
#include <thread>
#include <vector>

int main() {
    auto task = std::async(std::launch::async, [] { return 42; });
    std::cout << task.get() << '\n';

    std::vector<int> results(3, 0);
    {
        std::vector<std::jthread> threads;
        for (std::size_t i = 0; i < results.size(); ++i) {
            threads.emplace_back([&results, i] {
                results[i] = static_cast<int>(i) * 10;
            });
        }
    }

    for (int value : results) std::cout << value << ' ';
    std::cout << '\n';
    std::cout << (std::thread::hardware_concurrency() > 0) << '\n';
}
```

```output
42
0 10 20 
1
```

Each thread writes to its own slot, so no mutex is needed. `std::jthread` joins
in its destructor.

## The commands

```text
g++ -std=c++20 -Wall -Wextra -o app main.cpp        compile one file
g++ -std=c++20 -Wall -Wextra -o app *.cpp           compile several
g++ -std=c++20 -g -O0 -o app main.cpp               debug build
g++ -std=c++20 -O2 -DNDEBUG -o app main.cpp         release build
g++ -std=c++20 -static -o app main.cpp              no runtime DLLs needed
g++ -std=c++20 -I include -L lib -lfmt -o app *.cpp a library
g++ -std=c++20 -E main.cpp | wc -l                  size of the translation unit
g++ -std=c++20 -fsyntax-only main.cpp               check without building
cmake -S . -B build && cmake --build build          a CMake project
```

| Flag | Does |
| --- | --- |
| `-std=c++20` | the language standard — always set it |
| `-Wall -Wextra` | the warnings worth having |
| `-Wshadow` | an inner name hiding an outer one; not in `-Wall` |
| `-g` | debug symbols |
| `-O2` | optimise |
| `-DNDEBUG` | remove every `assert` |
| `-static` | link the runtime in |
| `-I`, `-L`, `-l` | headers, library directories, libraries |

## The things most often got wrong

| | Right |
| --- | --- |
| `substr(begin, end)` | `substr(start, length)` |
| `find(...) >= 0` | `find(...) != std::string::npos` |
| `map[key]` to read | `map.at(key)` or `map.find(key)` |
| `v[i]` while debugging | `v.at(i)` |
| `for (auto x : container)` | `const auto&` to read, `auto&` to modify |
| a pointer held across `push_back` | index into the vector |
| `std::endl` in a loop | `'\n'` |
| `using namespace std;` in a header | qualify, or `using std::sort;` |
| `new` and `delete` | `std::vector`, `std::unique_ptr` |
| a base class without a `virtual` destructor | add one |
| `int` for a container index | `std::size_t`, or a range-based for |
| `long` assumed to be 64-bit | `std::int64_t` |
