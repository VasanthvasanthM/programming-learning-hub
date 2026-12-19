---
title: JavaScript strings
description: The string methods you will actually use, why every one of them returns a new string, and the two places where length lies to you.
kind: lesson
track: javascript
block: C · Data structures
order: 15
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A string cannot be changed after it is made. Every method that looks like an edit returns a new string, so you must keep the result. Length counts code units, not visible characters, which matters for emoji and accents.
faq:
  - question: Why does my replace have no effect?
    answer: Because strings are immutable — replace returns a new string and leaves the original alone. Assign the result, as in text = text.replace(...).
  - question: Does replace change every occurrence?
    answer: No. replace with a string argument changes only the first. Use replaceAll, or a regular expression with the g flag.
  - question: Why is the length of an emoji 2?
    answer: Because length counts UTF-16 code units, and characters outside the basic range take two. Use Array.from(text).length or spread into an array to count what a reader sees.
  - question: Single or double quotes?
    answer: They are identical. Most codebases use double quotes or let Prettier decide. Use backticks whenever you need a value inside the text or a real line break.
---

## The methods you will use

```javascript
const text = "  Hello, World  ";

console.log(JSON.stringify(text.trim()));
console.log(text.trim().toLowerCase(), text.trim().toUpperCase());
console.log("Hello, World".split(", "));
console.log(["a", "b", "c"].join("-"));
console.log(text.trim().replace("World", "there"));
console.log("a-b-a".replace("a", "X"), "a-b-a".replaceAll("a", "X"));
```

```output
"Hello, World"
hello, world HELLO, WORLD
[ 'Hello', 'World' ]
a-b-c
Hello, there
X-b-a X-b-X
```

`JSON.stringify` is the JavaScript habit equivalent to Python's `repr`: it
shows the quotes, so leftover spaces and newlines become visible.

Note `replace` changed only the first `a`. `replaceAll` is what you usually
want.

## Asking questions

```javascript
const name = "report.csv";

console.log(name.startsWith("report"), name.endsWith(".csv"));
console.log(name.includes("csv"), name.indexOf("."), name.indexOf("z"));
console.log(name.at(0), name.at(-1), name[0]);
console.log(name.slice(0, 6), name.slice(-4));
console.log("  padded".trimStart(), "x".padStart(3, "0"));
```

```output
true true
true 6 -1
r v r
report .csv
padded 00x
```

`at(-1)` for the last character is newer and clearer than
`name[name.length - 1]`.

## Why it works — immutability

A string cannot be modified. Every method returns a new one:

```javascript
let text = "hello";

text.toUpperCase();              // result thrown away
console.log(text);

text = text.toUpperCase();       // kept
console.log(text);

try {
  text[0] = "J";                 // cannot write into a string
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
console.log(text);
```

```output
hello
HELLO
TypeError: Cannot assign to read only property '0' of string 'HELLO'
HELLO
```

Note where that error came from: modules are **strict mode**, so writing to a
string index throws. In an old non-strict script the same line fails
*silently* and leaves the string unchanged — which is far worse, and one more
reason to write modules.

Immutability is why a string can be used as an object key and shared freely,
and it is also why building strings in a loop is the wrong shape:

```javascript
const parts = ["a", "b", "c", "d"];

let slow = "";
for (const part of parts) slow += part;      // a new string each pass

const fast = parts.join("");

console.log(slow, fast, slow === fast);
```

```output
abcd abcd true
```

At four items it makes no difference. Modern engines optimise `+=` well, but
`join` states the intent and never has to.

## Where length lies

```javascript
const emoji = "👋";
const accented = "café";
const combining = "café";          // e + combining acute

console.log(emoji.length, Array.from(emoji).length);
console.log(accented.length, combining.length, accented === combining);
console.log(combining.normalize("NFC") === accented);
console.log([...emoji].length);
```

```output
2 1
4 5 false
true
1
```

`length` counts UTF-16 code units. An emoji is two of them, and an accented
letter can be one character or two depending on how it was typed. For counting
what a reader sees, spread into an array; for comparing text from different
sources, `normalize` first.

## Template literals

```javascript
const name = "ana";
const count = 3;

console.log(`${name} has ${count} item${count === 1 ? "" : "s"}`);
console.log(`total: ${(count * 2.5).toFixed(2)}`);
console.log(`line one
line two`);
```

```output
ana has 3 items
total: 7.50
line one
line two
```

## Common mistakes

**Ignoring the returned string.** `text.trim()` alone does nothing.

**`replace` when you meant `replaceAll`.** Only the first match changes.

**`length` for counting characters.** Wrong for emoji and some accents.

**Comparing text from different sources without `normalize`.** Two strings can
look identical and differ in code points.

## Practice

```javascript
const raw = "  Ana , Ravi ,Mei ";
const names = raw.split(",").map((part) => part.trim());
console.log(names, names[0].length);
```

<details><summary>Answer</summary>

`[ 'Ana', 'Ravi', 'Mei' ] 3`. Splitting on the comma leaves ragged spaces, so
each part is trimmed separately. Splitting on `", "` would have failed on
`,Mei`, which has no space — real input is rarely tidy.

</details>
