---
title: map, filter and reduce
description: The three array methods that replace most loops, when to chain them, and the two things reduce is genuinely for.
kind: lesson
track: javascript
block: C · Data structures
order: 17
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: map transforms every item, filter keeps some, reduce collapses the whole array into one value. All three return something new and leave the original alone, which is why they chain.
faq:
  - question: When should I use reduce instead of a loop?
    answer: When you are collapsing an array into one value — a sum, a grouping, a lookup object. If the reduce needs a comment to explain it, a plain for...of loop is usually clearer.
  - question: Why does my map return undefined values?
    answer: Because the callback has a block body with no return. An arrow with braces needs an explicit return; without braces the expression is returned for you.
  - question: Does forEach return anything?
    answer: No, it returns undefined. Use map when you want the results, forEach when you want side effects only — and for...of when you may need to stop early.
  - question: Is chaining several methods slow?
    answer: Each one walks the array once, so three chained methods make three passes. That is irrelevant for hundreds of items and worth collapsing into one loop for millions.
---

**The three**

| Method | Does | Returns |
| --- | --- | --- |
| `map` | Transform **every** item | A new array, same length |
| `filter` | Keep the items that pass a test | A new, shorter array |
| `reduce` | Collapse everything into one value | Whatever you accumulate |

All three leave the original alone, which is why they chain.

:::warning
A callback with a **block body** must `return`. Without it, `map` gives you an
array of `undefined` and `filter` gives you an empty array.
:::

## The three

```javascript
const numbers = [1, 2, 3, 4];

console.log(numbers.map((n) => n * 2));
console.log(numbers.filter((n) => n % 2 === 0));
console.log(numbers.reduce((sum, n) => sum + n, 0));
console.log(numbers);                     // untouched
```

```output
[ 2, 4, 6, 8 ]
[ 2, 4 ]
10
[ 1, 2, 3, 4 ]
```

## Chaining

```javascript
const people = [
  { name: "ana", age: 31, active: true },
  { name: "ravi", age: 24, active: false },
  { name: "mei", age: 29, active: true },
];

const names = people
  .filter((p) => p.active)
  .map((p) => p.name.toUpperCase())
  .sort();

console.log(names);

const totalAge = people.filter((p) => p.active).reduce((sum, p) => sum + p.age, 0);
console.log(totalAge);
```

```output
[ 'ANA', 'MEI' ]
60
```

Filter first, then map: transforming items you are about to discard is wasted
work, and the chain reads better in that order.

## Why it works — the callback's return value is everything

Each method calls your function once per item and uses **what it returns**.
That is why a block body without `return` produces `undefined`:

```javascript
const numbers = [1, 2, 3];

console.log(numbers.map((n) => n * 2));          // expression body: returned
console.log(numbers.map((n) => { n * 2; }));     // block body, no return
console.log(numbers.map((n) => { return n * 2; }));
```

```output
[ 2, 4, 6 ]
[ undefined, undefined, undefined ]
[ 2, 4, 6 ]
```

An array of `undefined` from `map` is always this mistake.

The same rule explains `filter`: it keeps items whose callback returns
something **truthy**, which is why a forgotten `return` filters everything out.

```javascript
const numbers = [1, 2, 3, 4];
console.log(numbers.filter((n) => { n % 2 === 0; }));
console.log(numbers.filter((n) => n % 2 === 0));
```

```output
[]
[ 2, 4 ]
```

And `reduce` is the same idea applied to an accumulator: whatever the callback
returns becomes the accumulator for the next item.

```javascript
const steps = [1, 2, 3];
const trace = steps.reduce((acc, n, i) => {
  console.log(`pass ${i}: acc=${acc} n=${n} -> ${acc + n}`);
  return acc + n;
}, 0);
console.log("result", trace);
```

```output
pass 0: acc=0 n=1 -> 1
pass 1: acc=1 n=2 -> 3
pass 2: acc=3 n=3 -> 6
result 6
```

**Always pass the initial value.** Without it, `reduce` uses the first item as
the starting accumulator and throws on an empty array:

```javascript
console.log([1, 2].reduce((a, b) => a + b));
try {
  [].reduce((a, b) => a + b);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
console.log([].reduce((a, b) => a + b, 0));
```

```output
3
TypeError: Reduce of empty array with no initial value
0
```

## What reduce is genuinely good at

Two shapes, both worth memorising.

```javascript
const people = [
  { name: "ana", city: "Lisbon" },
  { name: "ravi", city: "Delhi" },
  { name: "mei", city: "Lisbon" },
];

const byCity = people.reduce((groups, person) => {
  (groups[person.city] ||= []).push(person.name);
  return groups;
}, {});
console.log(byCity);

const lookup = people.reduce((map, person) => {
  map[person.name] = person.city;
  return map;
}, {});
console.log(lookup);

console.log(Object.groupBy(people, (p) => p.city));
```

```output
{ Lisbon: [ 'ana', 'mei' ], Delhi: [ 'ravi' ] }
{ ana: 'Lisbon', ravi: 'Delhi', mei: 'Lisbon' }
[Object: null prototype] {
  Lisbon: [ { name: 'ana', city: 'Lisbon' }, { name: 'mei', city: 'Lisbon' } ],
  Delhi: [ { name: 'ravi', city: 'Delhi' } ]
}
```

Grouping and building a lookup. Note the third line: `Object.groupBy` now does
the first one for you, and is clearer than the reduce when it is available.

## The others worth knowing

```javascript
const nested = [[1, 2], [3], [[4]]];
console.log(nested.flat());
console.log(nested.flat(2));
console.log([1, 2, 3].flatMap((n) => [n, n * 10]));
console.log([1, 2, 3].at(-1), [1, 2, 3].join(" | "));
```

```output
[ 1, 2, 3, [ 4 ] ]
[ 1, 2, 3, 4 ]
[ 1, 10, 2, 20, 3, 30 ]
3 1 | 2 | 3
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A block body with no `return` | `map` gives `undefined`s, `filter` gives `[]` | `return`, or drop the braces |
| `reduce` with no initial value | Throws on an empty array, and the first pass differs | Always pass the initial value |
| `map` for side effects | A new array you throw away | `forEach` or `for...of` |
| Mutating inside `map` | Defeats the whole reason to use it | Return new values instead |

## Practice

```javascript
const items = [{ price: 10, qty: 2 }, { price: 5, qty: 3 }];
const total = items.reduce((sum, item) => sum + item.price * item.qty, 0);
console.log(total);
console.log(items.map((i) => i.price * i.qty).reduce((a, b) => a + b, 0));
```

<details><summary>Answer</summary>

`35` twice. The second version is two passes instead of one and is arguably
easier to read — the choice between them is about clarity, not speed, at any
realistic size.

</details>

:::keypoints
- `map` transforms, `filter` selects, `reduce` collapses — all return something new.
- The callback's **return value** is everything; a block body needs an explicit `return`.
- Always give `reduce` an initial value.
- If you are not using the result, you wanted `forEach` or `for...of`.
- `find`, `some`, `every` and `flatMap` cover most of what is left.
:::
