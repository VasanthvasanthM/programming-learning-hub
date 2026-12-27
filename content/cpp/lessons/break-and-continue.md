---
title: C++ break and continue
description: How break leaves a loop, why continue in a while loop can hang, and why C++ has no labelled break — with the three things people use instead.
kind: lesson
track: cpp
block: B · Control flow
order: 12
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-27
answer: break ends the loop it is in and continue starts the next pass. Both affect the innermost loop only, and C++ has no labelled break — so leaving nested loops means a flag, a function with return, or an algorithm.
faq:
  - question: Does C++ have a labelled break?
    answer: No. Java and several other languages do; C++ does not. The usual replacements are extracting the search into a function and returning, or using a standard algorithm.
  - question: Is goto ever acceptable for this?
    answer: It is the one use that still has defenders — a forward goto out of nested loops to a cleanup label. Most codebases ban it anyway, and a function with return reads better.
  - question: Why can continue hang a while loop?
    answer: Because a while loop has no step. A continue placed above the line that advances the counter skips it, so the condition reads the same value for ever.
  - question: Does continue skip the for loop's step?
    answer: No. In a for loop, continue jumps to the step, so i++ still runs. That is the difference from while, and it is why converting the loop fixes the hang.
  - question: What does break do inside a switch inside a loop?
    answer: It ends the switch, not the loop. To leave the loop from a case you need a flag, a return, or a goto.
---

`break` ends the loop now. `continue` ends this pass and starts the next.

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> names{"ana", "bo", "cy", "dee"};

    for (const auto& name : names) {
        std::cout << "checking " << name << '\n';
        if (name == "cy") {
            std::cout << "found it\n";
            break;
        }
    }

    std::cout << "after the loop\n";
}
```

```output
checking ana
checking bo
checking cy
found it
after the loop
```

`dee` was never checked. Once the answer is known, the rest is waste.

## continue

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> readings{12, -1, 7, -1, 19};
    int total = 0;

    for (int reading : readings) {
        if (reading < 0) {
            continue;
        }
        total += reading;
        std::cout << "added " << reading << '\n';
    }

    std::cout << "total " << total << '\n';
}
```

```output
added 12
added 7
added 19
total 38
```

Everything below the `continue` is skipped for that pass only.

## continue in a while loop

This is the difference that matters.

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> readings{12, -1, 7};
    std::size_t index = 0;
    int total = 0;

    while (index < readings.size()) {
        int reading = readings[index];
        ++index;

        if (reading < 0) {
            continue;
        }
        total += reading;
    }

    std::cout << "total " << total << '\n';
}
```

```output
total 19
```

The `++index` is **above** the `continue` on purpose.

Move it to the bottom of the body and the loop never advances past the −1: the
`continue` skips the increment, the condition reads the same index, and the
program hangs. A `for` loop cannot make this mistake, because `continue` jumps to
its step.

## C++ has no labelled break

Java has `break search;`. C++ does not, and that is the main practical difference
in this lesson.

```cpp main.cpp
#include <iostream>

int main() {
    for (int row = 1; row <= 3; ++row) {
        for (int col = 1; col <= 3; ++col) {
            if (col == 2) {
                break;
            }
            std::cout << "row " << row << ", col " << col << '\n';
        }
    }
}
```

```output
row 1, col 1
row 2, col 1
row 3, col 1
```

The `break` ended the inner loop three separate times. The outer loop ran all
three of its passes.

### Replacement 1 · a function with return

```cpp main.cpp
#include <iostream>
#include <optional>
#include <string>

std::optional<std::string> findProduct(int target) {
    for (int row = 0; row < 3; ++row) {
        for (int col = 0; col < 3; ++col) {
            if (row * col == target) {
                return std::to_string(row) + "," + std::to_string(col);
            }
        }
    }
    return std::nullopt;
}

int main() {
    std::cout << findProduct(4).value_or("not found") << '\n';
    std::cout << findProduct(7).value_or("not found") << '\n';
}
```

```output
2,2
not found
```

`return` leaves both loops and the function at once. This is the best replacement
in nearly every case: the search gets a name, the not-found case is stated once,
and `std::optional` makes the absence part of the type.

### Replacement 2 · a flag

```cpp main.cpp
#include <iostream>

