---
title: "C++: stoi invalid_argument and out_of_range"
description: The two exceptions std::stoi throws, why it accepts "12abc" without complaining, and the three ways to parse a number safely.
kind: error
track: cpp
slug: stoi-invalid-argument
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: std::stoi throws invalid_argument when the text does not start with a number and out_of_range when the number will not fit. It stops at the first non-digit without complaining, so "12abc" quietly parses as 12.
related:
  - vector-out-of-range
  - terminate-called
  - invalid-conversion
faq:
  - question: What is the difference between the two exceptions?
    answer: invalid_argument means no digits were found at all. out_of_range means digits were found and the value is too large for an int.
  - question: Why does "12abc" not throw?
    answer: Because stoi parses as far as it can and stops. Pass a position argument and compare it with the string length to detect trailing rubbish.
  - question: What about atoi?
    answer: It returns 0 for unparseable text and has undefined behaviour on overflow, so a failure is indistinguishable from the text "0". Do not use it.
  - question: What is std::from_chars?
    answer: The C++17 parser that reports failure in a return value rather than by throwing. It is the fastest option and does not allocate or look at the locale.
  - question: Does stoi skip leading whitespace?
    answer: Yes, and it accepts a leading plus or minus. It does not accept a leading decimal point, since it parses integers.
---

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>

int main() {
    std::cout << std::stoi("42") << '\n';

    try {
        std::cout << std::stoi("not a number") << '\n';
    } catch (const std::invalid_argument& e) {
        std::cout << "invalid_argument: " << e.what() << '\n';
    }

    try {
        std::cout << std::stoi("99999999999999999999") << '\n';
    } catch (const std::out_of_range& e) {
        std::cout << "out_of_range: " << e.what() << '\n';
    }
}
```

```output
42
invalid_argument: stoi
out_of_range: stoi
```

Two exceptions, both named after the function and nothing else. The standard
library's messages are terse; the type is the information.

| Input | Result |
| --- | --- |
| `"42"` | 42 |
| `"  42"` | 42, leading whitespace skipped |
| `"-42"` | −42 |
| `"not a number"` | throws `std::invalid_argument` |
| `""` | throws `std::invalid_argument` |
| `"99999999999999999999"` | throws `std::out_of_range` |
| `"12abc"` | **12**, no exception |
| `"3.9"` | **3**, no exception |

## Cause 1 · the text has no digits

```cpp main.cpp
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> inputs{"1", "", "x", " 2 "};

    for (const auto& input : inputs) {
        try {
            std::cout << '[' << input << "] -> " << std::stoi(input) << '\n';
        } catch (const std::invalid_argument&) {
            std::cout << '[' << input << "] -> invalid_argument\n";
        }
    }
}
```

```output
[1] -> 1
[] -> [] -> invalid_argument
[x] -> [x] -> invalid_argument
[ 2 ] -> 2
```

An empty string throws, which is the case that reaches production: a missing
field read from a file or a form.

Note `" 2 "` succeeded. Leading whitespace is skipped and trailing whitespace is
simply where parsing stopped.

## Cause 2 · trailing rubbish, silently accepted

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    std::string input = "12abc";

    std::cout << std::stoi(input) << '\n';

    std::size_t consumed = 0;
    int value = std::stoi(input, &consumed);

    std::cout << "value " << value << ", consumed " << consumed
              << " of " << input.size() << '\n';
    std::cout << "fully parsed: " << (consumed == input.size()) << '\n';
}
```

```output
12
value 12, consumed 2 of 5
fully parsed: 0
```

`"12abc"` parses as 12 and throws nothing. If that is a user's input, you have
just silently accepted a typo.

The second argument is the fix. `stoi` writes the number of characters it
consumed; compare it with the length and you know whether the whole string was a
number.

Without that check, `"3.9"` is 3, `"5 apples"` is 5, and `"1,000"` is 1.

## Cause 3 · the value does not fit

```cpp main.cpp
#include <iostream>
#include <limits>
#include <stdexcept>
#include <string>

int main() {
    std::cout << std::numeric_limits<int>::max() << '\n';
    std::cout << std::stoi("2147483647") << '\n';

    try {
        std::cout << std::stoi("2147483648") << '\n';
    } catch (const std::out_of_range&) {
        std::cout << "2147483648 does not fit in an int\n";
    }

    std::cout << std::stoll("2147483648") << '\n';
}
```

```output
2147483647
2147483647
2147483648 does not fit in an int
2147483648
```

One more than `INT_MAX` throws. `std::stoll` parses into a `long long` and is
what to use for anything that might be large.

## Cause 4 · atoi, which reports nothing

```cpp main.cpp
#include <cstdlib>
#include <iostream>

int main() {
    std::cout << std::atoi("42") << '\n';
    std::cout << std::atoi("not a number") << '\n';
    std::cout << std::atoi("0") << '\n';
    std::cout << "the last two are indistinguishable\n";
}
```

```output
42
0
0
the last two are indistinguishable
```

`atoi` returns 0 for text it cannot parse, which is the same answer it gives for
the string `"0"`. There is no way to tell them apart, and its behaviour on
overflow is undefined.

It exists because C had nothing better. Never write it in C++.

## The safe way

```cpp main.cpp
#include <charconv>
#include <iostream>
#include <optional>
#include <string>
#include <string_view>

std::optional<int> parseInt(std::string_view text) {
    int value = 0;
    const char* begin = text.data();
    const char* end = begin + text.size();

    auto [stopped, error] = std::from_chars(begin, end, value);

    if (error != std::errc{} || stopped != end) {
        return std::nullopt;
    }
    return value;
}

int main() {
    for (std::string_view input : {"42", "12abc", "", "99999999999", "-7"}) {
        auto parsed = parseInt(input);
        std::cout << '[' << input << "] -> ";
        if (parsed) {
            std::cout << *parsed << '\n';
        } else {
            std::cout << "no\n";
        }
    }
}
```

```output
[42] -> 42
[12abc] -> no
[] -> no
[99999999999] -> no
[-7] -> -7
```

`std::from_chars` reports failure in a return value, throws nothing, allocates
nothing and ignores the locale. The `stopped != end` check rejects trailing
rubbish, which `stoi` accepts.

Wrapping it in a function returning `std::optional<int>` gives you one call that
cannot be misread, and `"12abc"` is finally rejected.

| Parser | Failure | Trailing rubbish | Needs |
| --- | --- | --- | --- |
| `std::atoi` | returns 0 | accepted | `<cstdlib>` |
| `std::stoi` | throws | **accepted** | `<string>` |
| `std::stoi` with a position | throws, and you can check | detectable | `<string>` |
| `std::from_chars` | an error code | detectable | `<charconv>`, C++17 |

## How to fix it, in 20 seconds

1. `invalid_argument` means no digits at all — usually an empty or missing
   field.
2. `out_of_range` means too large — use `std::stoll`.
3. If bad input is expected, catch both, or use `std::from_chars`.
4. If the whole string must be a number, check the consumed count. `stoi` alone
   will not tell you.
5. If you are using `atoi`, stop.
