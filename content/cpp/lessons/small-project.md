---
title: Build a small C++ project end to end
description: A word-frequency tool in four files, with the header split, the error handling, the tests and the build commands a real project would have.
kind: lesson
track: cpp
block: G · Real code
order: 45
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Split the work into a header of declarations, a source file of definitions, and a main that only handles input and output. Everything here is one g++ command and uses nothing outside the standard library.
faq:
  - question: Why split a small program into files at all?
    answer: So the logic can be tested without the input and output. A function that takes a string and returns counts is testable; the same code inside main is not.
  - question: Where should the error handling go?
    answer: At the boundary. Functions report failure in their return type or by throwing; main catches it, prints something useful and returns a non-zero status.
  - question: What should main return?
    answer: Zero for success and non-zero for failure. Shell scripts and CI depend on it, and it is the only thing most callers of your program will look at.
  - question: Do I need a test framework?
    answer: Not to start. A function that returns a value, a few comparisons and an assert will catch most mistakes. Add a framework when the assertions outgrow it.
  - question: How do I read command-line arguments?
    answer: From the argc and argv parameters of main. Convert them to std::string as soon as possible, and check the count before indexing.
---

One tool, four files: count the words in a text file and print the commonest.

```text
wordcount/
  include/counter.h          declarations
  src/counter.cpp            the logic
  src/main.cpp               input, output, exit status
  tests/test_counter.cpp     the checks
```

```text
g++ -std=c++20 -Wall -Wextra -I include -o wordcount src/main.cpp src/counter.cpp
g++ -std=c++20 -Wall -Wextra -I include -o tests tests/test_counter.cpp src/counter.cpp
```

Two commands, nothing installed. The whole lesson builds with those.

## The interface

```cpp main.cpp
#include <iostream>
#include "counter.h"

int main() {
    auto counts = countWords("the cat the mat THE end");

    std::cout << counts.size() << " distinct words\n";
    std::cout << counts.at("the") << '\n';

    for (const auto& [word, count] : counts) {
        std::cout << word << '=' << count << ' ';
    }
    std::cout << '\n';
}

// === file: counter.h ===
#pragma once

#include <map>
#include <string>
#include <utility>
#include <vector>

using WordCounts = std::map<std::string, int>;

WordCounts countWords(const std::string& text);

std::vector<std::pair<std::string, int>> topWords(const WordCounts& counts,
                                                  std::size_t limit);

// === file: counter.cpp ===
#include "counter.h"

#include <algorithm>
#include <cctype>
#include <sstream>

namespace {

std::string lowered(const std::string& word) {
    std::string result;
    result.reserve(word.size());
    for (unsigned char character : word) {
        if (std::isalpha(character) != 0) {
            result += static_cast<char>(std::tolower(character));
        }
    }
    return result;
}

}

WordCounts countWords(const std::string& text) {
    WordCounts counts;
    std::istringstream stream{text};
    std::string word;

    while (stream >> word) {
        std::string cleaned = lowered(word);
        if (!cleaned.empty()) {
            ++counts[cleaned];
        }
    }

    return counts;
}

std::vector<std::pair<std::string, int>> topWords(const WordCounts& counts,
                                                  std::size_t limit) {
    std::vector<std::pair<std::string, int>> ordered{counts.begin(), counts.end()};

    std::sort(ordered.begin(), ordered.end(), [](const auto& a, const auto& b) {
        if (a.second != b.second) {
            return a.second > b.second;
        }
        return a.first < b.first;
    });

    if (ordered.size() > limit) {
        ordered.resize(limit);
    }
    return ordered;
}
```

```output
4 distinct words
3
cat=1 end=1 mat=1 the=3 
```

Four decisions are worth naming.

`using WordCounts = std::map<...>` gives the type one name, so changing it later
is one line rather than four signatures.

`lowered` sits in an **anonymous namespace** in the `.cpp` file, which makes it
private to that file. It is not in the header because no caller needs it.

`std::isalpha` takes its argument as an `unsigned char`. Passing a plain `char`
with the high bit set is undefined behaviour, and it is a real bug in a great
deal of C++ text handling.

The comparator sorts by count descending and breaks ties alphabetically, so the
output is **reproducible**. Sorting by count alone would leave equal counts in an
unspecified order.

## The tests

