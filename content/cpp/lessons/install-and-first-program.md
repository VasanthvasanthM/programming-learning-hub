---
title: Install a C++ compiler and your first program
description: Which compiler to install on each system, what every part of a hello-world program is for, and the three flags worth typing every time.
kind: lesson
track: cpp
block: A · Getting started
order: 2
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-26
answer: Install GCC, Clang or MSVC depending on your system, then compile with g++ -std=c++20 -Wall -Wextra -o app main.cpp and run ./app. Those three flags catch more beginner mistakes than any tutorial can.
faq:
  - question: Which compiler should I install?
    answer: On Linux, GCC from your package manager. On macOS, Clang via the Xcode command line tools. On Windows, either MSVC with Visual Studio or GCC through WinLibs or MSYS2.
  - question: Why do I need -std=c++20?
    answer: Because the default standard depends on the compiler version, so the same file can compile differently on two machines. Setting it explicitly makes the build reproducible.
  - question: What do -Wall and -Wextra do?
    answer: They turn on warnings that are off by default — an unused variable, a comparison between signed and unsigned, a function that can reach its end without returning. Most beginner bugs produce one.
  - question: Do I need an IDE?
    answer: No. A text editor and a terminal are enough, and learning the compiler commands first makes IDE errors legible later.
  - question: Why does my program print nothing on Windows?
    answer: Usually because the console window closed. Run it from a terminal you opened yourself rather than by double-clicking the executable.
---

## Installing

| System | Install | Command you will use |
| --- | --- | --- |
| Linux | `sudo apt install g++` or your package manager | `g++` |
| macOS | `xcode-select --install` | `clang++` |
| Windows | WinLibs or MSYS2, or Visual Studio | `g++` or `cl` |

On Windows, the shortest route to a working `g++` is WinLibs — a self-contained
build with the compiler, the standard library and the linker in one folder:

```bash
winget install BrechtSanders.WinLibs.POSIX.UCRT
```

Check it worked:

```bash
g++ --version
```

If that prints a version, you have everything you need. An IDE is optional and is
easier to use once you know what it is doing on your behalf.

## Your first program

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "Hello, world\n";
    return 0;
}
```

```output
Hello, world
```

Four lines, and every one of them is worth a sentence.

`#include <iostream>` brings in the input and output library. Without it,
`std::cout` does not exist.

`int main()` is where the program starts. Every C++ program has exactly one.

`std::cout << "Hello, world\n"` sends text to the output. The `<<` reads as "send
this to", and it chains.

`return 0` reports success to whatever started the program. It is optional in
`main` specifically — leave it out and the compiler adds it.

:::syntax
```cpp
#include <iostream>

int main() {
    std::cout << "text" << '\n';
    return 0;            // optional in main
}
```
:::

## Compiling and running

```bash
g++ -std=c++20 -Wall -Wextra -o app main.cpp
./app
```

On Windows the program is `app.exe` and you run it as `app.exe` or `.\app.exe`.

Three flags, and all three earn their place:

| Flag | Why |
| --- | --- |
| `-std=c++20` | the default standard varies by compiler version |
| `-Wall` | turns on the common warnings, which are off by default |
| `-Wextra` | turns on more of them |
| `-o app` | names the output; without it you get `a.out` |

## What the warnings catch

```cpp main.cpp
// flags: -Wall -Wextra
#include <iostream>

int biggest(int a, int b) {
    if (a > b) {
        return a;
    }
}

int main() {
    int unused = 5;
    std::cout << biggest(3, 7) << '\n';
}
```

```output
main.cpp: In function 'int main()':
main.cpp:11:9: warning: unused variable 'unused' [-Wunused-variable]
   11 |     int unused = 5;
      |         ^~~~~~
main.cpp: In function 'int biggest(int, int)':
main.cpp:8:1: warning: control reaches end of non-void function [-Wreturn-type]
    8 | }
      | ^
[exit status 0xC000001D]
```

Two warnings, and then look at what happened: the program printed **nothing** and
died with `0xC000001D`, which is an illegal instruction.

`biggest(3, 7)` fell off the end without returning, because `3 > 7` is false.
Reaching the end of a non-void function is undefined behaviour, and GCC's
response is to emit a trap instruction there — so rather than returning a garbage
number, the program executed that trap and the operating system killed it.

That is worth sitting with, because it is the clearest demonstration of what
"undefined behaviour" means in practice. The compiler is allowed to assume the
path is never taken, so it does not have to generate anything sensible for it.

And without `-Wall`, the compiler says nothing about either problem. That is why
the flag is in every command on this site.

The `// flags:` line at the top is this site's own marker, telling the runner
which flags produced the output below. The compiler treats it as a comment.

