---
title: "TypeError: Cannot set properties of null"
description: Why querySelector returns null, how script timing causes it, and the difference between null and undefined when a property assignment fails.
kind: error
track: javascript
slug: cannot-set-properties-of-null
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: You assigned a property on null. In the browser this nearly always means querySelector found no element — either the selector is wrong or the script ran before the element existed. Add defer to the script tag and check the selector.
related:
  - cannot-read-properties-of-undefined
  - x-is-not-defined
faq:
  - question: What is the difference between null and undefined here?
    answer: null means a lookup ran and found nothing, which is what querySelector returns. undefined means the value was never set. So null usually points at a failed search and undefined at a missing variable or key.
  - question: Why does my script run before the element exists?
    answer: Because a plain script tag in the head runs the moment the parser reaches it, before the body is built. Add defer, or move the tag to the end of the body.
  - question: Why does getElementById return null and not throw?
    answer: Because finding nothing is a normal outcome, not an error. The DOM reports it as null and leaves the decision to you, which is why the error appears one line later.
  - question: Does optional chaining fix it?
    answer: It stops the throw, and for an assignment you need the longer form — el && (el.textContent = "x"). But if the element should have been there, silencing the error only moves the bug.
---

```text app.js
const title = document.querySelector("#titel");   // note the typo
title.textContent = "Hello";
```

In the browser console:

```text
Uncaught TypeError: Cannot set properties of null (setting 'textContent')
    at app.js:2:19
```

The word **setting** tells you it was an assignment. **null** tells you a
lookup returned nothing. Together they almost always mean a selector that
matched no element.

**`null` or `undefined`?**

| You see | It means |
| --- | --- |
| `of null` | Something returned a deliberate "nothing" — usually `querySelector` |
| `of undefined` | A name or property was never set |

**Which cause is yours?**

