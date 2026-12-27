---
title: C++ nested loops
description: How many times the inner loop really runs, walking a vector of vectors, and why the order you nest the loops in changes how fast the code is.
kind: lesson
track: cpp
block: B · Control flow
order: 13
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: A nested loop runs its inner loop from the beginning on every pass of the outer one, so the body runs rows times columns. In C++ the order of nesting also affects speed, because memory is read in cache lines rather than one value at a time.
faq:
  - question: How many times does the body run?
    answer: The two counts multiplied. Three outer passes over four inner passes is twelve, not seven.
  - question: Does the nesting order matter for speed?
    answer: Yes, more than in most languages. Walking a 2D structure row by row reads memory in order; column by column jumps, and each jump may cost a cache miss.
  - question: Is vector of vector the right 2D structure?
    answer: Often not. Each inner vector is a separate allocation, so the rows are scattered. A single vector with manual indexing is contiguous and usually faster.
  - question: Can I use the same variable name in both loops?
    answer: Yes — unlike Java, C++ allows an inner declaration to shadow an outer one. -Wshadow warns about it, and it is still a bad idea.
  - question: How do I leave both loops?
    answer: Not with break, which leaves one. Use a function with return, a flag, or a standard algorithm.
---

A loop inside a loop. The inner one runs all the way through on every pass of the
outer one.

```cpp main.cpp
#include <iostream>

int main() {
    for (int outer = 1; outer <= 3; ++outer) {
        for (int inner = 1; inner <= 2; ++inner) {
            std::cout << "outer " << outer << ", inner " << inner << '\n';
        }
    }
}
```

```output
outer 1, inner 1
outer 1, inner 2
outer 2, inner 1
outer 2, inner 2
outer 3, inner 1
outer 3, inner 2
```

Six lines: three outer passes times two inner ones. The inner counter went back
to 1 each time, because `int inner = 1` runs whenever that loop starts.

## Counting the passes

```cpp main.cpp
#include <iostream>

int main() {
    int bodyRuns = 0;
    int innerStarts = 0;

    for (int row = 0; row < 4; ++row) {
        ++innerStarts;
        for (int col = 0; col < 25; ++col) {
            ++bodyRuns;
        }
    }

    std::cout << "inner loop started " << innerStarts << " times\n";
    std::cout << "body ran " << bodyRuns << " times\n";
}
```

```output
inner loop started 4 times
body ran 100 times
```

## A two-dimensional structure

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<std::vector<int>> grid{
        {1, 2, 3},
        {4, 5, 6},
    };

    for (std::size_t row = 0; row < grid.size(); ++row) {
        for (std::size_t col = 0; col < grid[row].size(); ++col) {
            std::cout << grid[row][col] << ' ';
        }
        std::cout << '\n';
    }

    for (const auto& row : grid) {
        for (int value : row) {
            std::cout << value << ' ';
        }
        std::cout << '\n';
    }
}
```

```output
1 2 3 
4 5 6 
1 2 3 
4 5 6 
```

Both forms print the same thing. Three details carry the pattern:

`grid.size()` is the number of **rows**. `grid[row].size()` is the width of that
row, asked per row, because the rows are independent vectors and need not match.
And the `'\n'` sits in the outer loop, so the break happens once per row.

The range-based version is shorter and cannot run off the end.

## The nesting order changes the speed

This is the part that is specific to C++ and other compiled languages.

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    const int size = 500;
    std::vector<std::vector<int>> grid(size, std::vector<int>(size, 1));

    long rowMajor = 0;
    for (int row = 0; row < size; ++row) {
        for (int col = 0; col < size; ++col) {
            rowMajor += grid[row][col];
        }
    }

    long colMajor = 0;
    for (int col = 0; col < size; ++col) {
        for (int row = 0; row < size; ++row) {
            colMajor += grid[row][col];
        }
    }

    std::cout << "both totals agree: " << (rowMajor == colMajor) << '\n';
    std::cout << "total " << rowMajor << '\n';
}
```

```output
both totals agree: 1
total 250000
```

Both loops compute the same answer. What the output cannot show is that the
second is substantially slower on most machines.

Memory is fetched in **cache lines** — typically 64 bytes, so sixteen `int`
values at a time. Walking a row reads values that arrived together; walking a
column asks for one value from each line and throws the rest away.

No timing is printed here, because a measured duration differs on every machine
and every run and could not be compared on each build. The rule is what to
remember: **make the innermost loop walk the dimension that is contiguous in
memory.**

