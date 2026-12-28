---
title: C++ reading and writing files
description: How to open a file and check it opened, read it a line at a time, and why the byte count on Windows is larger than the string you wrote.
kind: lesson
track: cpp
block: E · Errors, files, debugging
order: 32
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: Use std::ofstream to write and std::ifstream to read, check the stream with if (!file) before using it, and let the destructor close it. Opening a file that does not exist is not an error you are told about unless you ask.
faq:
  - question: How do I know whether the file opened?
    answer: Test the stream itself — if (!file) is true when it failed. No exception is thrown by default, so an unchecked read from a missing file silently does nothing.
  - question: Do I need to call close?
    answer: No. The destructor closes it when the stream goes out of scope, including when an exception unwinds past it. Call close only when you need the file released earlier.
  - question: How do I read a whole file?
    answer: Line by line with std::getline for text, or all at once with a std::stringstream and the rdbuf trick when the file is small and you want one string.
  - question: Why is the file bigger than the text I wrote?
    answer: On Windows a text-mode stream translates each newline into two bytes, carriage return and line feed. Open in binary mode to stop that.
  - question: Why does my loop process the last line twice?
    answer: Because you tested eof() before reading. Put the read in the condition — while (std::getline(file, line)) — so the failed read ends the loop.
---

Write with `std::ofstream`, read with `std::ifstream`.

```cpp main.cpp
#include <fstream>
#include <iostream>
#include <string>

int main() {
    std::ofstream out{"notes.txt"};
    out << "first line\n";
    out << "second line\n";
    out.close();

    std::ifstream in{"notes.txt"};
    std::string line;
    while (std::getline(in, line)) {
        std::cout << "read: " << line << '\n';
    }
}
```

```output
read: first line
read: second line
```

The constructor opens the file and the destructor closes it. The explicit
`close()` above is only there because the same file is reopened two lines later.

`std::getline` reads up to the next newline and strips it. It returns the stream,
which converts to `false` when the read failed, which is what ends the loop.

## Check that it opened

```cpp main.cpp
#include <fstream>
#include <iostream>
#include <string>

int main() {
    std::ifstream missing{"does-not-exist.txt"};

    std::cout << "is_open: " << missing.is_open() << '\n';
    std::cout << "stream is false: " << !missing << '\n';

    std::string line;
    int lines = 0;
    while (std::getline(missing, line)) {
        ++lines;
    }
    std::cout << "lines read: " << lines << '\n';

    if (!missing) {
        std::cout << "the open failed, and nothing said so until now\n";
    }
}
```

```output
is_open: 0
stream is false: 1
lines read: 0
the open failed, and nothing said so until now
```

Opening a missing file throws nothing and prints nothing. The loop simply reads
zero lines, which looks exactly like an empty file.

That is the single most common file bug in C++: the program carries on happily
with no data. Test the stream immediately after opening it.

```cpp main.cpp
#include <fstream>
#include <iostream>
#include <stdexcept>

int main() {
    std::ifstream file{"does-not-exist.txt"};

    try {
        if (!file) {
            throw std::runtime_error{"cannot open does-not-exist.txt"};
        }
        std::cout << "never reached\n";
    } catch (const std::exception& e) {
        std::cout << e.what() << '\n';
    }
}
```

```output
cannot open does-not-exist.txt
```

Streams can be told to throw instead, with `file.exceptions(...)`, but almost
nobody does. Checking and throwing yourself is clearer and is what most code
looks like.

## Reading a whole file

```cpp main.cpp
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>

int main() {
    {
        std::ofstream out{"data.txt"};
        out << "alpha\nbeta\ngamma\n";
    }

    std::ifstream in{"data.txt"};
    std::stringstream buffer;
    buffer << in.rdbuf();
    std::string contents = buffer.str();

    std::cout << contents.size() << " characters\n";
    std::cout << contents;
    std::cout << "---\n";

    std::ifstream again{"data.txt"};
    std::string word;
    while (again >> word) {
        std::cout << '[' << word << ']';
    }
    std::cout << '\n';
}
```

```output
17 characters
alpha
beta
gamma
---
[alpha][beta][gamma]
```

