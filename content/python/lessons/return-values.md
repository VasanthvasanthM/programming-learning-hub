---
title: Return values
description: What return actually does, how to hand back several values at once, and why a function that prints is not the same as one that returns.
kind: lesson
track: python
block: D · Functions
order: 25
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: return hands a value back to the caller and ends the function immediately. A function with no return, or one that falls off the end, returns None — which is where a great many NoneType errors begin.
faq:
  - question: Can a function return several values?
    answer: It returns one object, but that object can be a tuple, which looks like several — return low, high. The caller usually unpacks it with low, high = f().
  - question: What is the difference between return and print?
    answer: print shows text to a person and gives the caller nothing. return gives the caller a value and shows nothing. A function meant to be used by other code should return.
  - question: Does code after a return ever run?
    answer: No. return exits the function at once, so any lines below it in the same branch are dead code. A finally block is the one exception — it runs on the way out.
  - question: Why does my function return None when it has a return?
    answer: Usually because the return is inside an if that did not run, so execution fell off the end. Make the final line an explicit return or raise.
---

`return` sends a value back to whoever called the function, and **ends the
function on the spot**.

| | `print` | `return` |
| --- | --- | --- |
| Shows text to a person | Yes | No |
| Gives the caller a value | No — `None` | Yes |
| Usable in an expression | No | Yes |
| Use for | Debugging, output to a user | Everything other code consumes |

## The basics

```python area.py
def area(width, height):
    return width * height

print(area(3, 4))
value = area(2, 2)
print(value + 1)
```

```output
12
5
```

## Returning several values

```python
def min_max(numbers):
    return min(numbers), max(numbers)

low, high = min_max([5, 2, 9])
print(low, high)

both = min_max([1, 3])
print(both, type(both))
```

```output
2 9
(1, 3) <class 'tuple'>
```

:::note
It is really **one** value — a tuple — which the caller usually unpacks. Python
has no mechanism for returning two things; it just makes one tuple read like two.
:::

## Early return

```python
def describe(n):
    if n < 0:
        return "negative"
    if n == 0:
        return "zero"
    return "positive"

print(describe(-2), describe(0), describe(7))
```

```output
negative zero positive
```

:::tip
Returning early keeps the nesting flat. The alternative — one return at the
bottom with a variable assigned in each branch — is longer and no clearer.
:::

## Why it works

`return` does two things at once:

1. It **ends** the function.
2. It **supplies the value** that the call expression becomes.

That second half is what makes the difference from `print` concrete:

```python
def shown(n):
    print(n * 2)

def given(n):
    return n * 2

a = shown(5)
b = given(5)
print("a =", a)
print("b =", b)
print(given(5) + 1)
```

```output
10
a = None
b = 10
11
```

`shown` printed `10` as a side effect and handed back nothing. You cannot add 1 to
it, store it, or test it.

### Falling off the end

The "ends the function" half explains the other common bug:

```python
def classify(n):
    if n > 0:
        return "positive"
    # no else, and no final return

print(classify(5))
print(classify(-5))
```

```output
positive
None
```

:::warning
Nothing is wrong syntactically, nothing raises, and the caller silently receives
`None`. One step later that becomes
`TypeError: 'NoneType' object is not subscriptable` — several lines away from the
real cause.

Make the last line of such a function an explicit `return` or a `raise`.
:::

## return inside a loop

```python
def find_first_even(numbers):
    for n in numbers:
        if n % 2 == 0:
            return n
    return None

print(find_first_even([1, 3, 4, 5]))
print(find_first_even([1, 3]))
```

```output
4
None
```

`return` inside a loop leaves the loop **and** the function — which is why it is
usually clearer than `break` plus a flag variable.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Printing when you meant to return | The caller gets `None` | `return` the value |
| A branch with no return | Falls off the end, returns `None` | An explicit final `return` or `raise` |
| Code after a `return` | Never runs | Delete it — most editors grey it out |
| `return` at the left margin | `SyntaxError: 'return' outside function` | Usually an indentation slip |

## Practice

```python
def grade(score):
    if score >= 50:
        return "pass"

results = [grade(70), grade(30)]
print(results)
print(results[1] == "fail")
```

<details><summary>Answer</summary>

`['pass', None]` then `False`. The failing score takes no branch, so the function
falls off the end and returns `None` — which is not `"fail"`, and will not behave
like a string anywhere downstream.

</details>

:::keypoints
- `return` ends the function and supplies the value the call becomes.
- `print` shows; `return` gives. A function other code uses must return.
- Several values means one tuple, which the caller unpacks.
- A function that can fall off the end returns `None` silently — close every path.
:::
