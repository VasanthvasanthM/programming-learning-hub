---
title: Printing and reading input
description: How print really works, f-strings for building text, and why input always hands you a string even when the person typed a number.
kind: lesson
track: python
block: A · Getting started
order: 5
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: print() writes to the screen and adds a newline; f-strings build text with values inside it. input() waits for a line to be typed and always returns a string, so convert it before doing arithmetic.
faq:
  - question: Why does input() give me a string when I typed a number?
    answer: Because a keyboard produces characters and Python will not guess what they mean. Wrap it yourself — int(input()) for a whole number, float(input()) for a decimal — and handle the case where the person typed something else.
  - question: How do I print without a newline?
    answer: Pass end="" — print("a", end="") leaves the cursor on the same line. You can give end any string, so end=" " separates with a space instead.
  - question: What is the difference between print and return?
    answer: print shows a value to a person; return hands a value back to the code that called the function. A function that prints but does not return gives None to its caller, which is a very common source of confusion.
  - question: Are f-strings better than format or percent?
    answer: Yes, for almost everything: they are shorter, they read in the order the text appears, and they are faster. The older styles still appear in existing code, so it is worth recognising them.
---

`print()` is how a program shows something to a person, and for the first weeks it
is also how you see what your code is doing.

## Printing

```python greet.py
print("Hello.")
print("a", "b", "c")            # several values, separated by a space
print("no newline — ", end="")
print("same line")
```

```output
Hello.
a b c
no newline — same line
```

Two details worth knowing now: `print` puts a space between the values you give
it, and ends with a newline unless you tell it otherwise with `end=`.

## Building text with f-strings

Put an `f` before the quote and you can place values inside the text with braces:

```python
name = "ana"
count = 3
price = 19.5

print(f"{name} has {count} items")
print(f"two plus two is {2 + 2}")
print(f"{price:.2f} and {count:>5}")
```

```output
ana has 3 items
two plus two is 4
19.50 and     3
```

The part after the colon is a format spec: `.2f` means two decimal places, `>5`
means right-align in five characters. You will mostly use `.2f`.

## Reading input

`input()` prints its prompt, waits for a line, and returns what was typed —
always as a string.

```python
age = input("Your age: ")
print(type(age))
```

Typing `30` at that prompt prints `<class 'str'>`, not `<class 'int'>`. To do
arithmetic, convert it yourself:

```python
raw = "30"                 # what input() would have returned
age = int(raw)
print(age + 1)
```

```output
31
```

## Why it works

`input()` reads a line of **characters** from the keyboard. Characters are not
numbers: the digit `3` is a symbol, and whether `"30"` means a quantity, a street
number or part of a password is something only your program knows.

Languages that guess cause a worse problem than this inconvenience. If `"30" + 1`
silently became `31`, then `"3a" + 1` would have to mean something too, and the
rules for that get strange quickly. Python's answer is to make you say what you
meant, once, with `int(...)` — and to raise a clear error when the text is not a
number at all:

```python
print(int("thirty"))
```

```output
Traceback (most recent call last):
  File "age.py", line 1, in <module>
    print(int("thirty"))
          ~~~^^^^^^^^^^
ValueError: invalid literal for int() with base 10: 'thirty'
```

## Common mistakes

**Doing arithmetic on input directly.** `input("n: ") * 2` repeats the text
instead of doubling the number — `"5" * 2` is `"55"`. Convert first.

**`ValueError: invalid literal for int() with base 10`** — the person typed
something that is not a whole number. Check before converting, or catch the error
(covered in the try/except lesson).

**Confusing `print` with `return`.** A function that prints its result still
returns `None` to whoever called it. If you want to use the value later, return it.

**Forgetting the `f`.** `print("{name}")` prints the braces literally. The `f`
before the opening quote is what makes them placeholders.

## Practice

```python
value = "7"
print(value * 3)
print(int(value) * 3)
```

<details><summary>Answer</summary>

`777` then `21`. Multiplying a string repeats it; multiplying an integer does
arithmetic. This is exactly the bug that arrives when `input()` is used without a
conversion.

</details>
