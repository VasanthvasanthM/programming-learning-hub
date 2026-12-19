---
title: for loops
description: How a for loop walks any collection, what range really produces, and why enumerate and zip replace the index arithmetic other languages need.
kind: lesson
track: python
block: B · Control flow
order: 11
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A for loop takes items out of a collection one at a time and runs its block for each. It does not count — it asks the collection for the next item, which is why it works on lists, strings, dictionaries and files alike.
faq:
  - question: How do I get the index as well as the item?
    answer: Use enumerate — for i, item in enumerate(items). It yields pairs, and enumerate(items, start=1) numbers from one when you are showing the position to a person.
  - question: What does range(5) actually contain?
    answer: Nothing until asked. It produces 0 to 4 one at a time rather than building a list, which is why range(10_000_000) costs no memory. Wrap it in list() if you want to see it.
  - question: Can I change a list while looping over it?
    answer: Not safely. Removing items shifts the positions the loop is walking and items get skipped. Build a new list instead, usually with a comprehension.
  - question: What is the loop variable after the loop ends?
    answer: It keeps the last value it had, and it is still in scope. That is occasionally useful and occasionally a bug, since it also survives if the loop body never ran.
---

A `for` loop walks a collection, handing you one item per pass.

## Walking a collection

```python loops.py
for colour in ["red", "green"]:
    print(colour)

for letter in "hi":
    print(letter)

for key, value in {"a": 1, "b": 2}.items():
    print(key, value)
```

```output
red
green
h
i
a 1
b 2
```

Notice there is no index anywhere. The loop asks the collection for its next item
and that is all.

## Counting with range

```python
for i in range(3):
    print(i)

for i in range(2, 5):
    print(i)

for i in range(10, 0, -3):
    print(i)
```

```output
0
1
2
2
3
4
10
7
4
1
```

`range(stop)`, `range(start, stop)` and `range(start, stop, step)`. The stop value
is never included, which is what makes `range(len(x))` line up with valid indexes.

## The index, when you really need it

```python
items = ["a", "b", "c"]

for i, item in enumerate(items):
    print(i, item)

for position, item in enumerate(items, start=1):
    print(f"{position}. {item}")
```

```output
0 a
1 b
2 c
1. a
2. b
3. c
```

And two collections at once:

```python
names = ["ana", "ravi"]
scores = [31, 24]

for name, score in zip(names, scores):
    print(name, score)
```

```output
ana 31
ravi 24
```

`zip` stops at the shorter one. Pass `strict=True` to raise instead, when lengths
differing would be a bug.

## Why it works

Python's `for` does not count. It asks the collection for an **iterator** — an
object with one job, handing back the next item — and keeps calling it until the
collection says there are no more.

That indirection is why one loop form works on a list, a string, a dictionary, a
file, a database cursor and a generator. It is also why `range` costs nothing:

```python
r = range(10_000_000)
print(type(r))
print(r[0], r[-1], len(r))
```

```output
<class 'range'>
0 9999999 10000000
```

Ten million numbers and no list was built. `range` produces each value when asked.

It also explains the classic bug. The iterator tracks a position; removing items
moves everything after that position down, and the loop's next step skips one:

```python
items = ["a", "b", "b", "c"]
for item in items:
    if item == "b":
        items.remove(item)
print(items)
```

```output
['a', 'b', 'c']
```

One `"b"` survives. Build a new list instead:

```python
items = ["a", "b", "b", "c"]
items = [item for item in items if item != "b"]
print(items)
```

```output
['a', 'c']
```

## for with else

```python
for n in [1, 3, 5]:
    if n % 2 == 0:
        print("found an even number")
        break
else:
    print("no even number found")
```

```output
no even number found
```

The `else` runs when the loop finished **without** hitting `break`. It is rarely
used and worth recognising rather than reaching for.

## Common mistakes

**`for i in range(len(items)):` then `items[i]`.** Loop over the items directly,
or use `enumerate` if you genuinely need the position.

**Removing from the list you are looping over.** Items get skipped, as above.

**Expecting the loop variable to disappear.** It survives the loop, which means
a stale value from a previous loop can be read by accident.

**Using `zip` on different lengths by accident.** It stops silently at the
shorter. `strict=True` turns that into an error.

## Practice

```python
total = 0
for i in range(1, 5):
    total += i
print(total)
```

<details><summary>Answer</summary>

`10`. `range(1, 5)` yields 1, 2, 3, 4 — the stop value is excluded — and those sum
to 10. The most common slip here is expecting 15 by including the 5.

</details>
