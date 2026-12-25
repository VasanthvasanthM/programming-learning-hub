---
title: Mutating vs returning a new array
description: Which array methods change the original, the four ES2023 copying versions that fixed the worst of them, and why sort is the one that bites.
kind: concept
track: javascript
slug: mutating-vs-returning-new-array
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-20
answer: Nine array methods change the array in place and return something other than a new array. Modern JavaScript added copying versions of four of them — toSorted, toReversed, toSpliced and with — so you rarely need to mutate.
related:
  - shallow-vs-deep-copy
  - map-vs-foreach
faq:
  - question: Which methods mutate?
    answer: push, pop, shift, unshift, splice, sort, reverse, fill and copyWithin. Everything else returns something new.
  - question: Why is mutating a problem?
    answer: Because other code may be holding the same array. A function that sorts an argument changes its caller's data, usually by accident.
  - question: What are toSorted and toReversed?
    answer: Copying versions of sort and reverse, added in ES2023. They return a new array and leave the original alone. Node 20 and all current browsers have them.
  - question: Is copying slow?
    answer: It allocates, so for very large arrays in a hot loop it can matter. For almost everything else the clarity is worth more than the allocation.
---

```javascript arrays.js
const original = [3, 1, 2];

const sorted = original.sort();
const mapped = original.map((n) => n * 2);

console.log("after sort, original:", original);
console.log("sort returned the same array:", sorted === original);
console.log("map returned a new one:      ", mapped !== original);
```

```output
after sort, original: [ 1, 2, 3 ]
sort returned the same array: true
map returned a new one:       true
```

`sort` looks like every other array method and behaves like none of them. It
reorders your array and hands the same array back.

**Mutating, and the copying version**

| Changes the array | Returns a new one |
| --- | --- |
| `sort()` | `toSorted()` |
| `reverse()` | `toReversed()` |
| `splice()` | `toSpliced()` |
| `arr[i] = x` | `with(i, x)` |
| `push`, `pop`, `shift`, `unshift`, `fill`, `copyWithin` | Spread, `concat`, `slice` |

## The nine that mutate

```javascript
const methods = [
  ["push", (a) => a.push(9)],
  ["pop", (a) => a.pop()],
  ["shift", (a) => a.shift()],
  ["unshift", (a) => a.unshift(0)],
  ["splice", (a) => a.splice(1, 1)],
  ["sort", (a) => a.sort()],
  ["reverse", (a) => a.reverse()],
  ["fill", (a) => a.fill(0)],
  ["slice", (a) => a.slice(1)],
  ["concat", (a) => a.concat([9])],
  ["map", (a) => a.map((n) => n)],
  ["filter", (a) => a.filter(() => true)],
  ["toSorted", (a) => a.toSorted()],
];

for (const [name, run] of methods) {
  const array = [3, 1, 2];
  const before = array.join(",");
  run(array);
  const changed = array.join(",") !== before;
  console.log(`${name.padEnd(10)} ${changed ? "MUTATES" : "returns new"}`);
}
```

```output
push       MUTATES
pop        MUTATES
shift      MUTATES
unshift    MUTATES
splice     MUTATES
sort       MUTATES
reverse    MUTATES
fill       MUTATES
slice      returns new
concat     returns new
map        returns new
filter     returns new
toSorted   returns new
```

A useful way to remember it: the mutating ones are the **verbs that describe
changing a thing** — push, pop, sort, reverse. The copying ones describe
producing something — map, filter, slice, concat.

The two that break the pattern are `splice` (mutates) and `slice` (does not),
which differ by one letter and do opposite things.

## The copying versions

```javascript
const original = [3, 1, 2];

console.log("toSorted:  ", original.toSorted(), "original:", original);
console.log("toReversed:", original.toReversed(), "original:", original);
console.log("toSpliced: ", original.toSpliced(1, 1), "original:", original);
console.log("with:      ", original.with(0, 99), "original:", original);

console.log("at(-1):", original.at(-1));
```

```output
toSorted:   [ 1, 2, 3 ] original: [ 3, 1, 2 ]
toReversed: [ 2, 1, 3 ] original: [ 3, 1, 2 ]
toSpliced:  [ 3, 2 ] original: [ 3, 1, 2 ]
with:       [ 99, 1, 2 ] original: [ 3, 1, 2 ]
at(-1): 2
```

Four methods, added in ES2023, that remove the main reason anyone had to
copy an array before operating on it. `with(index, value)` is the one most
people have not met: a copy with one element replaced.

