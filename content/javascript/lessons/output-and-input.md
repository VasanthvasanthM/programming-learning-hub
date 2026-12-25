---
title: Output and input
description: What console.log really does, template literals for building text, and the three ways a browser program actually receives input.
kind: lesson
track: javascript
block: A · Getting started
order: 5
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: console.log prints to the console and returns undefined. Template literals build text with values inside it. Real input comes from form elements, not from prompt — and everything a form gives you is a string.
faq:
  - question: Why does my input come through as a string?
    answer: Because an input element holds text. Even type="number" gives you a string in .value, so convert with Number() before doing arithmetic, and check the result is not NaN.
  - question: Should I use prompt and alert?
    answer: Only for a throwaway demo. They block the whole page, cannot be styled, and are blocked in some contexts. Real pages read from form elements and show messages in the page.
  - question: What is the difference between console.log and console.table?
    answer: log prints anything; table renders an array of objects as a grid with columns, which is far easier to scan. There are also warn, error, time and group, which all go to the same console.
  - question: Why do backticks matter?
    answer: A template literal is written in backticks and can hold expressions in ${...} and real line breaks. It replaces string concatenation, which is longer and easier to get wrong.
---

**What to reach for**

| You want | Use |
| --- | --- |
| Print something | `console.log(value)` |
| Build text with values in it | A template literal: `` `hi ${name}` `` |
| A fixed number of decimals | `value.toFixed(2)` — returns a **string** |
| A number formatted for a locale | `Intl.NumberFormat` |
| What a person typed | `element.value` — always a **string** |

## Printing

```javascript
console.log("Hello.");
console.log("a", "b", 1, true);
console.log({ name: "ana" }, [1, 2]);

console.warn("a warning");
console.error("an error — still just text");
```

```output
Hello.
a b 1 true
{ name: 'ana' } [ 1, 2 ]
a warning
an error — still just text
```

`console.log` takes any number of values, separates them with a space, and
returns `undefined`. In a browser, `warn` and `error` get a colour and an icon;
`error` also captures a stack trace.

For arrays of objects, `console.table` is worth knowing — in a browser it
renders a real grid.

## Template literals

Backticks, with `${...}` holes:

```javascript
const name = "ana";
const count = 3;
const price = 19.5;

console.log(`${name} has ${count} items`);
console.log(`two plus two is ${2 + 2}`);
console.log(`total: ${(count * price).toFixed(2)}`);
console.log(`line one
line two`);
```

```output
ana has 3 items
two plus two is 4
total: 58.50
line one
line two
```

Anything can go inside `${}` — a calculation, a function call, a ternary. Real
line breaks are kept, which single or double quotes cannot do.

## Formatting numbers for people

```javascript
const price = 1234.5;

console.log(price.toFixed(2));
console.log(price.toLocaleString("en-GB", { style: "currency", currency: "GBP" }));
console.log((0.1234).toLocaleString("en-GB", { style: "percent", maximumFractionDigits: 1 }));
console.log(new Intl.NumberFormat("en-GB").format(1234567));
```

```output
1234.50
£1,234.50
12.3%
1,234,567
```

`toFixed` returns a **string**, which is right for display and wrong for
further arithmetic.

## Input, in the browser

There is no `input()` in JavaScript. A page reads values from elements:

```text
<input id="age" type="number" />
<button id="go">Check</button>
<p id="result"></p>
```

```text
const ageField = document.querySelector("#age");
const result = document.querySelector("#result");

document.querySelector("#go").addEventListener("click", () => {
  const raw = ageField.value;          // always a string
  const age = Number(raw);
  result.textContent = Number.isNaN(age)
    ? `"${raw}" is not a number`
    : `next year you will be ${age + 1}`;
});
```

## Why it works — .value is always a string

Even with `type="number"`, the element holds text, because a text field holds
text. The consequences are exactly the ones you would expect:

```javascript
const raw = "7";                       // what .value would give you

console.log(raw + 1);                  // joined, not added
console.log(Number(raw) + 1);          // converted first
console.log(raw * 2);                  // * has no string meaning, so it converts
console.log(Number("abc"), Number(""));
console.log(Number.isNaN(Number("abc")));
```

```output
71
8
14
NaN 0
true
```

Three things worth keeping from that output. `+` joins when either side is a
string. `*` has no string meaning, so it converts — which is why
`"7" * 2` quietly works and `"7" + 2` quietly does not. And `Number("")` is
`0`, not `NaN`, so an empty field passes a naive check.

A conversion that handles both:

```javascript
const toNumber = (raw) => {
  if (String(raw).trim() === "") return null;
  const value = Number(raw);
  return Number.isNaN(value) ? null : value;
};

console.log(toNumber("7"), toNumber(""), toNumber("  "), toNumber("abc"), toNumber("7.5"));
```

```output
7 null null null 7.5
```

## prompt and alert

```text
const name = prompt("Your name?");     // a string, or null if cancelled
alert(`Hello, ${name}`);
```

They work, they block the entire page while open, they cannot be styled, and
they are increasingly restricted. Use them for a sketch, never for a real page.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Arithmetic on `.value` without converting | `"5" + 1` is `"51"` | `Number(input.value)` |
| `isNaN` instead of `Number.isNaN` | The global one converts first, so `isNaN("")` is `false` | `Number.isNaN(value)` |
| `toFixed` and then more maths | It returns a string | Format last, calculate first |
| Forgetting the backticks | `"${name}"` prints the braces literally | Backticks, not quotes |

## Practice

```javascript
const value = "7";
console.log(value + 3, Number(value) + 3, value * 3, value - 1);
```

<details><summary>Answer</summary>

`73 10 21 6`. Only `+` is ambiguous: it joins when either side is a string.
`*` and `-` have no meaning for strings, so JavaScript converts first — which
is why a missing `Number()` sometimes breaks loudly and sometimes does not
break at all.

</details>

:::keypoints
- `console.log` prints and returns `undefined` — it is not a way to pass a value on.
- Template literals use **backticks** and `${...}`; quotes print the braces literally.
- `.value` from a form element is always a string, even for `type="number"`.
- `toFixed` returns a string, so format at the end rather than in the middle.
- `Number.isNaN` does not convert; the global `isNaN` does, and misleads.
:::
