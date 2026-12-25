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

`print()` shows something to a person. For your first weeks it is also how you see
what your code is doing.

## Printing

:::syntax
```python
print(value, ..., sep=" ", end="\n")
```

`sep` goes between the values. `end` goes after the last one.
:::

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

Two defaults worth knowing now:

- `print` puts a **space** between the values you give it.
- `print` ends with a **newline**, unless you change `end=`.

## Building text with f-strings

Put an `f` before the quote, then put values inside braces:

:::syntax
```python
f"text {value} more text {value:spec}"
```
:::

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

The part after the colon is a **format spec**. The ones you will actually use:

| Spec | Means | `f"{3.14159:spec}"` |
| --- | --- | --- |
| `.2f` | Two decimal places | `3.14` |
| `>8` | Right-align in 8 characters | `  3.14159` |
| `<8` | Left-align in 8 characters | `3.14159 ` |
| `,` | Thousands separators | `f"{1234567:,}"` → `1,234,567` |
| `.1%` | As a percentage | `f"{0.256:.1%}"` → `25.6%` |

:::tip
`f"{name=}"` prints `name='ana'` — the expression **and** its value. It is the
fastest debugging print there is.
:::

## Reading input

`input()` prints its prompt, waits for a line to be typed, and returns what was
typed — **always as a string**.

```python
age = input("Your age: ")
print(type(age))
```

Type `30` at that prompt and you get `<class 'str'>`, not `<class 'int'>`. To do
arithmetic, convert it yourself:

```python
raw = "30"                 # what input() would have returned
age = int(raw)
print(age + 1)
```

```output
31
```

| What you want | What to write |
| --- | --- |
| Text | `input("Name: ")` |
| A whole number | `int(input("Age: "))` |
| A decimal number | `float(input("Price: "))` |
| A yes/no answer | `input("ok? ").strip().lower() == "y"` |

## Why it works

`input()` reads a line of **characters** from the keyboard. Characters are not
numbers: the digit `3` is a symbol, and whether `"30"` means a quantity, a street
number or part of a password is something only your program knows.

Languages that guess cause a worse problem than this inconvenience. If `"30" + 1`
silently became `31`, then `"3a" + 1` would have to mean something too — and those
rules get strange fast.

Python's answer is to make you say what you meant, once, with `int(...)`, and to
raise a clear error when the text is not a number at all:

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

| Mistake | What happens | The fix |
| --- | --- | --- |
| Arithmetic straight on `input()` | `input("n: ") * 2` repeats the text — `"5" * 2` is `"55"` | Convert first: `int(input("n: ")) * 2` |
| Converting text that is not a number | `ValueError: invalid literal for int() with base 10` | Check before converting, or catch it — see the try/except lesson |
| Confusing `print` with `return` | The function shows a value but hands `None` to its caller | `return` the value if the code needs it; `print` is only for people |
| Forgetting the `f` | `print("{name}")` prints the braces literally | The `f` before the opening quote is what makes braces placeholders |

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

:::keypoints
- `print()` separates values with a space and ends with a newline — change both with `sep=` and `end=`.
- An f-string builds text with values inside it; `:.2f` and `:,` cover most formatting you need.
- `input()` **always** returns a string, even when the person typed digits.
- Convert with `int()` or `float()`, and be ready for `ValueError`.
:::