Three ways to read, and they answer different questions.

`buffer << in.rdbuf()` copies the whole file in one go. Fine for a configuration
file, wrong for something large.

`in >> word` reads **whitespace-separated tokens**, skipping all whitespace
including newlines. That is why the third loop prints three words and no line
structure.

Note the braces around the `ofstream`. They close the file at the closing brace,
before it is reopened for reading, which is the tidy way to express "finished
writing now".

## The Windows newline

```cpp main.cpp
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>

int main() {
    std::string text = "a\nb\nc\n";

    std::ofstream textMode{"text.txt"};
    textMode << text;
    textMode.close();

    std::ofstream binaryMode{"binary.txt", std::ios::binary};
    binaryMode << text;
    binaryMode.close();

    std::cout << "string length: " << text.size() << '\n';
    std::cout << "text mode file: " << std::filesystem::file_size("text.txt") << '\n';
    std::cout << "binary mode file: " << std::filesystem::file_size("binary.txt") << '\n';
}
```

```output
string length: 6
text mode file: 9
binary mode file: 6
```

Six characters became nine bytes.

A text-mode stream on Windows translates every `\n` you write into the two bytes
`\r\n`, and translates them back on reading. Three newlines, three extra bytes.

On Linux and macOS there is no translation and both files would be 6. This is
the reason a file written on Windows looks like it has stray `^M` characters when
read in binary elsewhere.

| Mode | Writing `\n` | Use for |
| --- | --- | --- |
| text (the default) | becomes `\r\n` on Windows | human-readable text |
| `std::ios::binary` | stays one byte | images, archives, anything exact |

Open in binary whenever the exact bytes matter, and whenever you compute a size
or a checksum.
## Appending, and the open modes

```cpp main.cpp
#include <fstream>
#include <iostream>
#include <string>

int main() {
    {
        std::ofstream out{"log.txt"};
        out << "first\n";
    }
    {
        std::ofstream out{"log.txt"};
        out << "second\n";
    }
    {
        std::ofstream out{"log.txt", std::ios::app};
        out << "third\n";
    }

    std::ifstream in{"log.txt"};
    std::string line;
    while (std::getline(in, line)) {
        std::cout << line << '\n';
    }
}
```

```output
second
third
```

"first" is gone. Opening an `ofstream` **truncates** the file by default, which
is the behaviour people lose data to.

`std::ios::app` appends instead. The modes combine with `|`:

| Mode | Meaning |
| --- | --- |
| `std::ios::out` | writing; truncates (the `ofstream` default) |
| `std::ios::app` | every write goes to the end |
| `std::ios::in` | reading (the `ifstream` default) |
| `std::ios::binary` | no newline translation |
| `std::ios::ate` | open, then seek to the end once |

## Files on disk

```cpp main.cpp
#include <filesystem>
#include <fstream>
#include <iostream>

int main() {
    namespace fs = std::filesystem;

    {
        std::ofstream out{"temp.txt", std::ios::binary};
        out << "0123456789";
    }

    std::cout << fs::exists("temp.txt") << '\n';
    std::cout << fs::file_size("temp.txt") << '\n';
    std::cout << fs::exists("nothing.txt") << '\n';

    fs::create_directory("sub");
    std::cout << fs::is_directory("sub") << '\n';

    fs::rename("temp.txt", "renamed.txt");
    std::cout << fs::exists("temp.txt") << ' ' << fs::exists("renamed.txt") << '\n';

    std::cout << fs::remove("renamed.txt") << '\n';
    std::cout << fs::exists("renamed.txt") << '\n';
}
```

```output
1
10
0
1
0 1
1
0
```

`std::filesystem` arrived in C++17 and replaced a generation of platform-specific
code.

