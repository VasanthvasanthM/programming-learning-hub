---
title: Java nested loops
description: How many times the inner loop really runs, how to walk a two-dimensional array, and why a nested loop over the same data gets slow so quickly.
kind: lesson
track: java
block: B · Control flow
order: 13
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A nested loop runs its inner loop from the beginning on every pass of the outer one. So the body runs rows times columns. That multiplication is how a grid is walked, and why two nested loops over one list get slow.
faq:
  - question: How many times does the body run?
    answer: The two counts multiplied. Three outer passes over four inner passes is twelve, not seven.
  - question: Why does my inner loop only run once?
    answer: Usually because its counter was declared outside both loops, so it keeps its last value and the condition is already false.
  - question: Can I use the same variable name in both loops?
    answer: Not when nested — Java rejects it. Two loops side by side may both use i, because the first one's scope has ended.
  - question: Is a nested loop always slow?
    answer: No. It is slow when both loops grow with the same input. A loop over seven days inside a loop over a million rows is fine.
  - question: How do I avoid a nested loop over one list?
    answer: Usually with a HashSet or a HashMap. Record what you have seen and ask the set once per element, instead of comparing everything with everything.
---

A loop inside a loop. The inner one runs all the way through on every pass of the
outer one.

```java Nested.java
public class Nested {
    public static void main(String[] args) {
        for (int outer = 1; outer <= 3; outer++) {
            for (int inner = 1; inner <= 2; inner++) {
                System.out.println("outer " + outer + ", inner " + inner);
            }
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

Six lines: three outer passes times two inner ones.

The inner counter went back to 1 each time, because `int inner = 1` is part of the
inner loop's header and runs whenever that loop starts.

**The cost**

| Items | Passes (two nested loops) |
| --- | --- |
| 100 | 10,000 |
| 1,000 | 1,000,000 |
| 100,000 | 10,000,000,000 |

| For a 2D array | Use |
| --- | --- |
| Number of rows | `grid.length` |
| Number of columns in row `r` | `grid[r].length` |

:::tip
Comparing every element with every other to find duplicates is correct and
quadratic. A `HashSet` answers it in one pass.
:::

## Counting the passes

```java Nested.java
public class Nested {
    public static void main(String[] args) {
        int bodyRuns = 0;
        int innerStarts = 0;

        for (int row = 0; row < 4; row++) {
            innerStarts++;
            for (int col = 0; col < 25; col++) {
                bodyRuns++;
            }
        }

        System.out.println("inner loop started " + innerStarts + " times");
        System.out.println("body ran " + bodyRuns + " times");
    }
}
```

```output
inner loop started 4 times
body ran 100 times
```

## A two-dimensional array

This is what nested loops are for. An `int[][]` is an array whose elements are
arrays, so it takes two indexes and two loops.

```java Grid.java
public class Grid {
    public static void main(String[] args) {
        int[][] grid = {
            {1, 2, 3},
            {4, 5, 6},
        };

        for (int row = 0; row < grid.length; row++) {
            for (int col = 0; col < grid[row].length; col++) {
                System.out.print(grid[row][col] + " ");
            }
            System.out.println();
        }
    }
}
```

```output
1 2 3 
4 5 6 
```

Three details carry the whole pattern:

- `grid.length` is the number of **rows**
- `grid[row].length` is the width of *that* row, asked per row, because rows can
  have different lengths
- `System.out.println()` sits in the outer loop, so the line break happens once
  per row

The enhanced for says the same with no indexes:

```java Grid.java
public class Grid {
    public static void main(String[] args) {
        int[][] grid = {
            {1, 2, 3},
            {4, 5, 6},
        };

        for (int[] row : grid) {
            for (int value : row) {
                System.out.print(value + " ");
            }
            System.out.println();
        }
    }
}
```

```output
1 2 3 
4 5 6 
```

## Why it works

There is no special "nested loop" construct. The inner loop is just a statement
in the outer loop's body. Running it again means starting it again, counter and
all.

So the counts multiply. Four rows by twenty-five columns is a hundred. A hundred
by a hundred is ten thousand.

When both bounds grow with the same input, the work grows with its square:

```java Pairs.java
public class Pairs {
    static int comparisons(int size) {
        int count = 0;
        for (int i = 0; i < size; i++) {
            for (int j = i + 1; j < size; j++) {
                count++;
            }
        }
        return count;
    }

    public static void main(String[] args) {
        for (int size : new int[]{10, 100, 1000, 10000}) {
            System.out.println(size + " items needs " + comparisons(size) + " comparisons");
        }
    }
}
```

```output
10 items needs 45 comparisons
100 items needs 4950 comparisons
1000 items needs 499500 comparisons
10000 items needs 49995000 comparisons
```

A hundred times more items, ten thousand times more work.

`j = i + 1` rather than `j = 0` considers each pair once instead of twice. That
halves the count without changing the shape.

A nested loop whose inner bound is a constant — seven days, twelve months — has no
such problem. It is the shared input that matters, not the nesting.

## Patterns

Printing a triangle is the shortest exercise that ties the inner bound to the
outer counter.

```java Triangle.java
public class Triangle {
    public static void main(String[] args) {
        for (int row = 1; row <= 4; row++) {
            for (int star = 0; star < row; star++) {
                System.out.print("*");
            }
            System.out.println();
        }
    }
}
```

```output
*
**
***
****
```

`star < row` is the only interesting part. A fixed inner bound gives a rectangle;
tying it to the outer counter gives a shape.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Declaring the inner counter outside both loops | It keeps its last value, so the inner loop runs once | Declare it in the inner header |
| `grid.length` for the column count | That is the number of **rows** | `grid[r].length` |
| The `println` inside the inner loop | Every cell goes on its own line | Put it in the outer loop |
| Expecting `break` to leave both loops | It leaves the inner one | A labelled break |
| Reusing `i` in both headers | `variable i is already defined` | Different names |
| Comparing every pair to find duplicates | Quadratic | A `HashSet` |

## Practice

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        int i = 0;

        for (int row = 0; row < 3; row++) {
            for (; i < 3; i++) {
                System.out.println("row " + row + ", i " + i);
            }
        }

        System.out.println("finished with i = " + i);
    }
}
```

<details><summary>The inner counter is declared outside. How many lines print?</summary>

```output
row 0, i 0
row 0, i 1
row 0, i 2
finished with i = 3
```

Three, not nine. `i` reached 3 during the first row and was never reset, so rows
1 and 2 found `i < 3` already false.

Nothing is wrong as far as the compiler is concerned. This is a legal loop that
does not do what its shape suggests — which is why the counter belongs in the
header.

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        String[] words = {"ana", "bo"};
        char[] marks = {'!', '?'};

        for (String word : words) {
            for (char mark : marks) {
                System.out.print(word + mark + " ");
            }
        }
        System.out.println();
    }
}
```

<details><summary>How many items print, and in what order?</summary>

```output
ana! ana? bo! bo? 
```

Four — two words times two marks.

The inner loop finishes for each word, so the marks change fastest and the words
change slowest. That holds for any nested loop: the innermost loop is the one that
changes most often, like the last digit of a counter.

Swapping the loops would print `ana! bo! ana? bo?`.

</details>

:::keypoints
- The inner loop runs in full for every pass of the outer one, so passes multiply.
- `grid.length` is rows; `grid[r].length` is that row's columns.
- Declare each counter in its own loop header.
- A labelled break is how you leave both loops at once.
- A nested scan for duplicates should be a `HashSet` lookup.
:::
