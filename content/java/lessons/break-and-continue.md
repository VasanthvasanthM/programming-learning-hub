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
answer: break ends the loop it is in. continue abandons the current pass and starts the next one. Both affect only the innermost loop, so a label is how you leave an outer loop without inventing a flag.
faq:
  - question: Does break leave every loop it is inside?
    answer: No, only the innermost one. The loop outside it carries on, which is why a search through a grid keeps searching unless the break is labelled.
  - question: Is continue safe in a while loop?
    answer: Only if the counter has already been advanced. A for loop still runs its step after a continue; a while loop has no step, so the loop can hang.
  - question: Are labels the same as goto?
    answer: No. A label names a loop you are already inside, so control can only leave that loop or restart it. There is no jumping forwards or into a block.
  - question: Should I avoid break?
    answer: No. A break that ends a search as soon as it succeeds is clear. What to avoid is several breaks scattered through a long body.
  - question: What does break do inside a switch?
    answer: It ends the switch, not the loop around it. To leave the loop from a case, use a label or return.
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

`dee` was never checked. Once the answer is known, the rest of the work is waste.

| Statement | Leaves |
| --- | --- |
| `break` | The innermost loop **or switch** |
| `continue` | The rest of this pass |
| `break label` | The labelled loop — both levels |
| `return` | The whole method |

:::warning
`break` inside a `switch` inside a loop ends the **switch**, not the loop. That
is the one that costs an afternoon.
:::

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

Everything below the `continue` is skipped for that pass only. The loop carries
on.

You can always write the same thing as an `if` around the body. For a short body
that is clearer. `continue` is worth it when there are several reasons to skip
and the real work is long.

## Why it works

Both statements jump inside the loop's own machinery, and **both apply to the
innermost loop only**.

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

The `break` ended the inner loop three separate times. The outer loop ran all
three of its passes, and each one started a fresh inner loop that broke again.

`continue` differs between the two loop kinds:

- in a `for` loop it jumps to the step, so `i++` still runs
- in a `while` loop there is no step, so a `continue` above the line that
  advances the counter skips it and the loop hangs

That is the most common way a `continue` freezes a program.

## Labelled break

When the loop you want to leave is not the innermost one, give it a name.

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

A label is a name and a colon in front of a loop. `break search;` leaves that
loop from any depth inside it. `continue search;` starts its next pass.

This is not a `goto`. A label can only name a loop you are already inside.

The usual alternative is a flag:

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

It works, and it costs a variable, an extra condition and a reader's attention in
three places. The label says it in one word.

## Returning instead

If the method's whole job is the search, `return` is simpler than either.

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

No label, no flag, and the "not found" case is stated once at the bottom.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `break` to leave both loops | It leaves one | A labelled break, or a method with `return` |
| `continue` above the counter in a `while` | The loop never ends | Increment first |
| `break` inside a `switch` inside a loop | It ends the switch | A label, or extract a method |
| Code straight after a `break` | Does not compile — unreachable statement | Delete it |
| A flag where a label or a method would do | Three places to read instead of one | Extract a method and `return` |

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

`3` is skipped by the `continue`. `5` ends the loop before the `println` is
reached.

So the pass for `i == 5` printed nothing. A `break` abandons the rest of its pass
too — it just does not come back.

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

Nothing more — but that is luck, not correctness.

The `break` left the inner loop, and the outer loop went on to its next pass.
`{3, 4}` was simply the last row, so there was nothing left.

Add a third row and the search would carry on through it, printing `not 5` and
`not 6` after announcing that it had found the target.

Use `break search;` on a label, or a method with a `return`.

</details>

:::keypoints
- `break` leaves the innermost loop **or switch**; `continue` ends only this pass.
- A labelled break is Java's way out of nested loops — Python and JavaScript have none.
- Extracting a method and returning is usually clearer than a label.
- In a `while`, the increment must come above any `continue`.
- Java refuses to compile unreachable code after a `break`.
:::