```cpp main.cpp
#include <cassert>
#include <iostream>
#include "counter.h"

void testEmpty() {
    assert(countWords("").empty());
    assert(countWords("   ").empty());
    std::cout << "empty: ok\n";
}

void testCounting() {
    auto counts = countWords("a b a");
    assert(counts.size() == 2);
    assert(counts.at("a") == 2);
    assert(counts.at("b") == 1);
    std::cout << "counting: ok\n";
}

void testPunctuationAndCase() {
    auto counts = countWords("Cat, cat. CAT!");
    assert(counts.size() == 1);
    assert(counts.at("cat") == 3);
    std::cout << "punctuation and case: ok\n";
}

void testTop() {
    auto counts = countWords("c b b a a a");
    auto top = topWords(counts, 2);

    assert(top.size() == 2);
    assert(top[0].first == "a");
    assert(top[0].second == 3);
    assert(top[1].first == "b");

    auto all = topWords(counts, 99);
    assert(all.size() == 3);
    std::cout << "top: ok\n";
}

int main() {
    testEmpty();
    testCounting();
    testPunctuationAndCase();
    testTop();
    std::cout << "all tests passed\n";
}

// === file: counter.h ===
#pragma once

#include <map>
#include <string>
#include <utility>
#include <vector>

using WordCounts = std::map<std::string, int>;

WordCounts countWords(const std::string& text);
std::vector<std::pair<std::string, int>> topWords(const WordCounts& counts,
                                                  std::size_t limit);

// === file: counter.cpp ===
#include "counter.h"

#include <algorithm>
#include <cctype>
#include <sstream>

namespace {

std::string lowered(const std::string& word) {
    std::string result;
    for (unsigned char character : word) {
        if (std::isalpha(character) != 0) {
            result += static_cast<char>(std::tolower(character));
        }
    }
    return result;
}

}

WordCounts countWords(const std::string& text) {
    WordCounts counts;
    std::istringstream stream{text};
    std::string word;

    while (stream >> word) {
        std::string cleaned = lowered(word);
        if (!cleaned.empty()) {
            ++counts[cleaned];
        }
    }
    return counts;
}

std::vector<std::pair<std::string, int>> topWords(const WordCounts& counts,
                                                  std::size_t limit) {
    std::vector<std::pair<std::string, int>> ordered{counts.begin(), counts.end()};
    std::sort(ordered.begin(), ordered.end(), [](const auto& a, const auto& b) {
        if (a.second != b.second) {
            return a.second > b.second;
        }
        return a.first < b.first;
    });
    if (ordered.size() > limit) {
        ordered.resize(limit);
    }
    return ordered;
}
```

```output
empty: ok
counting: ok
punctuation and case: ok
top: ok
all tests passed
```

Four tests, no framework, and they cover the things that actually break: the
empty input, the counting, the cleaning and the tie-breaking.

The tests exist because `countWords` **returns a value**. Had the counting lived
inside `main` next to the printing, none of this would be testable without
running the program and reading its output.

:::note
`assert` is removed when `NDEBUG` is defined, so a test binary built in release
mode would pass by doing nothing at all. Build tests as a debug build, or use an
`if` and a non-zero exit status instead of `assert`.
:::

## main, and the exit status

```cpp main.cpp
#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

int run(const std::vector<std::string>& arguments) {
    if (arguments.size() < 2) {
        std::cerr << "usage: wordcount <file> [count]\n";
        return 2;
    }

    const std::string& path = arguments[1];

    if (!std::filesystem::exists(path)) {
        std::cerr << "no such file: " << path << '\n';
        return 1;
    }

    std::ifstream file{path};
    if (!file) {
        std::cerr << "cannot open: " << path << '\n';
        return 1;
    }

    std::ostringstream buffer;
    buffer << file.rdbuf();

    if (buffer.str().empty()) {
        std::cerr << "empty file: " << path << '\n';
        return 1;
    }

    return 0;
}

int main() {
    {
        std::ofstream out{"sample.txt"};
        out << "the cat sat\n";
    }

    std::cout << "no arguments:  " << run({"wordcount"}) << '\n';
    std::cout << "missing file:  " << run({"wordcount", "nothing.txt"}) << '\n';
    std::cout << "real file:     " << run({"wordcount", "sample.txt"}) << '\n';
}
```

```output
no arguments:  2
missing file:  1
real file:     0
usage: wordcount <file> [count]
no such file: nothing.txt
```

Three outcomes, three exit statuses, and every message on `std::cerr` rather than
`std::cout`. The only thing on `std::cout` here is the status of each run.

That separation is what makes a tool usable in a pipeline: `wordcount file.txt |
sort` sees only the results, while the errors still reach the terminal.

| Status | Means | Convention |
| --- | --- | --- |
| 0 | success | always |
| 1 | the operation failed | widely |
| 2 | the command line was wrong | widely |

The real `main` is one line longer:

```text
int main(int argc, char* argv[]) {
    return run({argv, argv + argc});
}
```

