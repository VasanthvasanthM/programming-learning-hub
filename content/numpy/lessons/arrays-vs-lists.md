---
title: Arrays vs lists
description: What a NumPy array gives you that a Python list does not, why multiplying one by two does something completely different, and when a list is still right.
kind: lesson
track: numpy
block: A · Array basics
order: 1
runtime: python
version: NumPy 2.5.4 on Python 3.13
tested: yes
reviewed: 2026-12-27
answer: A list holds pointers to objects of any type. An array holds raw numbers of one type, side by side in memory. That is why array * 2 doubles every element while list * 2 repeats the list, and why arrays are smaller and faster.
faq:
  - question: Why does list * 2 repeat but array * 2 multiply?
    answer: Because a list has no idea what is inside it, so Python defines * as repetition. An array knows every element is one numeric type, so it defines * as arithmetic on each element.
  - question: Is a NumPy array always faster than a list?
    answer: No. Creating one from a list costs more than the list did, and appending to one copies the whole array. Arrays win when you do maths across many elements, which is most numeric work and none of the rest.
  - question: Can an array hold strings or mixed types?
    answer: It can hold strings, but every element becomes the same fixed-width string type. Mixing numbers and text converts the numbers to text, which is almost never what you wanted.
  - question: How do I add an element to an array?
    answer: You mostly do not. np.append builds a whole new array every call, so growing one in a loop is quadratic. Collect into a Python list, then convert once at the end.
---

A Python list holds **pointers** to objects that can live anywhere in memory
and can be any type.

A NumPy array holds the **numbers themselves**, side by side, all of one type.

Nearly everything surprising about NumPy follows from that one difference.

On this page you will learn:

- why `*` means two different things on the two containers
- what an array gives up to get its speed
- how much memory each one really uses
- when a plain list is still the right answer

## Example

```python
import numpy as np

numbers = [1, 2, 3, 4]
array = np.array(numbers)

print(numbers * 2)   # a LIST repeats itself
print(array * 2)     # an ARRAY multiplies every element
print(array + 10)
print(type(array))
```

```output
[1, 2, 3, 4, 1, 2, 3, 4]
[2 4 6 8]
[11 12 13 14]
<class 'numpy.ndarray'>
```

Same operator, same-looking data, opposite results.

This is not NumPy being clever. It is the only sensible definition each
container can give `*`, given what it knows about its contents.

| Container | Knows its contents are | So `* 2` means |
| --- | --- | --- |
| `list` | anything at all | repeat the sequence |
| `ndarray` | all one numeric type | multiply each element |

Notice the printing differs too. A list prints with commas, an array prints
with spaces. That is a quick way to tell which one you are holding.

## One type, not many

An array picks a single type for everything in it. If the values disagree,
the wider type wins:

```python
import numpy as np

print(np.array([1, 2, 3]).dtype)
print(np.array([1, 2.5, 3]).dtype)
print(np.array([1, 2, 'three']).dtype)
print(np.array([1, 2, True]).dtype)
print(np.array([1, 2.5, 3]))
```

```output
int64
float64
<U21
int64
[1.  2.5 3. ]
```

Three of those are reasonable. One is a trap.

`np.array([1, 2, 'three'])` did not fail. It made a **string** array, so your
numbers are now text and every later calculation will fail somewhere less
obvious.

:::warning
A single stray string in a column of numbers converts the entire array to
text, silently. This is the most common way a data-loading bug stays hidden
until something far downstream breaks.
:::

The last line shows the other half of this. `[1. 2.5 3. ]` has a trailing dot
on the whole numbers, because they stopped being whole numbers. Promoting one
value to float promoted all of them.

## What it costs in memory

One type and no pointers means the array can be a flat block of bytes:

```python
import sys
import numpy as np

py_list = list(range(1000))
np_array = np.arange(1000)

print(np_array.nbytes)
print(sys.getsizeof(py_list))
print(sys.getsizeof(py_list) + sum(sys.getsizeof(n) for n in py_list))
```

```output
8000
8056
36056
```

Read those three numbers carefully, because the middle one is a trap people
quote by accident.

| Measurement | Bytes | What it counts |
| --- | --- | --- |
| `np_array.nbytes` | 8000 | the 1000 numbers, 8 bytes each |
| `sys.getsizeof(py_list)` | 8056 | the pointers only, **not the numbers** |
| list plus its contents | 36056 | the pointers and the integer objects |

