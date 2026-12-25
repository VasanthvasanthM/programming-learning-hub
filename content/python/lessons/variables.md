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

A variable is a **name that points at an object**.

That is the whole model. Hold it correctly from lesson 3 and you will skip a class
of bug that confuses people for years.

On this page you will learn how to:

- create a variable and change what it points at
- name one legally and readably
- tell `=` from `==`
- see why two names can share one list

## Making one

:::syntax
```python
name = value
```

The name goes on the left, the object on the right.
:::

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

Notice what is **not** there:

- no declaration
- no type
- no `let`, `var` or `const`

If the name did not exist, it does now. If it did, it now points somewhere else.

## Changing what a name points at

A name can point at a different object later, even one of a different type.

```python
value = 10
value = "ten"
print(value)
```

```output
ten
```

The `10` was not changed into a string. The name stopped pointing at the number
and started pointing at the string.

:::note
Python keeps the type on the **object**, not on the name. `10` knows it is an
integer. `value` knows nothing at all — it is just a label.
:::

## Naming rules

| Rule | Allowed | Not allowed |
| --- | --- | --- |
| Start with a letter or `_` | `place_2`, `_temp` | `2nd_place` |
| Letters, digits, `_` only | `user_name` | `user-name`, `user name` |
| Case matters | `age` and `Age` are two names | — |
| Not a keyword | `class_total` | `class`, `for`, `if` |

The convention is `lower_case_with_underscores`. It is not enforced, but every
Python code base you will read uses it.

:::tip
Name the thing, not the type. `users` beats `user_list`, and `total_price` beats
`tp`. You read a variable far more often than you type it.
:::

## Why it works

Assignment copies the **arrow**, never the object.

This explains the two things people find surprising:

- Assigning is cheap no matter how big the object is. Handing over a
  million-item list copies one arrow, not a million items.
- Two names can point at the same object, so changing it through one name
  shows up through the other.

```python
a = [1, 2, 3]
b = a            # b points at the SAME list
b.append(4)
print(a)
```

```output
[1, 2, 3, 4]
```

`a` changed because there was only ever one list. If you want a second list, ask
for one:

```python
a = [1, 2, 3]
b = a.copy()     # a new list with the same contents
b.append(4)
print(a, b)
```

```output
[1, 2, 3] [1, 2, 3, 4]
```

### Does this bite every type?

Only the ones you can change.

| Type | Changeable? | Can a shared name surprise you? |
| --- | --- | --- |
| `int`, `float`, `str`, `bool`, `tuple` | No | No |
| `list`, `dict`, `set` | Yes | Yes |

A number cannot be changed in place, so there is no way for two names pointing
at `5` to go wrong. A list can, so there is.

## Common mistakes

| What you wrote | What you see | The fix |
| --- | --- | --- |
| Used a name before assigning it | `NameError: name 'total' is not defined` | Assign it above the line that reads it, and check for a typo such as `totol` |
| `b = a` on a list, then changed `b` | `a` changed too | `b = a.copy()` |
| `if x = 3:` | `SyntaxError` | Comparison is `==`; `=` assigns |

:::warning
"A function changed my list when I did not ask it to" is almost always the second
row of that table. You passed the name, so the function received an arrow to
your list — not a copy of it.
:::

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
`y`. Numbers cannot be changed in place, so this one cannot surprise you.

</details>

```python
first = ["a"]
second = first
second += ["b"]
print(first)
```

<details><summary>Answer</summary>

`['a', 'b']`. `+=` on a list changes the list in place, and both names point at
it. Had it been `second = second + ["b"]`, a new list would have been built and
`first` would still be `['a']`.

</details>

:::keypoints
- A variable is a name pointing at an object, not a box holding a value.
- Assignment points the name somewhere. It never copies the object.
- The type lives on the object, so one name can point at a number and later at a string.
- Two names can share one list, dict or set — use `.copy()` when you want a second one.
- `=` assigns. `==` compares.
:::
