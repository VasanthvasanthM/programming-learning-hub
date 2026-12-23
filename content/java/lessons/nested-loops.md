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
answer: A nested loop runs its inner loop from the beginning on every pass of the outer one, so the body runs rows times columns. That multiplication is both how a grid is walked and why two nested loops over the same list get slow long before the list looks big.
faq:
  - question: How many times does the body run?
    answer: The product of the two counts. Three outer passes over four inner passes is twelve, not seven. The inner loop restarts from its first value each time the outer loop advances.
  - question: Why does my inner loop only run once?
    answer: Usually because its counter was declared outside both loops, so it keeps the value that ended the first pass and the condition is already false. Declare each counter in its own for header.
  - question: Can I use the same variable name in both loops?
    answer: Not nested — the inner declaration would shadow the outer one, and Java rejects that for local variables. Two loops side by side may both use i, because the first one's scope has ended before the second begins.
  - question: Is a nested loop always slow?
    answer: No. It is slow when both loops grow with the same input, because the work grows with the square. A loop over a fixed seven columns inside a loop over a million rows is linear and perfectly fine.
  - question: How do I avoid a nested loop over one list?
    answer: Usually with a HashSet or a HashMap. Looking for pairs by comparing everything with everything is quadratic; recording what you have seen in a set and asking it once per element is linear.
---

A loop inside a loop. The inner one runs all the way through, from the top, on
every single pass of the outer one.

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

Six lines: three outer passes multiplied by two inner ones. The inner counter
went back to 1 each time, because `int inner = 1` is part of the inner loop's
header and runs whenever that loop starts.

## Counting the passes

Worth proving rather than assuming, because this number is what decides whether a
nested loop is a good idea:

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

This is what nested loops are actually for. A `int[][]` is an array whose elements
are themselves arrays, so it takes two indexes and two loops.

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

Two details carry the whole pattern. `grid.length` is the number of **rows**,
because the outer array's elements are rows. `grid[row].length` is the width of
*that* row — asked per row, not once, because Java's rows are independent arrays
and need not be the same length. And `System.out.println()` sits in the outer
loop, so the line break happens once per row rather than once per cell.

The enhanced for says the same thing with no indexes at all, which is why it is
the better choice whenever the position does not matter:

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

There is no special "nested loop" construct. The inner loop is simply a statement
in the outer loop's body, and a loop as a statement does what any loop does:
initialise, test, run, step, repeat until false. Running it again means
initialising again.

That is why the counts multiply, and the multiplication is the thing to watch.
Four rows by twenty-five columns is a hundred; a hundred by a hundred is ten
thousand. When both bounds grow with the same input, the work grows with its
square:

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

A hundred times more items, ten thousand times more work. Note `j = i + 1`
rather than `j = 0`: starting the inner loop after the outer one's position is
the standard way to consider each *pair* once instead of twice, and it halves the
count without changing its shape.

A nested loop whose inner bound is a constant — seven days, twelve months, four
quarters — has no such problem. It is the shared input that makes the difference,
not the nesting.

## Patterns, and why they are a classic exercise

Printing a triangle is the shortest exercise that forces you to make the inner
bound depend on the outer counter:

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

`star < row` is the only interesting character in it. With the inner bound fixed
you get a rectangle; with it tied to the outer counter you get a shape, and the
same trick draws every pattern of this kind.

## Common mistakes

**Declaring the inner counter outside both loops.** It keeps the value that ended
the first pass, so the second pass finds the condition already false and the
inner loop runs once and never again.

**Using `grid.length` for the column count.** That is the number of rows. The
width of a row is `grid[row].length`, and asking per row is what makes a ragged
array work.

**Putting the `println` in the inner loop.** Every cell goes on its own line and
the shape disappears.

**Expecting `break` to leave both loops.** It leaves the inner one; the outer one
carries on. Lesson 12 covers the label that does what you meant.

**Reusing `i` in both headers.** The inner declaration shadows the outer one and
Java refuses it: `variable i is already defined in method main`.

**Comparing every element with every other to find duplicates.** It is correct
and quadratic. A `HashSet` answers the same question in one pass, and lesson 20
shows how.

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
1 and 2 found `i < 3` already false and their inner loops ran zero times.

Nothing is wrong as far as the compiler is concerned — this is a legal loop that
simply does not do what the shape of the code suggests. It is the reason the
counter belongs in the header: `for (int i = 0; ...)` cannot carry a value from
one pass to the next.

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

Four — two words multiplied by two marks. The inner loop completes for each
word, so the marks vary fastest and the words vary slowest.

That ordering is a reliable rule for any nested loop: the innermost loop is the
one that changes most often, exactly like the last digit of a counter. Swapping
the two loops would print `ana! bo! ana? bo?` — the same four items in a
different order.

Note also that `word + mark` concatenates because the left side is a String;
`mark + word` would too, but `'!' + '?'` on its own would add their numeric codes
rather than joining them, which is lesson 8's rule showing up again.

</details>