The honest comparison is 8000 against 36056: about **4.5 times** the memory for
the same thousand numbers. `getsizeof` on the list alone looks almost
identical to the array and is measuring something else entirely.

## What an array gives up

Arrays are not a better list. They are a different trade.

```python
import numpy as np

a = np.array([1, 2, 3])
b = np.append(a, 4)

print(a)
print(b)
print(np.shares_memory(a, b))
```

```output
[1 2 3]
[1 2 3 4]
False
```

`np.append` did not append. It allocated a new array, copied three elements
into it, added the fourth, and left `a` untouched.

A list has spare capacity at the end, so `list.append` is usually free. An
array is exactly as long as its contents, so there is nowhere to put the new
element.

:::warning
Growing an array in a loop with `np.append` copies everything on every pass.
A thousand appends copy about half a million elements. Build a Python list and
call `np.array` once at the end.
:::

| You want to | Use |
| --- | --- |
| Do maths across many numbers | array |
| Store mixed types, or objects | list |
| Append repeatedly as data arrives | list, then convert once |
| Hold a few values and move on | list |
| Index by position into millions of values | array |

## Why it works

A Python integer is an object. It carries a type pointer, a reference count
and its digits, which is why one of them costs 28 bytes rather than 8.

A list of them is an array of **pointers** to those objects, scattered across
memory:

```text
list    [ptr] [ptr] [ptr] [ptr]
           |     |     |     |
           v     v     v     v
         (int) (int) (int) (int)    each a full Python object, anywhere

array   [ 1 ][ 2 ][ 3 ][ 4 ]        the numbers themselves, adjacent
```

That picture explains the whole page.

**The type.** Every element is the same size, so position *n* is at a fixed
offset. The array does not need to look at an object to know what it is,
because the `dtype` already said.

**The speed.** Adding 10 to a list means following a pointer, checking a type
and allocating a result, a thousand times, in Python. Adding 10 to an array
is one C loop over adjacent memory, with the type checked once before it
starts.

**The operators.** A list cannot define `*` as multiplication because it does
not know its contents are numbers. An array can, because it does.

**The fixed size.** Those numbers are adjacent, so there is no room to grow
into. The next bytes after the array belong to something else.

So "arrays are faster" is a consequence, not the feature. The feature is
knowing the type once instead of a million times.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `array * 2` to repeat | you get doubled values, not a longer array | `np.tile(a, 2)` to repeat |
| Letting one string into a numeric array | everything silently becomes text | clean the data before `np.array` |
| `np.append` in a loop | every pass copies the whole array | build a list, convert once |
| Quoting `sys.getsizeof(list)` as the list's size | it excludes the numbers, which are most of it | add the contents, or compare to `nbytes` |
| Expecting an array to hold mixed types | the dtype is promoted until everything fits, often to string | use a list, or separate arrays |
| Indexing an array and expecting an `int` | you get a NumPy scalar, which mostly behaves the same and is not identical | `int(a[0])` when a real `int` matters |
| Using an array for a handful of values | you pay conversion cost for no gain | a list is fine below a few hundred elements |

## Practice

<details><summary>Convert a list of mixed ints and floats, confirm the dtype, and double it — without repeating it.</summary>

```python
import numpy as np

readings = [1, 2.5, 3, 4.5]
array = np.array(readings)

print(array.dtype)      # promoted, because one value forced it
print(array * 2)        # elementwise, because it is an array
print(readings * 2)     # repetition, because it is a list
print(array.nbytes)
```

```output
float64
[2. 5. 6. 9.]
[1, 2.5, 3, 4.5, 1, 2.5, 3, 4.5]
32
```

Two things worth noticing:

- **The dtype is `float64`, not mixed.** One float in the input made every
  element a float, including the two that were written as whole numbers.
- **The same expression on both containers** is printed side by side on
  purpose. `* 2` is not a NumPy operator with a list fallback; it is two
  unrelated definitions that happen to share a symbol.

</details>

:::keypoints
- A list holds pointers to any objects; an array holds one type of number, adjacent in memory.
- `list * 2` repeats, `array * 2` multiplies — the only definition each can give.
- One string in the input turns the whole array into text, with no error.
- Arrays use roughly a quarter of the memory of the equivalent list of integers.
- `sys.getsizeof` on a list excludes its contents, so it is not the number to quote.
- Arrays are fixed-size: `np.append` copies everything, so never grow one in a loop.
- Lists print with commas, arrays with spaces — the fastest way to tell them apart.
:::