## Why mutation is a problem

```javascript
const showTopThree = (scores) => scores.sort((a, b) => b - a).slice(0, 3);

const leaderboard = [10, 50, 30, 20];
console.log("top three:", showTopThree(leaderboard));
console.log("caller's array was reordered:", leaderboard);

const safeTopThree = (scores) => scores.toSorted((a, b) => b - a).slice(0, 3);

const other = [10, 50, 30, 20];
console.log("safe top three:", safeTopThree(other));
console.log("caller's array intact:      ", other);
```

```output
top three: [ 50, 30, 20 ]
caller's array was reordered: [ 50, 30, 20, 10 ]
safe top three: [ 50, 30, 20 ]
caller's array intact:       [ 10, 50, 30, 20 ]
```

Both functions returned the right answer. Only one of them left the caller's
data alone.

`showTopThree` looks harmless — it reads like a query, its name promises a
result, and nothing in the call site suggests it writes anything. It
reordered the leaderboard anyway, and the next piece of code to read
`leaderboard` gets a silently different order. Swapping `sort` for
`toSorted` is the entire fix.

## Adding and removing without mutating

```javascript
const items = ["a", "b", "c"];

console.log("append: ", [...items, "d"]);
console.log("prepend:", ["z", ...items]);
console.log("remove by value:", items.filter((x) => x !== "b"));
console.log("remove by index:", items.toSpliced(1, 1));
console.log("replace at index:", items.with(1, "B"));
console.log("insert at index: ", items.toSpliced(1, 0, "new"));
console.log("original untouched:", items);
```

```output
append:  [ 'a', 'b', 'c', 'd' ]
prepend: [ 'z', 'a', 'b', 'c' ]
remove by value: [ 'a', 'c' ]
remove by index: [ 'a', 'c' ]
replace at index: [ 'a', 'B', 'c' ]
insert at index:  [ 'a', 'new', 'b', 'c' ]
original untouched: [ 'a', 'b', 'c' ]
```

Every common edit has a copying form. `toSpliced(index, 0, value)` for
insert, `toSpliced(index, 1)` for remove, `with(index, value)` for replace.

## Objects follow the same idea

```javascript
const user = { name: "ana", role: "editor" };

const renamed = { ...user, name: "ravi" };
const { role, ...withoutRole } = user;

console.log("changed: ", renamed);
console.log("removed: ", withoutRole);
console.log("original:", user);

const merged = { ...user, ...{ role: "admin", active: true } };
console.log("merged:  ", merged);
```

```output
changed:  { name: 'ravi', role: 'editor' }
removed:  { name: 'ana' }
original: { name: 'ana', role: 'editor' }
merged:   { name: 'ana', role: 'admin', active: true }
```

Rest destructuring is the idiomatic way to remove a key, and spreading twice
is the idiomatic merge, with later keys winning.

## When mutation is right

```javascript
const build = () => {
  const out = [];
  for (let i = 0; i < 5; i++) {
    out.push(i * i);
  }
  return out;
};

console.log("local accumulation:", build());

const copied = [1, 2, 3].reduce((acc, n) => [...acc, n * 2], []);
console.log("spread in reduce works:", copied);
```

```output
local accumulation: [ 0, 1, 4, 9, 16 ]
spread in reduce works: [ 2, 4, 6 ]
```

Pushing into an array you created inside the function is fine — nobody else
has a reference to it. The rule is about arrays that came from **outside**.

The second line shows the pattern to avoid at scale: spreading inside a
`reduce` allocates a new array per element, turning a linear job into a
quadratic one. Push into a local array instead, or use `map`.

## The rule

1. **Never mutate an array or object you did not create.** A parameter
   belongs to the caller.
2. **Prefer the copying method** — `toSorted` over `sort`, spread over
   `push`, `filter` over `splice`.
3. **Mutate freely inside a function**, on values that cannot escape it.
4. **If you must mutate a caller's data, say so in the name** — `sortInPlace`,
   not `getSorted`.

:::keypoints
- Nine array methods mutate; four of them now have copying twins.
- `toSorted`, `toReversed`, `toSpliced` and `with` leave the original alone.
- Mutation is cheaper; copying is what makes change detectable, which UI frameworks need.
- `sort` returns the same array it mutated, which is why assigning its result misleads.
- Pick one style per module, so a reader does not have to check each call.
:::