`fs::path` handles separators for you, so write `fs::path{"data"} / "file.txt"`
rather than gluing strings with `\` or `/`.

Most of these functions have a second form taking a `std::error_code`, which
reports failure without throwing. The form above throws
`std::filesystem::filesystem_error` instead.

## Why it works

A stream is a buffer with a source or a sink attached. Writing fills the buffer
and flushes it when it is full, when you ask, or when the stream is destroyed.

That buffering explains two things people trip over. Output written just before
a crash can be missing, because it was still in the buffer — which is why a
program that dies from undefined behaviour often prints nothing at all. And
`std::endl` flushes while `'\n'` does not, which is the entire difference between
them and the reason to prefer `'\n'`.

A stream also holds **state bits** rather than throwing:

| Bit | Meaning | Asked with |
| --- | --- | --- |
| `goodbit` | everything fine | `file.good()` |
| `eofbit` | the end was reached | `file.eof()` |
| `failbit` | a read or open failed | `file.fail()` |
| `badbit` | the stream is unusable | `file.bad()` |

`if (file)` tests `fail()` and `bad()` together, which is why it is the check to
write. `eof()` is the one to avoid as a loop condition: it becomes true only
**after** a read has already hit the end, so testing it first processes the last
item twice.

## Common mistakes

**Not checking whether the file opened.** A missing file reads as empty.

**`while (!file.eof())`.** Put the read in the condition instead.

**Opening with `ofstream` when you meant to append.** It truncates.

**Forgetting `std::ios::binary` when bytes matter.** Windows adds a byte per
newline.

**Mixing `>>` and `getline`.** `>>` leaves the newline behind, so the next
`getline` returns an empty line.

**`std::endl` in a loop.** It flushes every time and is measurably slower than
`'\n'`.

## Practice

```cpp main.cpp
#include <fstream>
#include <iostream>
#include <string>

int main() {
    {
        std::ofstream out{"mixed.txt"};
        out << "42\nthe rest of the line\nlast\n";
    }

    std::ifstream in{"mixed.txt"};
    int number = 0;
    std::string rest;

    in >> number;
    std::getline(in, rest);
    std::cout << "number: " << number << '\n';
    std::cout << "rest: [" << rest << "]\n";

    std::getline(in, rest);
    std::cout << "next: [" << rest << "]\n";
}
```

<details><summary>Reading a number with >> and then a line with getline.</summary>

```output
number: 42
rest: []
next: [the rest of the line]
```

The first `getline` returned an **empty** string.

`in >> number` stopped as soon as it had the digits and left the newline sitting
in the buffer. `getline` then read up to that newline, which was zero characters
away.

The fix is to discard the rest of the line after a formatted read:
`in.ignore(std::numeric_limits<std::streamsize>::max(), '\n');` — or to read
every line with `getline` and parse the numbers out of the strings, which is
usually simpler.

This is the same trap as mixing `std::cin >>` with `std::getline(std::cin, ...)`
for keyboard input, and it catches everyone exactly once.

</details>

```cpp main.cpp
#include <fstream>
#include <iostream>
#include <string>

int main() {
    {
        std::ofstream out{"three.txt"};
        out << "a\nb\nc\n";
    }

    std::ifstream in{"three.txt"};
    std::string line;
    int count = 0;

    while (!in.eof()) {
        std::getline(in, line);
        ++count;
        std::cout << count << ": [" << line << "]\n";
    }
}
```

<details><summary>Three lines in the file. How many does the loop report?</summary>

```output
1: [a]
2: [b]
3: [c]
4: []
```

Four, and the last one is empty.

After reading `c` the stream has not yet hit the end — the final newline was
consumed, but nothing has tried to read past it. So `eof()` is still false, the
loop runs once more, `getline` fails, and `line` is left empty.

The correct loop puts the read in the condition:

```
while (std::getline(in, line)) { ... }
```

Then a failed read ends the loop immediately, and nothing is processed twice.
The rule generalises: test the result of the read, never the state before it.

</details>

:::keypoints
- `std::ofstream` writes and truncates; `std::ios::app` appends.
- Check `if (!file)` after opening — a missing file is silently empty.
- `while (std::getline(file, line))` is the loop; `while (!file.eof())` runs once
  too many.
- Text mode on Windows turns each `\n` into two bytes; use
  `std::ios::binary` when bytes matter.
- `>>` leaves the newline behind, so a following `getline` returns an empty
  line.
:::