int main() {
    bool found = false;

    for (int row = 0; row < 3 && !found; ++row) {
        for (int col = 0; col < 3; ++col) {
            if (row * col == 4) {
                std::cout << "found at " << row << ',' << col << '\n';
                found = true;
                break;
            }
        }
    }

    std::cout << "found: " << found << '\n';
}
```

```output
found at 2,2
found: 1
```

It works, and it costs a variable, an extra condition in the header and a
reader's attention in three places.

### Replacement 3 · an algorithm

```cpp main.cpp
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<std::vector<int>> grid{{1, 2, 3}, {4, 5, 6}, {7, 8, 9}};

    auto row = std::find_if(grid.begin(), grid.end(), [](const auto& r) {
        return std::find(r.begin(), r.end(), 5) != r.end();
    });

    if (row != grid.end()) {
        std::cout << "found in row " << (row - grid.begin()) << '\n';
    }

    std::cout << std::count_if(grid.begin(), grid.end(), [](const auto& r) {
        return r.front() % 2 == 1;
    }) << " rows start with an odd number\n";
}
```

```output
found in row 1
2 rows start with an odd number
```

`std::find_if` and `std::count_if` say what you are looking for rather than how to
walk the structure. Where a standard algorithm fits, it is shorter than any loop
and has no break to get wrong.

### What about goto?

```cpp main.cpp
#include <iostream>

int main() {
    for (int row = 0; row < 3; ++row) {
        for (int col = 0; col < 3; ++col) {
            if (row * col == 4) {
                std::cout << "found at " << row << ',' << col << '\n';
                goto done;
            }
        }
    }

done:
    std::cout << "after both loops\n";
}
```

```output
found at 2,2
after both loops
```

It compiles, it works, and it is the one use of `goto` that still has defenders —
a forward jump out of nested loops to a label just after them.

Most codebases ban it anyway, and the function-with-return version is clearer. It
is here because you will meet it in older code and should recognise what it is
doing.

## Why it works

`break` and `continue` are jumps within one loop's own machinery, and the
compiler attaches them to the **innermost** enclosing loop or `switch`. There is
no syntax for naming an outer one, so there is nothing for the compiler to attach
them to.

The difference between the two loop kinds comes from where `continue` jumps:

| Loop | `continue` jumps to |
| --- | --- |
| `for` | the **step**, so `++i` runs |
| `while` | the **condition**, so nothing advances |
| `do-while` | the condition at the bottom |
| range-`for` | the next element, always safe |

The range-based for is the safest of the four, because its advance is part of the
rewriting rather than something you wrote.

One more interaction worth knowing: a `break` inside a `switch` belongs to the
`switch`.

```cpp main.cpp
#include <iostream>

int main() {
    for (int i = 1; i <= 4; ++i) {
        switch (i) {
            case 2:
                std::cout << "two, breaking the switch not the loop\n";
                break;
            default:
                std::cout << i << '\n';
        }
    }
}
```

```output
1
two, breaking the switch not the loop
3
4
```

The loop carried on to 4. Nothing warns about this, and it is why a `switch`
inside a loop usually wants its cases to `return` or set a flag.

## Common mistakes

**Expecting `break` to leave both loops.** It leaves one, and C++ has no label.

**`continue` in a `while` loop above the counter.** The loop never advances.

**`break` inside a `switch` inside a loop.** It ends the switch.

**A flag where a function would do.** Three places to read instead of one.

**Code straight after `break` in the same block.** `-Wall` reports it as
unreachable.

**Reaching for `goto` first.** Try `return` from a named function instead.

## Practice

```cpp main.cpp
#include <iostream>

int main() {
    for (int i = 1; i <= 5; ++i) {
        if (i == 3) {
            continue;
        }
        if (i == 5) {
            break;
        }
        std::cout << i << ' ';
    }
    std::cout << '\n';
}
```

<details><summary>Which numbers print?</summary>

```output
1 2 4 
```

`3` is skipped by the `continue` and `5` ends the loop before the output.

So the pass for `i == 5` produced nothing: a `break` abandons the rest of its
pass as well, it just does not come back.

</details>

```cpp main.cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<std::vector<int>> grid{{1, 2}, {3, 4}};
    int target = 3;
    int checked = 0;

    for (const auto& row : grid) {
        for (int value : row) {
            ++checked;
            if (value == target) {
                std::cout << "found " << target << '\n';
                break;
            }
        }
    }

    std::cout << checked << " values examined\n";
}
```

<details><summary>How many values are examined after the match is found?</summary>

```output
found 3
3 values examined
```

Three — and the match was the third, so nothing extra happened **here**.

That is luck. The `break` left the inner loop and the outer loop went on to its
next pass; `{3, 4}` was simply the last row, so there was nothing left to visit.

Add a third row and the search carries on through it, examining more values after
announcing that it already found the target. The counter is in the example
precisely so that the waste is visible rather than assumed.

</details>

:::keypoints
- `break` and `continue` apply to the innermost loop only.
- C++ has **no labelled break** — use a function with `return`, a flag, or an
  algorithm.
- `continue` in a `for` loop runs the step; in a `while` loop it does not, which
  can hang.
- `break` inside a `switch` ends the switch, not the loop around it.
- A forward `goto` out of nested loops is legal and usually worse than a
  function.
:::
