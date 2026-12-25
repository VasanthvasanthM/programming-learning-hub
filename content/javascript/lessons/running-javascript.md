---
title: Running JavaScript
description: The four places you can run JavaScript — console, script tag, module and Node — and which one to use while you are learning.
kind: lesson
track: javascript
block: A · Getting started
order: 2
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Open the browser console and type — that is the fastest way to run JavaScript and needs nothing installed. For a page, link a file with a script tag; for code outside a browser, install Node and run node file.js.
faq:
  - question: How do I open the browser console?
    answer: F12 on Windows and Linux, or Cmd-Option-I on a Mac, then pick the Console tab. You can type JavaScript straight into it and press Enter.
  - question: What is the difference between a script and a module?
    answer: A module uses type="module" and supports import and export, runs in strict mode, is deferred automatically, and has its own top-level scope. A plain script shares the global scope with every other script on the page.
  - question: Why does my script tag not find the element?
    answer: Because the script ran before the HTML below it existed. Put the tag at the end of the body, or add defer, which tells the browser to run it after the document is parsed.
  - question: Do I need a build step?
    answer: Not to learn, and not for a small site. Browsers run modern JavaScript directly. Bundlers earn their place when you have many files, npm packages, or need to support old browsers.
---

Four places, in the order you will meet them.

**Four ways to run it**

| Way | Needs | Best for | Jump to |
| --- | --- | --- | --- |
| The browser console | Nothing | Trying one line | [1](#1-the-browser-console) |
| A `<script>` tag | An HTML file | Code for a page | [2](#2-a-script-tag-in-a-page) |
| A module | A local server | Code split across files | [3](#3-a-module) |
| Node | An install | Anything outside a browser | [4](#4-node-outside-the-browser) |

## 1 · The browser console

The quickest and the one to use while reading this track. Press **F12** (or
**Cmd-Option-I** on a Mac), choose **Console**, and type:

```javascript
console.log("Hello from the console.");
2 + 2;
```

```output
Hello from the console.
```

In the console the last expression's value is also shown, so `2 + 2` displays
`4` even without `console.log`. Running the same file elsewhere prints only
what you explicitly log — which is why the output above has one line.

## 2 · A script tag in a page

```text
<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Demo</title></head>
  <body>
    <h1 id="title">Hello</h1>
    <script src="app.js" defer></script>
  </body>
</html>
```

With `app.js` beside it:

```text
document.querySelector("#title").textContent = "Changed by JavaScript";
```

**`defer` matters.** Without it the browser runs the script the moment it
reaches the tag, which may be before the elements below exist — the single
most common reason `querySelector` returns `null`.

## 3 · A module

```text
<script type="module" src="app.js"></script>
```

A module can `import` and `export`, is always in strict mode, is deferred
automatically, and does not leak its variables into the global scope. For
anything beyond a few lines, use a module.

## 4 · Node, outside the browser

```bash
node --version
node app.js
```

```text
v24.16.0
```

Node is the same language with a different host: no `document`, but access to
files, the network and your machine. Install it from nodejs.org when you want
to build tools, run a server, or use npm packages.

## Why it works

A browser does not run your file on sight. It builds the page by reading the
HTML top to bottom, and a `<script>` tag is an instruction encountered at a
point in that process. That ordering is the whole explanation for the
most common beginner failure:

```javascript
// Simulating what the browser does with a plain <script> in <head>:
const elementsSoFar = [];          // nothing has been parsed below yet
const found = elementsSoFar.find((el) => el === "#title");
console.log(found);

// With defer, the document is finished first:
const afterParsing = ["#title"];
console.log(afterParsing.find((el) => el === "#title"));
```

```output
undefined
#title
```

`undefined` is exactly what `document.querySelector("#title")` returns when the
element does not exist **yet**. Nothing is wrong with the selector; the script
simply ran too early. `defer`, or putting the tag at the end of `<body>`, fixes
it permanently.

The second reason to prefer a module is scope. Two plain scripts on one page
share one global namespace, so a `const total` in each is a redeclaration
error. Modules each get their own scope and share only what they `export`.

## Which to use while learning

| Situation | Use |
|---|---|
| Trying one expression | the console |
| Following this track | the Run button on each lesson |
| Building a page | `<script type="module" src="app.js">` |
| Tools, servers, scripts | Node |

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| No `defer` on the script tag | `null` from `querySelector` | The script ran before the element existed — add `defer` |
| Opening with `file://` and using modules | The import is blocked | Serve the folder: `npx serve`, or Live Server |
| Expecting `console.log` to return a value | `undefined` | It prints; it does not pass a value anywhere |
| Two plain scripts declaring the same `const` | A redeclaration error | They share one scope — use modules |

## Practice

```javascript
const value = console.log("printed");
console.log(value);
```

<details><summary>Answer</summary>

`printed`, then `undefined`. `console.log` writes to the console and returns
`undefined`, so assigning its result gives you nothing. This is the JavaScript
version of confusing printing with returning.

</details>

:::keypoints
- The browser console needs nothing installed and is the fastest way to try a line.
- A `<script>` in a page should carry `defer`, so the elements exist when it runs.
- `type="module"` gives you `import`/`export`, its own scope, and needs a real server.
- Node runs JavaScript outside the browser, with files and processes but no `document`.
:::
