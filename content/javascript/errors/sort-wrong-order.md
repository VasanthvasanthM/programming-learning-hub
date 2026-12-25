---
title: "Why sort puts 100 before 9"
description: Why Array.sort compares numbers as text, what a comparator must return, and the four sorting mistakes that produce quietly wrong output.
kind: error
track: javascript
slug: sort-wrong-order
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Array.sort converts every element to a string and compares the text, so "100" sorts before "9". Pass a comparator that returns a negative number, zero or a positive number — for numbers that is (a, b) => a - b.
related:
  - nan
  - assignment-to-constant-variable
faq:
  - question: Why does sort compare strings by default?
    answer: Because it has to work on arrays of anything, and string comparison is the one ordering every value supports. It is a defensible default that is wrong for numbers.
  - question: Does sort change the original array?
    answer: Yes, and it returns the same array, not a copy. Use toSorted for a new array, or sort a copy made with spread.
  - question: Can a comparator return true or false?
    answer: No. It must return a number. A boolean converts to 0 or 1, so the comparator can never say "before", and the result is unpredictable.
  - question: How do I sort names correctly in any language?
    answer: Use localeCompare, or an Intl.Collator for a large array. Comparing strings with the less-than operator compares code points, which puts every capital letter before every lowercase one.
---

```javascript app.js
console.log([10, 9, 100, 1].sort());
```

```output
[ 1, 10, 100, 9 ]
```

Nothing failed. The array was sorted — as text. `"100"` comes before `"9"` for
the same reason `"apple"` comes before `"banana"`: the first character decides.

:::warning
`sort()` with no comparator converts every element to a **string**, so `[1, 10, 2]`
is the sorted order. For numbers you must pass `(a, b) => a - b`.
:::

**Which mistake is yours?**

