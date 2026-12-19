---
title: break and continue
description: How to leave a loop early or skip one pass, which loop they apply to when loops are nested, and when a function with return is the better answer.
kind: lesson
track: python
block: B · Control flow
order: 12
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: break leaves the loop immediately; continue skips the rest of this pass and starts the next one. Both apply only to the innermost loop containing them, which is the detail that causes most confusion.
faq:
  - question: How do I break out of two loops at once?
    answer: Python has no labelled break. Move the loops into a function and use return, or set a flag the outer loop checks. The function is almost always the cleaner answer.
  - question: Does continue skip the counter increment in a while loop?
    answer: Yes, and that is a classic infinite loop. In a while loop, increment before the continue, or use a for loop where advancing is automatic.
  - question: What is the difference between break and return inside a loop?
    answer: break ends the loop and carries on with the code after it. return ends the whole function immediately, loop included, and hands a value back.
  - question: Is pass the same as continue?
    answer: No. pass does nothing at all and execution carries on to the next line in the same pass. continue abandons the rest of the pass and goes round again.
---

`break` leaves a loop. `continue` abandons the current pass and starts the next.

## break

```python search.py
names = ["ana", "ravi", "mei"]

for name in names:
    print("checking", name)
    if name == "ravi":
        print("found")
        break

print("done")
```

```output
checking ana
checking ravi
found
done
```

`mei` is never checked. The loop stopped the moment `break` ran, and execution
continued after the loop.

## continue

```python
for n in range(6):
    if n % 2 == 0:
        continue
    print(n)
```

```output
1
3
5
```

Each even number skipped the `print` and went straight to the next pass.

## They apply to the innermost loop only

```python
for row in range(3):
    for col in range(3):
        if col == 1:
            break
        print(row, col)
```

```output
0 0
1 0
2 0
```

The `break` ended the **inner** loop each time; the outer loop kept going. Python
has no labelled break, so to leave both, put them in a function:

```python
def find_pair(rows, cols, target):
    for row in range(rows):
        for col in range(cols):
            if row * col == target:
                return row, col
    return None

print(find_pair(4, 4, 6))
```

```output
(2, 3)
```

`return` leaves everything at once, and the function now has a name that says what
the nested loops were for.

## Why it works

`break` and `continue` act on the loop the interpreter is currently executing —
the innermost one enclosing the statement. There is no syntax to name an outer
loop, which is a deliberate omission: labelled jumps are the kind of thing that
makes control flow hard to follow, and extracting a function solves the problem
while also naming it.

The interaction with `while` is where `continue` bites:

```python
n = 0
seen = []
while n < 5:
    n += 1              # BEFORE the continue, on purpose
    if n == 3:
        continue
    seen.append(n)
print(seen)
```

```output
[1, 2, 4, 5]
```

Move `n += 1` below the `continue` and `n` stays 3 forever: the condition never
becomes false and the program hangs. In a `for` loop this cannot happen, because
advancing belongs to the loop rather than to your code.

## break with else

```python
for name in ["ana", "mei"]:
    if name == "ravi":
        print("found ravi")
        break
else:
    print("ravi is not in the list")
```

```output
ravi is not in the list
```

The `else` belongs to the `for`, not to an `if`, and runs only when no `break`
happened. It replaces the "found" flag variable you would otherwise write.

## Common mistakes

**Expecting `break` to leave both loops.** It leaves one. Use a function and
`return`.

**`continue` above the increment in a `while`.** Infinite loop, no error.

**Using `break` where `return` is clearer.** Inside a function whose whole job is
the search, `return` is shorter and ends the work properly.

**Confusing `pass` with `continue`.** `pass` is a placeholder that does nothing;
the rest of the body still runs.

## Practice

```python
result = []
for n in range(5):
    if n == 2:
        continue
    if n == 4:
        break
    result.append(n)
print(result)
```

<details><summary>Answer</summary>

`[0, 1, 3]`. 2 is skipped by `continue`, 4 ends the loop before it can be
appended, and the loop never reaches any value above 4.

</details>
