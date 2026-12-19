---
title: Python variables
description: What a Python variable really is, why assignment never copies a value, and the two bugs that follow from that — with runnable examples.
kind: lesson
track: python
block: A · Getting started
order: 3
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A variable in Python is a name pointing at an object, not a box holding a value. Assignment makes a name point somewhere; it never copies what is there. Almost every surprising thing about Python variables follows from that one sentence.
faq:
  - question: Do I have to declare the type of a variable?
    answer: No. The object carries the type, not the name, so the same name can point at a number and later at a string. You can add a type hint such as count: int = 0 for readers and tools, but Python does not enforce it at runtime.
  - question: What is the difference between = and ==?
    answer: A single = makes a name point at an object. A double == asks whether two objects have the same value. Using = where you meant == is a syntax error inside an if, which is Python saving you from a bug that C programmers still hit.
  - question: Why did changing one list change another?
    answer: Because both names point at the same list. Assignment copied the arrow, not the list. Use b = a.copy() when you want a second list rather than a second name for the first one.
  - question: Can a variable name start with a number?
    answer: No. A name must start with a letter or an underscore, and after that may contain letters, digits and underscores. 2nd_place is a syntax error; place_2 is fine.
---

A variable is a **name that points at an object**. That is the whole model, and
holding it in your head correctly from lesson 3 will save you from a class of bug
that confuses people for years.

## Making one

```python variables.py
count = 3
name = "ana"
price = 19.99
ready = True

print(count, name, price, ready)
```

```output
3 ana 19.99 True
```

No declaration, no type, no `let` or `var`. The name on the left starts pointing at
the object on the right. If the name did not exist, it does now.

A name can point at something else later, including something of a different type:

```python
value = 10
value = "ten"
print(value)
```

```output
ten
```

The `10` was not changed into a string. The name simply stopped pointing at the
number and started pointing at the string.

## Why it works

Python keeps the type on the **object**, not on the name. `10` knows it is an
integer; `value` knows nothing at all — it is just a label.

This is why an assignment is cheap no matter how large the thing on the right is.
Assigning a million-item list does not copy a million items; it copies one arrow.

```python
a = [1, 2, 3]
b = a            # b points at the SAME list
b.append(4)
print(a)
```

```output
[1, 2, 3, 4]
```

`a` changed because there was only ever one list. If you want a second list, say so:

```python
a = [1, 2, 3]
b = a.copy()     # a new list with the same contents
b.append(4)
print(a, b)
```

```output
[1, 2, 3] [1, 2, 3, 4]
```

## Common mistakes

**`NameError: name 'total' is not defined`** — you used a name before any
assignment made it point at something. Usually a typo (`totol`), or a line that
assigns it sitting below the line that reads it.

**Two names, one list.** The example above. If a function "changed my list when I
did not ask it to", this is almost always why — you passed the name, so the
function got an arrow to your list, not a copy of it.

**Thinking `=` compares.** `if x = 3:` is a syntax error in Python, on purpose.
Comparison is `==`.

## Practice

Predict the output before you run each one.

```python
x = 5
y = x
x = 9
print(y)
```

<details><summary>Answer</summary>

`5`. `y` was pointed at the object `5`, and re-pointing `x` at `9` does not reach
`y`. Numbers are immutable, so there is no way for this one to surprise you.

</details>

```python
first = ["a"]
second = first
second += ["b"]
print(first)
```

<details><summary>Answer</summary>

`['a', 'b']`. `+=` on a list changes the list in place, and both names point at it.
Had it been `second = second + ["b"]`, a new list would have been built and `first`
would still be `['a']`.

</details>