## Why vector of vector is usually the wrong shape

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    const int rows = 2;
    const int cols = 3;

    std::vector<int> flat(rows * cols, 0);

    for (int row = 0; row < rows; ++row) {
        for (int col = 0; col < cols; ++col) {
            flat[row * cols + col] = row * 10 + col;
        }
    }

    for (int row = 0; row < rows; ++row) {
        for (int col = 0; col < cols; ++col) {
            std::cout << flat[row * cols + col] << ' ';
        }
        std::cout << '\n';
    }

    std::vector<std::vector<int>> nested(rows, std::vector<int>(cols));
    std::cout << "flat allocations: 1\n";
    std::cout << "nested allocations: " << (1 + nested.size()) << '\n';
}
```

```output
0 1 2 
10 11 12 
flat allocations: 1
nested allocations: 3
```

A `std::vector<std::vector<int>>` is **not** a rectangle in memory. It is one
vector of pointers to separately allocated rows, so a 1000-row grid is 1001
allocations scattered across the heap.

A single flat vector with `row * cols + col` indexing is one allocation and
contiguous. The indexing is slightly more work to write and usually much faster
to run.

Use the nested form when the rows genuinely have different lengths, and the flat
form for a rectangle.

## Why it works

There is no special nested-loop construct. The inner loop is a statement in the
outer loop's body, and running it again means starting it again — counter and all.

So the counts multiply, and when both bounds grow with the same input the work
grows with its square:

```cpp main.cpp
#include <iostream>

int comparisons(int size) {
    int count = 0;
    for (int i = 0; i < size; ++i) {
        for (int j = i + 1; j < size; ++j) {
            ++count;
        }
    }
    return count;
}

int main() {
    for (int size : {10, 100, 1000}) {
        std::cout << size << " items needs " << comparisons(size) << " comparisons\n";
    }
}
```

```output
10 items needs 45 comparisons
100 items needs 4950 comparisons
1000 items needs 499500 comparisons
```

A hundred times more items, ten thousand times more work.

`j = i + 1` rather than `j = 0` considers each pair once instead of twice, which
halves the count without changing the shape.

A nested loop whose inner bound is a constant — seven days, three colour channels
— has no such problem. It is the shared input that matters.

## Common mistakes

**Using `grid.size()` for the column count.** That is the number of rows.

**Putting the newline in the inner loop.** Every value goes on its own line.

**Expecting `break` to leave both loops.** It leaves the inner one.

**Walking a 2D structure column by column.** Correct and slower; make the
innermost loop the contiguous dimension.

**Reaching for `vector<vector<T>>` for a rectangle.** One flat vector is
contiguous and one allocation.

**Shadowing the outer counter.** Legal in C++, unlike Java. Compile with
`-Wshadow`.

## Practice

```cpp main.cpp
// flags: -Wall -Wextra -Wshadow
#include <iostream>

int main() {
    for (int i = 0; i < 2; ++i) {
        for (int i = 0; i < 2; ++i) {
            std::cout << i;
        }
    }
    std::cout << '\n';
}
```

<details><summary>The same name in both loops. Does C++ allow it?</summary>

```output
main.cpp: In function 'int main()':
main.cpp:6:18: warning: declaration of 'i' shadows a previous local [-Wshadow]
    6 |         for (int i = 0; i < 2; ++i) {
      |                  ^
main.cpp:5:14: note: shadowed declaration is here
    5 |     for (int i = 0; i < 2; ++i) {
      |              ^
0101
```

Yes. C++ allows the inner declaration to **shadow** the outer one, and Java
rejects the same code outright.

The program ran and printed `0101` — the inner `i` counted twice, twice over, and
the outer `i` was unreachable inside the inner loop.

`-Wshadow` is off under `-Wall -Wextra` and is worth adding. The warning even
points at the declaration being shadowed, which is the information you need.

</details>

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<std::vector<int>> grid{{1, 2, 3}, {4, 5}, {6, 7, 8}};

    for (std::size_t row = 0; row < grid.size(); ++row) {
        for (std::size_t col = 0; col < grid.size(); ++col) {
            std::cout << grid[row].at(col) << ' ' << std::flush;
        }
    }
    std::cout << '\n';
}
```

<details><summary>The inner condition uses grid.size(). What happens on the short row?</summary>

```output
1 2 3 4 5 terminate called after throwing an instance of 'std::out_of_range'
  what():  vector::_M_range_check: __n (which is 2) >= this->size() (which is 2)
[exit status 0xC0000409]
```

The inner loop used `grid.size()` — the number of **rows**, which is 3 — rather
than `grid[row].size()`.

So it tried to read three values from every row. The first row has three and
survived; the second has only two, and `at(2)` threw.

The count has to differ from the short row's length for this to show, which is
why the grid has three rows. With two rows of two it would read exactly as many
values as exist and look perfectly correct.

Note that `.at()` is what made this visible. With `grid[row][col]` there would be
no check, no exception and no message — just a read past the end of the second
row, which is undefined behaviour and would probably have printed a plausible
number.

That is the argument for `.at()` while learning: it turns a silent wrong answer
into a message naming both numbers.

</details>

:::keypoints
- The body runs rows times columns; the inner loop restarts on every outer pass.
- `grid.size()` is the row count; use `grid[row].size()` for the width.
- Make the innermost loop walk the contiguous dimension — the nesting order
  affects speed.
- A `vector<vector<T>>` is one allocation per row and is not a rectangle in
  memory.
- C++ permits shadowing an outer loop counter; `-Wshadow` reports it.
:::
