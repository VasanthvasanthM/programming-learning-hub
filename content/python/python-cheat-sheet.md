---
title: Python cheat sheet
description: The syntax you look up most often — strings, lists, dicts, loops, functions, files and f-strings — on one page, with output you can check.
kind: reference
track: python
slug: python-cheat-sheet
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: One page of the Python you look up most often. Every block here was executed against Python 3.13, so the output below each one is what it really prints rather than what it ought to.
faq:
  - question: Is this everything in Python?
    answer: No, and deliberately. It is the subset you reach for weekly. Anything you use once a year is better looked up in the official documentation than half-remembered from a sheet.
  - question: Can I print this?
    answer: Yes — the page has a print stylesheet, so the code blocks keep their line breaks and nothing is cut off at the right margin.
  - question: Why does the sheet show output as well as code?
    answer: Because a cheat sheet that shows only the call makes you guess the result. Seeing both means you can check your memory rather than trusting it.
---

Everything here was run against Python 3.13. The output under each block is
what it actually printed.

## Strings

```python
text = "  Hello, World  "

print(repr(text.strip()))
print(text.strip().lower(), text.strip().upper())
print("Hello, World".split(", "))
print("-".join(["a", "b", "c"]))
print("World" in text, text.strip().startswith("Hello"))
print(text.strip().replace("World", "there"))
print(len(text), len(text.strip()))
print("ab" * 3)
```

```output
'Hello, World'
hello, world HELLO, WORLD
['Hello', 'World']
a-b-c
True True
Hello, there
16 12
ababab
```

## f-strings

```python
name, count, price = "pens", 3, 2.5

print(f"{count} {name} at {price:.2f}")
print(f"{price:>8.2f}|{name:<8}|{count:^5}|")
print(f"{1234567:,}")
print(f"{0.1234:.1%}")
print(f"{name=} {count=}")
```

```output
3 pens at 2.50
    2.50|pens    |  3  |
1,234,567
12.3%
name='pens' count=3
```

## Lists

```python
items = ["b", "a", "c"]

items.append("d")
items.insert(0, "start")
items.remove("a")
print(items, len(items))
print(sorted(items), items)              # sorted copies, sort changes
print(items[0], items[-1], items[1:3])
print([x.upper() for x in items if x != "start"])
print("a" in items, items.index("b"))
```

```output
['start', 'b', 'c', 'd'] 4
['b', 'c', 'd', 'start'] ['start', 'b', 'c', 'd']
start d ['b', 'c']
['B', 'C', 'D']
False 1
```

## Dictionaries

```python
ages = {"ana": 31, "ravi": 24}

ages["mei"] = 29
print(ages.get("zoe"), ages.get("zoe", 0))
print(sorted(ages), sorted(ages.values()))
print([f"{k}={v}" for k, v in sorted(ages.items())])
print("ana" in ages, len(ages))
print({k: v for k, v in ages.items() if v < 30})
```

```output
None 0
['ana', 'mei', 'ravi'] [24, 29, 31]
['ana=31', 'mei=29', 'ravi=24']
True 3
{'ravi': 24, 'mei': 29}
```

## Sets

```python
a, b = {1, 2, 3}, {3, 4}

print(sorted(a | b), sorted(a & b), sorted(a - b), sorted(a ^ b))
print(sorted(set([1, 1, 2])))
print(3 in a, {1} <= a)
```

```output
[1, 2, 3, 4] [3] [1, 2] [1, 2, 4]
[1, 2]
True True
```

## Loops

```python
for i in range(3):
    print(i, end=" ")
print()

for i, item in enumerate(["a", "b"], start=1):
    print(i, item)

for name, score in zip(["ana", "ravi"], [31, 24]):
    print(name, score)

n = 3
while n:
    n -= 1
print("done", n)
```

```output
0 1 2 
1 a
2 b
ana 31
ravi 24
done 0
```

## Conditions

```python
value = 0

print("empty" if not value else "has a value")
print(0 or "fallback", "given" or "fallback")
print(bool(""), bool([]), bool(0), bool("no"))
print(1 < 2 < 3)
print(value is None, value == 0)
```