`{argv, argv + argc}` builds the vector from the raw array, which gets you out of
pointer arithmetic on the first line. Note that `argv[0]` is the program's own
name, which is why the check above is `size() < 2`.

:::note
The two output streams are captured separately on this page, so the `cerr` lines
appear above the `cout` lines rather than interleaved with them. In a terminal
they arrive in the order the program wrote them.
:::

## Putting it together

```cpp main.cpp
#include <algorithm>
#include <cctype>
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <utility>
#include <vector>

using WordCounts = std::map<std::string, int>;

namespace {

std::string lowered(const std::string& word) {
    std::string result;
    for (unsigned char character : word) {
        if (std::isalpha(character) != 0) {
            result += static_cast<char>(std::tolower(character));
        }
    }
    return result;
}

}

WordCounts countWords(const std::string& text) {
    WordCounts counts;
    std::istringstream stream{text};
    std::string word;
    while (stream >> word) {
        std::string cleaned = lowered(word);
        if (!cleaned.empty()) {
            ++counts[cleaned];
        }
    }
    return counts;
}

std::vector<std::pair<std::string, int>> topWords(const WordCounts& counts,
                                                  std::size_t limit) {
    std::vector<std::pair<std::string, int>> ordered{counts.begin(), counts.end()};
    std::sort(ordered.begin(), ordered.end(), [](const auto& a, const auto& b) {
        if (a.second != b.second) {
            return a.second > b.second;
        }
        return a.first < b.first;
    });
    if (ordered.size() > limit) {
        ordered.resize(limit);
    }
    return ordered;
}

int main() {
    const std::string text =
        "the quick brown fox jumps over the lazy dog. "
        "The dog barks; the fox runs. A quick fox!";

    auto counts = countWords(text);

    std::cout << counts.size() << " distinct words\n";
    std::cout << "---\n";

    for (const auto& [word, count] : topWords(counts, 5)) {
        std::cout << count << "  " << word << '\n';
    }
}
```

```output
11 distinct words
---
4  the
3  fox
2  dog
2  quick
1  a
```

The whole tool, and the tie-breaking rule earning its place: `dog` and `quick`
both appear twice, so without the alphabetical tie-break the order of that pair
would be unspecified — and so would the single-count words below them.

## Why it works

The shape of this project is not a style preference. It follows from how C++ is
compiled.

`counter.cpp` and `main.cpp` are separate translation units. Each is compiled
alone, and each needs to know that `countWords` exists — which is what the
header provides, and the only thing it provides. Change the body of
`countWords` and only `counter.cpp` recompiles; change the header and both do.

That is also why the tests can exist at all. `tests/test_counter.cpp` links the
same `counter.o` the real program does, so the tests exercise the shipped code
rather than a copy of it.

| File | Compiled into | Depends on |
| --- | --- | --- |
| `counter.cpp` | `counter.o` | `counter.h` |
| `main.cpp` | `main.o` | `counter.h` |
| `test_counter.cpp` | `test_counter.o` | `counter.h` |
| `wordcount` | `main.o` + `counter.o` | both |
| `tests` | `test_counter.o` + `counter.o` | both |

`lowered` appears in no row, because an anonymous namespace gives it internal
linkage — it exists only inside `counter.o` and the linker never sees the name.
That is how you keep a helper private in C++, and it is the free function
equivalent of a `private` member.

## Where to take it next

| Add | Teaches |
| --- | --- |
| a `--top N` option | argument parsing without a library |
| reading from `std::cin` when no file is given | composing with other tools |
| a `CMakeLists.txt` | the build system lesson, applied |
| a `std::unordered_map` and a timing comparison | measuring instead of guessing |
| `std::ranges` for the sort and the filter | C++20, on code you already understand |

Each of those is a small change to code that already works and is tested, which
is the only comfortable way to learn a new part of the language.

## Common mistakes

**Putting the logic in `main`.** Nothing can be tested.

**Returning 0 from a failed run.** Every script that calls your tool believes it
worked.

**Errors on `std::cout`.** They end up in the file the user piped the output
into.

**`std::isalpha(someChar)`.** Cast to `unsigned char` first.

**Sorting by one key when two values can tie.** The order of the tie is
unspecified.

**Indexing `argv` before checking `argc`.** Out of bounds on the first run with
no arguments.

:::keypoints
- Keep the logic in functions that return values, and the input and output in
  `main`.
- Declarations go in the header, definitions in the `.cpp`, file-private helpers
  in an anonymous namespace.
- Return 0 from `main` on success and non-zero on failure; send errors to
  `std::cerr`.
- A handful of `assert` calls is a real test suite; add a framework later.
- Break ties in a sort explicitly, or the order of equal elements is
  unspecified.
:::
