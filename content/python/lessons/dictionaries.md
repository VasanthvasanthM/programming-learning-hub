---
title: Python dictionaries
description: How a Python dictionary stores keys and values, why lookups stay fast however large it grows, and the two errors beginners hit — with runnable code.
kind: lesson
track: python
block: C · Data structures
order: 18
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: A dictionary stores pairs of keys and values. You look a value up by its key instead of by a position, and the lookup takes about the same time whether the dictionary holds ten items or ten million.
faq:
  - question: Can two keys be the same?
    answer: No. Assigning to a key that already exists replaces its value rather than adding a second entry. If you need several values under one key, make the value a list.
  - question: Is a dictionary ordered?
    answer: Yes, since Python 3.7 a dictionary keeps the order you inserted keys in, and that is a language guarantee rather than an implementation detail. It is not sorted order — use sorted() if that is what you want.
  - question: Dictionary or list — which is faster?
    answer: For finding something by a name or id, a dictionary, by a very long way. Checking "is this value in here" is one step in a dictionary and a full scan in a list, so on ten thousand items the dictionary is thousands of times quicker.
  - question: What can be used as a key?
    answer: Anything unchangeable — a string, number, tuple of those, or a frozenset. A list or another dictionary cannot be a key, because a key that can change would break the lookup that found it.
---

A dictionary maps **keys** to **values**. Where a list answers "what is at position
3?", a dictionary answers "what is stored under `'ravi'`?" — which is the question
real programs ask far more often.

## Making one and using it

```python ages.py
ages = {"ana": 31, "ravi": 24}

ages["mei"] = 29            # add
ages["ana"] = 32            # replace

print(ages["ravi"], len(ages))
```

```output
24 3
```

Three entries, not four: assigning to `"ana"` replaced the value that was already
there. A key appears once or not at all.

Reading a key that is not there raises rather than returning nothing:

```python
ages = {"ana": 31}
print(ages.get("mei"))          # None — no error
print(ages.get("mei", 0))       # 0 — your own default
print(ages["mei"])              # KeyError
```

```output
None
0
Traceback (most recent call last):
  File "ages.py", line 4, in <module>
    print(ages["mei"])              # KeyError
          ~~~~^^^^^^^
KeyError: 'mei'
```

Use `[...]` when a missing key means your program is wrong, and `.get(...)` when a
missing key is a normal thing that happens.

## Why it works

Python turns the key into a number — a **hash** — and uses that number to decide
where in a block of memory the value sits. Finding a value is therefore arithmetic
plus one jump, not a search: it never looks at the other keys at all.

Two consequences follow directly, and they are the two things people find strange:

**A key has to be unchangeable.** If you could change a key after storing it, its
hash would change too, and the value would be sitting at an address nothing points
to any more. That is why a list cannot be a key:

```python
seen = {}
seen[("north", 2)] = "ok"       # a tuple is fine
seen[["north", 2]] = "boom"     # a list is not
```

```output
Traceback (most recent call last):
  File "keys.py", line 3, in <module>
    seen[["north", 2]] = "boom"     # a list is not
    ~~~~^^^^^^^^^^^^^^
TypeError: unhashable type: 'list'
```

**Size does not slow it down.** Ten entries or ten million, the lookup is the same
handful of operations. A list has to walk its items, so `"x" in big_list` gets
slower as the list grows while `"x" in big_dict` does not.

## Looping over one

Looping gives you the keys. Ask for `.items()` when you want both halves:

```python
stock = {"pens": 12, "pads": 3}

for name in stock:
    print(name)

for name, count in stock.items():
    print(name, "=", count)
```

```output
pens
pads
pens = 12
pads = 3
```

## Common mistakes

**`KeyError: 'mei'`** — reading a key that was never added. Use `.get()` when
absence is normal, or check with `if "mei" in ages:` first.

**`TypeError: unhashable type: 'list'`** — using a list as a key. Convert it with
`tuple(my_list)`, which is the same contents in an unchangeable form.

**Counting with a plain dictionary.** `counts[word] += 1` fails on the first
appearance of every word, because there is nothing to add to yet. Either use
`counts.get(word, 0) + 1`, or `collections.Counter`, which exists for this.

## Practice

```python
menu = {"tea": 2, "coffee": 3}
menu["tea"] = 4
print(len(menu), menu["tea"])
```

<details><summary>Answer</summary>

`2 4`. The second assignment replaced the existing value, so the dictionary still
has two entries.

</details>

```python
words = ["a", "b", "a"]
counts = {}
for word in words:
    counts[word] = counts.get(word, 0) + 1
print(counts)
```

<details><summary>Answer</summary>

`{'a': 2, 'b': 1}`. `.get(word, 0)` supplies the zero that the first appearance of
each word needs. Writing `counts[word] += 1` instead would raise `KeyError: 'a'` on
the very first line of the loop.

</details>