```output
empty
fallback given
False False False True
True
False True
```

## Functions

```python
def greet(name, greeting="Hello", *extras, upper=False, **options):
    text = f"{greeting}, {name}" + ("".join(f" {e}" for e in extras))
    return text.upper() if upper else text

print(greet("ana"))
print(greet("ravi", "Hi", "and", "friends"))
print(greet("mei", upper=True))

def min_max(values):
    return min(values), max(values)

low, high = min_max([3, 9, 1])
print(low, high)
```

```output
Hello, ana
Hi, ravi and friends
HELLO, MEI
1 9
```

## Classes

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Point:
    x: int
    y: int

    @property
    def distance(self):
        return (self.x ** 2 + self.y ** 2) ** 0.5

p = Point(3, 4)
print(p, p.x, p.distance)
print(p == Point(3, 4), len({p, Point(3, 4)}))
```

```output
Point(x=3, y=4) 3 5.0
True 1
```

## Errors

```python
def to_int(raw, default=None):
    try:
        return int(raw)
    except (ValueError, TypeError):
        return default
    finally:
        pass                     # runs on every path

print(to_int("42"), to_int("x"), to_int("x", 0), to_int(None))

try:
    raise ValueError("with a message naming the value: 'abc'")
except ValueError as error:
    print(type(error).__name__ + ":", error)
```

```output
42 None 0 None
ValueError: with a message naming the value: 'abc'
```

## Files

```python
from pathlib import Path

path = Path("notes.txt")
path.write_text("one\ntwo\n", encoding="utf-8")

print(repr(path.read_text(encoding="utf-8")))
print([line.rstrip() for line in path.read_text(encoding="utf-8").splitlines()])
print(path.exists(), path.name, path.suffix, path.stem)

with open(path, "a", encoding="utf-8") as handle:
    handle.write("three\n")
print(path.read_text(encoding="utf-8").count("\n"))
```

```output
'one\ntwo\n'
['one', 'two']
True notes.txt .txt notes
3
```

## Useful built-ins

```python
values = [3, 1, 2]

print(len(values), sum(values), min(values), max(values))
print(sorted(values, reverse=True))
print(list(reversed(values)))
print(any(v > 2 for v in values), all(v > 0 for v in values))
print(abs(-5), round(3.456, 2), divmod(7, 2))
print(list(map(str, values)), list(filter(lambda v: v > 1, values)))
print(type(values).__name__, isinstance(values, list))
```

```output
3 6 1 3
[3, 2, 1]
[2, 1, 3]
True True
5 3.46 (3, 1)
['3', '1', '2'] [3, 2]
list True
```

## The standard library bits you will actually use

```python
import json
from collections import Counter, defaultdict
from datetime import date, timedelta

print(json.dumps({"b": 1, "a": 2}, sort_keys=True))
print(json.loads('{"a": 1}')["a"])

print(Counter("abracadabra").most_common(2))

groups = defaultdict(list)
for word in ["apple", "avocado", "beet"]:
    groups[word[0]].append(word)
print(dict(groups))

day = date(2026, 12, 19)
print(day.isoformat(), (day + timedelta(days=12)).isoformat())
print(day.strftime("%d %B %Y"))
```

```output
{"a": 2, "b": 1}
1
[('a', 5), ('b', 2)]
{'a': ['apple', 'avocado'], 'b': ['beet']}
2026-12-19 2026-12-31
19 December 2026
```

## Things that bite

```python
# 1. methods that change in place return None
print([3, 1].sort(), sorted([3, 1]))

# 2. mutable default arguments are created once
def add(item, basket=[]):
    basket.append(item)
    return basket
print(add("a"), add("b"))   # both show the SAME shared list

# 3. assignment never copies
a = [1, 2]
b = a
b.append(3)
print(a, a is b, a == a.copy(), a is a.copy())

# 4. floats are not exact
print(0.1 + 0.2, 0.1 + 0.2 == 0.3)
```

```output
None [1, 3]
['a', 'b'] ['a', 'b']
[1, 2, 3] True True False
0.30000000000000004 False
```

Each of those has a lesson of its own in this track — they are listed here
because they are the four that cost beginners the most time.