| What you are doing | Likely cause | Jump to |
| --- | --- | --- |
| `querySelector` then setting a property | The selector matches nothing | [Cause 1](#cause-1-the-selector-does-not-match) |
| The element is in the HTML | The script ran too early | [Cause 2](#cause-2-the-script-ran-too-early) |
| The element is added by other code | It does not exist yet | [Cause 3](#cause-3-the-element-is-created-later) |

## null and undefined, told apart

```javascript
const fromLookup = null;
const neverSet = undefined;

for (const [label, value] of [["null", fromLookup], ["undefined", neverSet]]) {
  try {
    value.property = 1;
  } catch (error) {
    console.log(`setting on ${label}: ${error.message}`);
  }
  try {
    value.property;
  } catch (error) {
    console.log(`reading on ${label}: ${error.message}`);
  }
}
```

```output
setting on null: Cannot set properties of null (setting 'property')
reading on null: Cannot read properties of null (reading 'property')
setting on undefined: Cannot set properties of undefined (setting 'property')
reading on undefined: Cannot read properties of undefined (reading 'property')
```

Four messages from one cause, and each word is informative: *set* or *read*
tells you what you did, *null* or *undefined* tells you which kind of nothing
you did it to.

Knowing which you have narrows the search considerably:

```javascript
const checks = [
  ["a failed lookup", null],
  ["a missing object key", { a: 1 }.b],
  ["a function with no return", (() => {})()],
  ["an out-of-range index", [1, 2][9]],
  ["JSON null", JSON.parse('{"x": null}').x],
];

for (const [label, value] of checks) {
  console.log(`${label}: ${value === null ? "null" : String(value)}`);
}
```

```output
a failed lookup: null
a missing object key: undefined
a function with no return: undefined
an out-of-range index: undefined
JSON null: null
```

`null` comes from something that deliberately reports absence — a DOM lookup, a
database row, a JSON field. `undefined` comes from something that was never
there at all.

## Cause 1 · the selector does not match

```javascript
const document = {
  elements: { "#title": { textContent: "" }, ".btn": { textContent: "" } },
  querySelector(selector) {
    return this.elements[selector] ?? null;
  },
};

for (const selector of ["#title", "#titel", "title", ".btn", "btn"]) {
  const element = document.querySelector(selector);
  console.log(`${selector.padEnd(8)} -> ${element === null ? "null" : "found"}`);
}
```

```output
#title   -> found
#titel   -> null
title    -> null
.btn     -> found
btn      -> null
```

Three of those five fail, and two fail for the same reason: a missing `#` or
`.`. `querySelector("title")` looks for a `<title>` **element**, not an id.
That is the single most common version of this mistake.

## Cause 2 · the script ran too early

```text
<head>
  <script src="app.js"></script>      <!-- runs now, body does not exist yet -->
</head>
<body>
  <h1 id="title">Hello</h1>
</body>
```

A plain `<script>` blocks the parser and runs immediately, so `#title` has not
been created. Three ways out, best first:

```text
<script src="app.js" defer></script>          <!-- waits for the DOM, keeps order -->
<script src="app.js" type="module"></script>  <!-- deferred automatically -->

<!-- or put the tag at the very end of the body -->
<body>
  <h1 id="title">Hello</h1>
  <script src="app.js"></script>
</body>
```

`defer` is the one to reach for. `type="module"` defers as a side effect of
being a module. Waiting for `DOMContentLoaded` inside the script also works but
adds a level of indentation to the whole file for no extra benefit.

## Cause 3 · the element is created later

An element added by your own code, or by a framework, after the script ran is
not findable at startup. Do not poll for it — watch for it:

```text
const observer = new MutationObserver(() => {
  const target = document.querySelector("#late");
  if (target) {
    target.textContent = "found it";
    observer.disconnect();
  }
});
observer.observe(document.body, { childList: true, subtree: true });
```

For elements inside a list that is re-rendered, the better answer is event
delegation: one listener on the container, which works for rows that do not
exist yet.

## Fail early instead of guarding everywhere

```javascript
const fakeDocument = {
  querySelector: (selector) => (selector === "#real" ? { textContent: "" } : null),
};

const must = (selector) => {
  const element = fakeDocument.querySelector(selector);
  if (element === null) throw new Error(`no element matches ${selector}`);
  return element;
};

const real = must("#real");
real.textContent = "set successfully";
console.log(real.textContent);

try {
  must("#missing");
} catch (error) {
  console.log(error.message);
}
```

```output
set successfully
no element matches #missing
```

One helper, and every failure names its own selector at the moment of the
lookup rather than one line later with no context. For a genuinely optional
element, be explicit about it instead:

```javascript
const fakeDocument = { querySelector: () => null };

const optional = fakeDocument.querySelector("#banner");
if (optional) optional.textContent = "only if present";
console.log("no banner on this page, and that is fine");

const element = fakeDocument.querySelector("#count");
element && (element.textContent = "3");
console.log("the && form works for an assignment");
```

```output
no banner on this page, and that is fine
the && form works for an assignment
```

Optional chaining cannot be used on the left of an assignment — `el?.x = 1` is
a syntax error — so `el && (el.x = 1)` is the short form, and a plain `if` is
the readable one.

## How to fix it, in 20 seconds

1. Read the message. **setting** means an assignment; **null** means a lookup
   found nothing.
2. Copy the selector into the console: `document.querySelector("...")`. Does it
   return `null` there too?
3. Yes → the selector is wrong. Check for the missing `#` or `.`, and the
   spelling and case of the id.
4. No, it works in the console → it is a timing problem. Add `defer` to the
   script tag.
5. Still nothing → the element is created later. Use event delegation on a
   container that does exist.

:::keypoints
- `querySelector` returns `null` when nothing matches — it never throws.
- `of null` almost always means a selector problem; `of undefined` means a missing value.
- A script without `defer` runs before the elements below it exist.
- Check the selector in the console first: `document.querySelector("...")`.
- Fail loudly once at startup rather than guarding every use.
:::
