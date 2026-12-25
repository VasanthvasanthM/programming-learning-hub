---
title: JavaScript arrays
description: Making and changing arrays, which methods mutate and which return a copy, and why sort compares numbers as text by default.
kind: lesson
track: javascript
block: C · Data structures
order: 16
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: An array is an ordered, changeable list. The thing to learn first is which methods change it in place — push, splice, sort, reverse — and which return a new one, because mixing them up is the commonest array bug.
faq:
  - question: Why does sort put 10 before 9?
    answer: Because sort converts items to strings by default, and "10" sorts before "9". Pass a comparator — arr.sort((a, b) => a - b) — whenever the items are numbers.
  - question: Which methods change the array?
    answer: push, pop, shift, unshift, splice, sort, reverse and fill. The newer toSorted, toReversed, toSpliced and with return copies instead, which is usually what you want.
  - question: What is the difference between slice and splice?
    answer: slice copies a section and leaves the original alone. splice removes or inserts in place and returns what it removed. One letter, opposite behaviour.
  - question: How do I remove an item by value?
    answer: filter to a new array, or indexOf then splice to change in place. filter is clearer and avoids the case where the item is absent and indexOf returns -1.
---

**In place, or a new array?**

| Changes the original | Returns a new array |
| --- | --- |
| `push`, `pop`, `shift`, `unshift` | `concat`, `slice` |
| `splice` | `map`, `filter` |
| `sort`, `reverse` | `toSorted`, `toReversed` |
| `fill`, `copyWithin` | `with`, `flat` |

:::warning
`sort()` with no comparator converts to **strings**, so `[10, 9]` sorts to
`[10, 9]`. Always pass `(a, b) => a - b` for numbers.
:::

## Making and changing

```javascript
const items = ["bread", "milk"];

items.push("eggs");              // add to the end
items.unshift("tea");            // add to the front
const last = items.pop();        // remove from the end
console.log(items, "popped:", last);

items.splice(1, 1);              // remove 1 item at index 1
console.log(items, items.length, items.includes("tea"));
```

```output
[ 'tea', 'bread', 'milk' ] popped: eggs
[ 'tea', 'milk' ] 2 true
```

## Copies versus in-place

```javascript
const numbers = [3, 1, 2];

console.log(numbers.slice(0, 2));      // copy of a section
console.log(numbers.concat([4]));      // copy with more
console.log(numbers.toSorted());       // sorted copy (ES2023)
console.log(numbers);                  // untouched so far

numbers.sort();                        // in place
console.log(numbers);
```

```output
[ 3, 1 ]
[ 3, 1, 2, 4 ]
[ 1, 2, 3 ]
[ 3, 1, 2 ]
[ 1, 2, 3 ]
```

`toSorted`, `toReversed`, `toSpliced` and `with` are the copying versions of
the four mutating methods. Prefer them unless you specifically want to change
the original.

## Why it works — sort compares text

```javascript
console.log([10, 9, 1].sort());
console.log([10, 9, 1].sort((a, b) => a - b));
console.log([10, 9, 1].sort((a, b) => b - a));
console.log(["b", "A", "a"].sort());
console.log(["b", "A", "a"].sort((x, y) => x.localeCompare(y)));
```

```output
[ 1, 10, 9 ]
[ 1, 9, 10 ]
[ 10, 9, 1 ]
[ 'A', 'a', 'b' ]
[ 'a', 'A', 'b' ]
```

The first line is the trap, and it is not a bug: with no comparator, `sort`
converts each item to a string and compares those. `"10"` really does sort
before `"9"`, because `"1"` comes before `"9"`.

So: **always pass a comparator for numbers.** For text, plain `sort` puts
uppercase before lowercase; `localeCompare` sorts the way a person expects and
handles accents.

The second thing to know is that `sort` mutates and returns the same array:

```javascript
const original = [3, 1];
const result = original.sort((a, b) => a - b);
console.log(result === original, original);

const copy = original.toSorted((a, b) => b - a);
console.log(copy === original, copy, original);
```

```output
true [ 1, 3 ]
false [ 3, 1 ] [ 1, 3 ]
```

## Holes, length and the array constructor

```javascript
const sparse = [1, , 3];                  // a hole
console.log(sparse.length, sparse[1], 1 in sparse);

const sized = new Array(3);               // 3 holes, not 3 zeros
console.log(sized.length, sized);

console.log(Array.from({ length: 3 }, (_, i) => i));
console.log(new Array(3).fill(0));
```

```output
3 undefined false
3 [ <3 empty items> ]
[ 0, 1, 2 ]
[ 0, 0, 0 ]
```

`new Array(3)` makes a length-3 array with no elements in it. `map` skips
holes, which produces baffling results — use `Array.from` or `fill`.

## Finding things

```javascript
const users = [{ id: 1, name: "ana" }, { id: 2, name: "ravi" }];

console.log(users.find((u) => u.id === 2));
console.log(users.findIndex((u) => u.id === 2));
console.log(users.some((u) => u.name === "ana"), users.every((u) => u.id > 0));
console.log([1, 2, 3].indexOf(2), [1, 2, 3].includes(9));
console.log([NaN].indexOf(NaN), [NaN].includes(NaN));
```

```output
{ id: 2, name: 'ravi' }
1
true true
1 false
-1 true
```

That last line is a real difference: `indexOf` uses `===`, which `NaN` fails,
while `includes` uses a comparison that treats `NaN` as equal to itself.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `sort()` on numbers with no comparator | Lexicographic order — `[1, 10, 2]` | `.sort((a, b) => a - b)` |
| Expecting `sort` to return a copy | It sorts in place **and** returns the same array | `.toSorted()` |
| Confusing `slice` and `splice` | One copies, one mutates | `slice` copies; `splice` removes in place |
| `new Array(5)` expecting five values | Five **holes**, which most methods skip | `Array.from({length: 5}, () => 0)` |

## Practice

```javascript
const scores = [5, 100, 20];
console.log(scores.sort());
console.log([...scores].sort((a, b) => a - b));
console.log(scores.slice(0, 2), scores.splice(0, 2), scores);
```

<details><summary>Answer</summary>

`[ 100, 20, 5 ]`, then `[ 5, 20, 100 ]`, then `[ 100, 20 ] [ 100, 20 ] [ 5 ]`.
The first sorts as text. The third line shows the difference clearly: `slice`
returned a copy and left the array alone, while `splice` removed those two
items — so the final array has one element left.

</details>

:::keypoints
- Learn which methods mutate — `push`, `splice`, `sort`, `reverse` — and which return new ones.
- `sort` compares as text by default; pass a comparator for numbers.
- `toSorted`, `toReversed` and `with` are the non-mutating versions.
- `slice` copies a section; `splice` changes the array in place.
- `length` is writable, and holes are not the same as `undefined` values.
:::
