---
title: Java break and continue
description: How break leaves a loop early, why continue is not the same as skipping a line, and the labelled break that is the one way out of nested loops.
kind: lesson
track: java
block: B · Control flow
order: 12
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: break ends the loop it is in immediately. continue abandons the current pass and goes to the next one. Both affect only the innermost loop, and a label is the way to break out of an outer loop without inventing a flag variable.
faq:
  - question: Does break leave every loop it is nested in?
    answer: No, only the innermost one. Control continues in the loop outside it, which is why a search through a grid that breaks on a match carries on searching the remaining rows unless the break is labelled.
  - question: Is continue safe in a while loop?
    answer: Only if the counter has already been advanced. A for loop runs its step after a continue; a while loop has no step, so a continue placed before the line that advances the counter skips it and the loop never ends.
  - question: Are labels the same as goto?
    answer: No. A label names a loop, and break or continue may only name a loop that encloses them, so control can only ever leave or restart that loop. It cannot jump forwards, backwards, or into a block from outside.
  - question: Should I avoid break entirely?
    answer: No. A break that ends a search the moment it succeeds is clearer than a condition carrying both the search and its answer. What is worth avoiding is several breaks scattered through a long body, where the reasons to stop become hard to collect.
  - question: What does break do inside a switch?
    answer: It ends the switch, not the loop around it. In a classic switch inside a loop you therefore cannot break out of the loop from a case; use a label, or return, or restructure.
---

`break` ends the loop now. `continue` ends this pass and starts the next one.

```java Searching.java
public class Searching {
    public static void main(String[] args) {
        String[] names = {"ana", "bo", "cy", "dee"};

        for (String name : names) {
            System.out.println("checking " + name);
            if (name.equals("cy")) {
                System.out.println("found it");
                break;
            }
        }

        System.out.println("after the loop");
    }
}
```

```output
checking ana
checking bo
checking cy
found it
after the loop
```

`dee` was never checked. That is the point of a search: once the answer is known,
the remaining work is waste.

## continue skips the rest of the pass

```java Filtering.java
public class Filtering {
    public static void main(String[] args) {
        int[] readings = {12, -1, 7, -1, 19};
        int total = 0;

        for (int reading : readings) {
            if (reading < 0) {
                continue;
            }
            total += reading;
            System.out.println("added " + reading);
        }

        System.out.println("total " + total);
    }
}
```

```output
added 12
added 7
added 19
total 38
```

Everything below the `continue` is skipped for that pass only; the loop itself
carries on. The same filtering can always be written as an `if` wrapping the
body instead, and for a short body that is usually clearer. `continue` earns its
place when there are several reasons to skip and the real work is long: four
guard clauses at the top read better than four levels of nesting.

## Why it works

Both statements jump within the loop's own machinery, and **both apply to the
innermost loop only**. That is the fact behind nearly every surprise here.

```java Grid.java
public class Grid {
    public static void main(String[] args) {
        for (int row = 1; row <= 3; row++) {
            for (int col = 1; col <= 3; col++) {
                if (col == 2) {
                    break;
                }
                System.out.println("row " + row + ", col " + col);
            }
        }
    }
}
```

```output
row 1, col 1
row 2, col 1
row 3, col 1
```

The `break` ended the inner loop three separate times. The outer loop never
noticed: it ran all three of its passes, and each one started a fresh inner loop
that broke again immediately.

`continue` differs between the two loop kinds in one way worth knowing. In a
`for` loop, `continue` jumps to the **step** — `i++` still runs — so the loop
advances normally. In a `while` loop there is no step, so a `continue` placed
above the line that advances the counter skips that line, the condition reads the
same value as before, and the loop spins for ever. This is the most common way a
`continue` hangs a program, and converting the loop to a `for` makes it
impossible.

## Labelled break

When the loop you want to leave is not the innermost one, name it:

```java Grid.java
public class Grid {
    public static void main(String[] args) {
        search:
        for (int row = 0; row < 3; row++) {
            for (int col = 0; col < 3; col++) {
                if (row * col == 4) {
                    System.out.println("found at " + row + "," + col);
                    break search;
                }
                System.out.println("checked " + row + "," + col);
            }
        }

        System.out.println("done");
    }
}
```

```output
checked 0,0
checked 0,1
checked 0,2
checked 1,0
checked 1,1
checked 1,2
checked 2,0
checked 2,1
found at 2,2
done
```

A label is an identifier and a colon in front of a loop. `break search;` leaves
*that* loop, however deep inside it you are, and control continues after it.
`continue search;` exists too and starts that loop's next pass.

This is not a `goto`. A label may only name a loop that encloses the statement,
so the only thing it can express is "leave this enclosing loop" or "restart it" —
there is no way to jump forwards, or into a block from outside it.

The alternative people reach for first is a flag:

```java Grid.java
public class Grid {
    public static void main(String[] args) {
        boolean found = false;

        for (int row = 0; row < 3 && !found; row++) {
            for (int col = 0; col < 3; col++) {
                if (row * col == 4) {
                    System.out.println("found at " + row + "," + col);
                    found = true;
                    break;
                }
            }
        }

        System.out.println("found: " + found);
    }
}
```

```output
found at 2,2
found: true
```

It works, and it costs a variable, an extra condition in the header and a reader's
attention at three separate places. For a search of two or three levels, the
label says the same thing in one word. For anything deeper, the honest answer is
usually that the search wants to be its own method, where `return` ends
everything at once.

## Returning instead

Inside a method whose whole job is the search, `return` is simpler than either:

```java Grid.java
public class Grid {
    static String findProduct(int target) {
        for (int row = 0; row < 3; row++) {
            for (int col = 0; col < 3; col++) {
                if (row * col == target) {
                    return row + "," + col;
                }
            }
        }
        return "not found";
    }

    public static void main(String[] args) {
        System.out.println(findProduct(4));
        System.out.println(findProduct(7));
    }
}
```

```output
2,2
not found
```

No label, no flag, and the "not found" case is stated once at the bottom where it
cannot be forgotten.

## Common mistakes

**Expecting `break` to leave both loops.** It leaves one. The outer loop keeps
going, and a search that has already succeeded quietly keeps searching.

**`continue` in a `while` loop above the counter.** The counter never advances
and the loop never ends.

**`break` inside a `switch` inside a loop.** The `break` belongs to the `switch`.
The loop continues, and nothing warns you.

**Unreachable code after `break`.** A statement directly after a `break` in the
same block fails to compile with `unreachable statement`, which is the compiler
catching a logic slip for you.

**Using a flag where a label or a method would do.** The flag has to be declared,
set, and tested, and each of the three is somewhere else in the file.

## Practice

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        for (int i = 1; i <= 5; i++) {
            if (i == 3) {
                continue;
            }
            if (i == 5) {
                break;
            }
            System.out.println(i);
        }
    }
}
```

<details><summary>Which numbers print?</summary>

```output
1
2
4
```

`3` is skipped by the `continue`, and `5` ends the loop before the `println` is
reached. The pass for `i == 5` therefore produced nothing at all — a `break`
abandons the rest of its pass just as a `continue` does, it simply does not come
back.

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        int[][] grid = {{1, 2}, {3, 4}};
        int target = 3;

        for (int[] row : grid) {
            for (int value : row) {
                if (value == target) {
                    System.out.println("found " + target);
                    break;
                }
                System.out.println("not " + value);
            }
        }
    }
}
```

<details><summary>What prints after "found 3"?</summary>

```output
not 1
not 2
found 3
```

Nothing more, and that is luck rather than correctness.

The `break` left the inner loop, and the outer loop went on to its next pass —
but `{3, 4}` was already the last row, so there was nothing left to iterate. Add
a third row and the search would carry on through it, printing `not 5` and
`not 6` after having already announced that it found the target.

A search that is correct only because the match happened to be in the last row
is the kind of bug that appears when the data grows. `break search;` on a label,
or a method with a `return`, is correct whatever the data does.

</details>
