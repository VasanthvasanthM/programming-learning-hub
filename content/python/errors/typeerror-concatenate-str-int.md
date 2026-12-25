---
title: "TypeError: can only concatenate str (not \"int\") to str"
description: Why Python will not join text and a number with +, the f-string that replaces it, and the related errors with the same cause.
kind: error
track: python
slug: typeerror-concatenate-str-int
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: You used + between a string and a number. Python will not guess whether you meant text joining or arithmetic, so convert explicitly with str(n) — or better, use an f-string, which converts for you.
related:
  - valueerror-invalid-literal
  - nonetype-not-subscriptable
faq:
  - question: Why does Python not convert automatically?
    answer: Because + means two different things. If "3" + 1 quietly became "31", then "3" + 1 could equally have meant 4, and every ambiguity after that compounds. Refusing makes you say which you meant, once.
  - question: What is the shortest fix?
    answer: An f-string — f"Total: {n}". It converts every value with str() for you, reads in the order the text appears, and is faster than joining with +.
  - question: Why does "a" * 3 work when "a" + 3 does not?
    answer: Because multiplying a sequence by an integer is defined as repetition, which is unambiguous. Adding a number to a sequence has no single sensible meaning.
  - question: I get the reverse message about int and str. Same thing?
    answer: Yes — unsupported operand type(s) for +: 'int' and 'str' is the same mistake with the operands the other way round. The number is first, so Python reports int's failure to add a string.
---

```python total.py
count = 7
print("Total: " + count)
```

```output
Traceback (most recent call last):
  File "total.py", line 2, in <module>
    print("Total: " + count)
          ~~~~~~~~~~^~~~~~~
TypeError: can only concatenate str (not "int") to str
```

**At a glance**

| | |
| --- | --- |
| What it means | `+` was given a string on one side and a number on the other |
| Why not automatic | `"Total: " + 7` could mean text or a mistake, and Python will not guess |
| The fix | [An f-string, or `str()`](#the-fix) |
| The mirror image | [`7 + "a"` raises a different message](#the-same-error-the-other-way-round) |
| Where the number came from | [Usually a lookup or a calculation](#where-the-number-comes-from) |

## The fix

```python
count = 7

print(f"Total: {count}")            # best
print("Total: " + str(count))       # explicit
print("Total:", count)              # print adds a space
```

```output
Total: 7
Total: 7
Total: 7
```

The f-string wins: it converts for you, reads in order, and handles several
values without a chain of `+`.

## The same error, the other way round

```python
count = 7
try:
    print(count + " items")
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: unsupported operand type(s) for +: 'int' and 'str'
```

Different wording, same mistake. Which message you get depends on which operand
came first.

## Where the number comes from

Almost always from input, a file, or JSON — all of which hand you text:

```python
raw = "7"                            # as input() would give it
try:
    print(raw + 1)
except TypeError as error:
    print("TypeError:", error)

print(int(raw) + 1)                  # arithmetic
print(raw + "1")                     # joining
print(raw * 3)                       # repetition, not multiplication
```

```output
TypeError: can only concatenate str (not "int") to str
8
71
777
```

That last line is the one that causes silent bugs rather than errors: `"7" * 3`
is perfectly valid and gives `"777"`, so a missing `int()` around user input can
produce nonsense instead of a crash.

## Joining a list of numbers

```python
numbers = [1, 2, 3]

try:
    print(", ".join(numbers))
except TypeError as error:
    print("TypeError:", error)

print(", ".join(str(n) for n in numbers))
print(f"{numbers}")
print(f"{sum(numbers)} total")
```

```output
TypeError: sequence item 0: expected str instance, int found
1, 2, 3
[1, 2, 3]
6 total
```

A third wording of the same idea — `join` needs strings, and the generator
expression converts each one on the way in.

## Building a message from several values

```python
name, count, price = "pens", 3, 2.5

print(f"{count} x {name} at {price:.2f} = {count * price:.2f}")
```

```output
3 x pens at 2.50 = 7.50
```

Format specs do the rounding, so there is no need to convert anything by hand.

## How to fix it, in 20 seconds

1. Look at the `+` the traceback points at.
2. Decide which you meant: **text** or **arithmetic**.
3. Text → use an f-string. Arithmetic → wrap the text side in `int()` or
   `float()`.
4. If the value came from `input()`, a file or JSON, convert it **once** where
   it arrives rather than at every use.

:::keypoints
- `+` means "add" for numbers and "join" for strings; it refuses to mix them.
- `f"Total: {n}"` is the normal fix, and reads better than `str(n)` concatenation.
- `print("Total:", n)` needs no conversion at all — `print` handles the join.
- Joining a list of numbers needs `", ".join(str(n) for n in nums)`.
- The reverse order, `7 + "a"`, gives the message about `int` and `str` instead.
:::