| What you see | Likely cause | Jump to |
| --- | --- | --- |
| The original array changed too | `sort` mutates | [Mistake 1](#mistake-1-sort-mutates) |
| The order is nearly right | A comparator returning a boolean | [Mistake 2](#mistake-2-a-comparator-that-returns-a-boolean) |
| Accented or uppercase text sorts oddly | Comparing strings with `<` | [Mistake 3](#mistake-3-comparing-strings-with-or) |
| Holes at the end, odd placement | `undefined`, `null` or `NaN` in the array | [Mistake 4](#mistake-4-undefined-null-and-nan-in-the-array) |

## The fix, and what a comparator returns

```javascript
const numbers = [10, 9, 100, 1];

console.log("default:    ", [...numbers].sort());
console.log("ascending:  ", [...numbers].sort((a, b) => a - b));
console.log("descending: ", [...numbers].sort((a, b) => b - a));
console.log("toSorted:   ", numbers.toSorted((a, b) => a - b), "original:", numbers);
```

```output
default:     [ 1, 10, 100, 9 ]
ascending:   [ 1, 9, 10, 100 ]
descending:  [ 100, 10, 9, 1 ]
toSorted:    [ 1, 9, 10, 100 ] original: [ 10, 9, 100, 1 ]
```

A comparator answers one question about each pair: **negative** means `a`
first, **positive** means `b` first, **zero** means leave them as they are.
`a - b` is just the shortest expression that does that for numbers.

## Mistake 1 · sort mutates

```javascript
const original = [3, 1, 2];
const sorted = original.sort();

console.log(original, sorted, original === sorted);

const safe = [3, 1, 2];
const copy = safe.toSorted();
console.log(safe, copy, safe === copy);

const alsoSafe = [...[3, 1, 2]].sort();
console.log(alsoSafe);
```

```output
[ 1, 2, 3 ] [ 1, 2, 3 ] true
[ 3, 1, 2 ] [ 1, 2, 3 ] false
[ 1, 2, 3 ]
```

`original` and `sorted` are the **same array**. This is the bug that reorders
something another part of the program was holding — a prop, a cached list, a
value in a store. `toSorted` returns a new array and leaves the original alone.

## Mistake 2 · a comparator that returns a boolean

```javascript
const values = [5, 3, 8, 1, 9, 2, 7];
const show = (array) => array.join(" ");

console.log("boolean comparator:", show([...values].sort((a, b) => a > b)));
console.log("correct comparator:", show([...values].sort((a, b) => a - b)));
console.log("booleans as numbers:", Number(true), Number(false));
```

```output
boolean comparator: 5 3 8 1 9 2 7
correct comparator: 1 2 3 5 7 8 9
booleans as numbers: 1 0
```

The boolean comparator left the array **exactly as it found it**. The reason is
in the third line: `true` becomes `1` and `false` becomes `0`, so the comparator
can say "swap these" or "these are equal" but has no way to say "`a` comes
first". With no negative value ever returned, the sort has nothing to act on.

Whether it appears to work depends on the array's length and starting order —
shorter arrays can come out looking sorted — which is the worst kind of bug,
one that passes a small test and fails on real data.

## Mistake 3 · comparing strings with < or >

```javascript
const names = ["banana", "Apple", "cherry", "apple"];

console.log("default:     ", [...names].sort());
console.log("localeCompare:", [...names].sort((a, b) => a.localeCompare(b)));
console.log("single pair: ", "a".localeCompare("B"), "a" < "B");
console.log("accents:     ", ["éclair", "eagle", "zebra"].sort((a, b) => a.localeCompare(b)));
console.log("code points: ", ["éclair", "eagle", "zebra"].sort());
```

```output
default:      [ 'Apple', 'apple', 'banana', 'cherry' ]
localeCompare: [ 'apple', 'Apple', 'banana', 'cherry' ]
single pair:  -1 false
accents:      [ 'eagle', 'éclair', 'zebra' ]
code points:  [ 'eagle', 'zebra', 'éclair' ]
```

Two things to keep. `"a" < "B"` is `false` because every capital letter has a
lower code point than every lowercase one — so a plain comparison sorts `Z`
before `a`. And an accented letter sorts *after* `z` by code point and in its
expected place by `localeCompare`, which is why `localeCompare` is the right
default for anything a person will read.

For a large array, build the collator once:

```javascript
const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const files = ["file10.txt", "file2.txt", "file1.txt"];

console.log("default: ", [...files].sort());
console.log("numeric: ", [...files].sort(collator.compare));
```

```output
default:  [ 'file1.txt', 'file10.txt', 'file2.txt' ]
numeric:  [ 'file1.txt', 'file2.txt', 'file10.txt' ]
```

`numeric: true` is what makes `file2` come before `file10`, which is almost
always what a reader expects from a list of filenames.

## Mistake 4 · undefined, null and NaN in the array

```javascript
const messy = [3, undefined, 1, null, 2, NaN];

console.log("default:  ", [...messy].sort());
console.log("numeric:  ", [...messy].sort((a, b) => a - b));
console.log("cleaned:  ", messy.filter(Number.isFinite).sort((a, b) => a - b));
```

```output
default:   [ 1, 2, 3, NaN, null, undefined ]
numeric:   [ null, 1, 2, 3, NaN, undefined ]
cleaned:   [ 1, 2, 3 ]
```

The middle line looks almost right, which is what makes it dangerous. `null`
converted to `0` and sorted to the front, `NaN` came to rest wherever the
algorithm happened to leave it, and `3` landed correctly by luck of the
comparison order.

Every comparison involving `NaN` returns `NaN`, which is neither negative nor
positive, so the sort gets no information about that element and the result
depends on the implementation's internal order. `undefined` is a special case
in the specification: it is always moved to the end and never passed to the
comparator at all.

Filter before sorting, every time the data came from outside your program.

## Sorting objects, and sorting by two keys

```javascript
const people = [
  { name: "Ravi", age: 30, team: "b" },
  { name: "Ana", age: 25, team: "a" },
  { name: "Lin", age: 30, team: "a" },
];

const byAge = people.toSorted((a, b) => a.age - b.age);
console.log(byAge.map((p) => `${p.name}:${p.age}`).join(" "));

const byTeamThenName = people.toSorted(
  (a, b) => a.team.localeCompare(b.team) || a.name.localeCompare(b.name),
);
console.log(byTeamThenName.map((p) => `${p.team}/${p.name}`).join(" "));

const byDate = [
  { id: 1, at: "2026-03-01" },
  { id: 2, at: "2026-01-15" },
].toSorted((a, b) => new Date(a.at) - new Date(b.at));
console.log(byDate.map((d) => d.at).join(" "));
```

```output
Ana:25 Ravi:30 Lin:30
a/Ana a/Lin b/Ravi
2026-01-15 2026-03-01
```

The `||` chain is the whole technique for sorting by several keys: the first
comparator that returns a non-zero value decides, and a zero falls through to
the next.

Two notes on dates. Subtracting them works because `-` converts each to a
number of milliseconds. And an ISO date string sorts correctly as plain text
too, so `a.at.localeCompare(b.at)` would have given the same answer without
constructing anything.

## Sort is stable

```javascript
const entries = [
  { key: "b", order: 1 },
  { key: "a", order: 2 },
  { key: "b", order: 3 },
  { key: "a", order: 4 },
];

const sorted = entries.toSorted((x, y) => x.key.localeCompare(y.key));
console.log(sorted.map((e) => `${e.key}${e.order}`).join(" "));
```

```output
a2 a4 b1 b3
```

Equal elements keep their original relative order — `a2` before `a4`, `b1`
before `b3`. The standard has required this since ES2019, which is what makes
sorting twice a valid way to sort by two keys.

## How to fix it, in 20 seconds

1. Numbers out of order? Add `(a, b) => a - b`.
2. Original array changed unexpectedly? Use `toSorted`, or spread a copy first.
3. Comparator returning `true`/`false`? Make it return a number.
4. Result completely unsorted? Look for `NaN` or `undefined` in the array.
5. Names or filenames? Use `localeCompare`, with `numeric: true` for anything
   containing digits.

:::keypoints
- The default sort is **lexicographic**, even for numbers.
- A comparator must return a negative number, zero or a positive number — not a boolean.
- `sort` mutates and returns the same array; `toSorted` returns a new one.
- Use `localeCompare` for text a person will read.
- Sort is stable, which is how you sort by two keys: least significant first.
:::