## Cout, endl and the newline

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "one" << '\n';
    std::cout << "two" << std::endl;
    std::cout << "three" << "\n";
    std::cout << 42 << ' ' << 3.5 << ' ' << true << '\n';
}
```

```output
one
two
three
42 3.5 1
```

Three ways to end a line, and they are not equivalent.

`'\n'` writes a newline. `std::endl` writes a newline **and flushes** the output,
which costs time and is almost never needed. Prefer `'\n'`.

The last line shows two things worth knowing early: `<<` handles numbers without
any format specifier, and `true` prints as `1` rather than `true` unless you ask
for `std::boolalpha`.

## Reading input

```cpp main.cpp
#include <iostream>
#include <string>

int main() {
    std::string name;
    int age = 0;

    std::cout << "Name: ";
    std::cin >> name;

    std::cout << "Age: ";
    std::cin >> age;

    std::cout << name << " is " << age << '\n';
}
```

That example has no output block, because there is nothing to type into it. The
examples on this site run with no keyboard attached, so `std::cin` reads
end-of-input immediately and both variables keep their starting values.

Lesson 5 covers input properly. For now, note the direction of the arrows: `<<`
sends to output, `>>` reads from input, and both point the way the data travels.

## Why it works

`g++` is a driver. It runs the preprocessor, the compiler, the assembler and the
linker in turn, and most of the time you never see the intermediate files.

```bash
g++ -std=c++20 -c main.cpp      # produces main.o, no linking
g++ -o app main.o               # links main.o into a program
```

Splitting it like that matters once a project has several files: each `.cpp` is
compiled separately into a `.o`, and the linker joins them. That is why changing
one file rebuilds only that file, and why an error about a missing function
appears at **link** time with no line number attached.

`#include <iostream>` is a textual paste. The preprocessor finds the file and
drops its contents into yours before the compiler sees anything — which is why a
missing include produces "not declared in this scope" rather than anything about
files.

```bash
g++ -std=c++20 -E main.cpp | wc -l
```

That command prints how many lines your four-line program becomes after
`<iostream>` is pasted in. On this toolchain it is over fifty thousand.

## Common mistakes

**Forgetting `#include <iostream>`.** `std::cout` is then "not declared in this
scope".

**Writing `cout` without `std::`.** The name lives in the `std` namespace. Lesson
7 covers `using namespace std` and why most codebases avoid it.

**Missing semicolons.** Every statement needs one, and the error usually points
at the following line.

**Compiling without `-Wall -Wextra`.** The compiler stays quiet about real bugs.

**Using `std::endl` everywhere.** It flushes on every line, which is slow in a
loop.

**Double-clicking the executable on Windows.** The console closes before you can
read anything. Run it from a terminal.

## Practice

```cpp main.cpp
#include <iostream>

int main() {
    std::cout << "no newline here";
    std::cout << "and this follows directly";
    std::cout << '\n';
    std::cout << "a" << "b" << "c" << '\n';
}
```

<details><summary>How many lines of output are there?</summary>

```output
no newline hereand this follows directly
abc
```

Two. `<<` does not add anything between items or at the end — every space and
newline has to be written.

That is the opposite of Python's `print`, which adds a newline and separates its
arguments with spaces. In C++ the only characters that appear are the ones you
sent.

</details>

```cpp main.cpp
// flags: -Wall -Wextra
#include <iostream>

int main() {
    int count = 5;
    unsigned int total = 10;

    if (count < total) {
        std::cout << "count is smaller\n";
    }
}
```

<details><summary>Both are numbers and 5 is less than 10. Any complaints?</summary>

```output
main.cpp: In function 'int main()':
main.cpp:8:15: warning: comparison of integer expressions of different signedness: 'int' and 'unsigned int' [-Wsign-compare]
    8 |     if (count < total) {
      |         ~~~~~~^~~~~~~
count is smaller
```

The answer is right and the comparison is a trap.

Comparing a signed `int` with an `unsigned int` converts the signed value to
unsigned. With 5 and 10 that is harmless. With `count = -1` the conversion makes
it about four billion, and `-1 < 10` becomes false.

That is why `-Wall -Wextra` is worth the noise: the warning appears on the
version that works, before the version that does not.

`vector::size()` returns an unsigned type, so `for (int i = 0; i < v.size(); i++)`
produces this warning in nearly every beginner program.

</details>

:::keypoints
- `g++ -std=c++20 -Wall -Wextra -o app main.cpp`, then `./app`.
- Set the standard explicitly; the default varies by compiler version.
- `-Wall -Wextra` catch missing returns, unused variables and signed comparisons.
- Prefer `'\n'` to `std::endl`, which also flushes.
- `<<` adds no spaces and no newline — you write every character.
:::
