---
title: What JavaScript is, and where it runs
description: What the JavaScript engine actually does, the difference between the browser and Node, and what JavaScript is a poor choice for.
kind: lesson
track: javascript
block: A · Getting started
order: 1
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: JavaScript is a language executed by an engine that lives inside something else — a browser tab or a Node process. The language is the same in both; what differs is what it is allowed to touch.
faq:
  - question: Is JavaScript the same as Java?
    answer: No, and the similar name is a marketing decision from 1995 that has confused people ever since. They share some C-like syntax and nothing else that matters.
  - question: What is the difference between JavaScript and ECMAScript?
    answer: ECMAScript is the standard; JavaScript is the implementation everyone calls it. ES2015 or ES6 is the version that introduced let, const, classes and arrow functions, and it is the dividing line between old and modern code.
  - question: Do I need Node to learn JavaScript?
    answer: No. Every example on this track runs in your browser. Install Node when you want to build tools, run a server, or use packages from npm.
  - question: Is JavaScript single-threaded?
    answer: Yes — one thread runs your code. It handles many things at once by never waiting: slow work is handed to the host and your code is called back when it finishes. The event loop lesson covers how.
---

JavaScript is a language, and the thing that runs it is an **engine** — V8 in
Chrome and Node, SpiderMonkey in Firefox, JavaScriptCore in Safari. The engine
never runs alone: it is embedded in a **host** that decides what the language
can reach.

On this page you will learn:

- what runs your JavaScript, and where
- why the same language behaves differently in a browser and in Node
- what JavaScript is a good choice for, and what it is not

## Your first program

```javascript hello.js
console.log("Hello.");
console.log(2 + 2);
```

```output
Hello.
4
```

No class to declare, no `main`, no compile step. The engine read line 1, did it,
read line 2, did it, and stopped.

## Why it works

Running a file happens in three stages, and knowing them explains two things
that confuse beginners.

First the engine **parses** the whole file. A syntax mistake anywhere stops
everything — not one line runs, including the lines above the mistake.

Second it **compiles** to bytecode and then, for code that runs often, to
machine code. This is why JavaScript is far faster than its reputation
suggests: a loop that runs a million times is not being re-read a million times.

Third it **executes**. Errors found here are runtime errors, and everything
before them has already happened:

```javascript
console.log("this line runs");
console.log(undefinedName);
console.log("this line never runs");
```

```output
this line runs
/path/to/example.mjs:2
console.log(undefinedName);
            ^

ReferenceError: undefinedName is not defined
    at file:///path/to/example.mjs:2:13
```

The first line printed before the program stopped. That difference between
parse-time and run-time failures is the first thing to internalise.

## The same language, two hosts

```javascript
// Works everywhere: this is the language itself.
const total = [1, 2, 3].reduce((sum, n) => sum + n, 0);
console.log(total, typeof total);

// Host-specific: these exist only where the host provides them.
console.log(typeof document);     // a browser thing
console.log(typeof process);      // a Node thing
```

```output
6 number
undefined
object
```

The array, the arrow function and `reduce` are **the language**. `document` and
`process` are **the host**. Run that same file in a browser and the last two
lines swap — `document` becomes an object and `process` becomes undefined.

That is the whole mental model:

| | Browser | Node |
|---|---|---|
| The language | identical | identical |
| Reach the page | `document`, `window` | no |
| Read a file from disk | no (without asking) | `fs` |
| Make a network request | `fetch` | `fetch` |
| Where it runs | one tab | one process on your machine |

A browser tab deliberately cannot read your hard disk. Node deliberately can.
Same language, different permissions.

## What JavaScript is good at, and what it is not

It is the only language that runs in every browser, so anything interactive on
a web page is JavaScript or compiles to it. It is also a strong choice for
servers that mostly wait — APIs, proxies, real-time connections — because
waiting is what its model handles best.

It is a poor choice for heavy number crunching on one thread, for anything
needing precise control of memory, and for long-running calculations in a
browser tab, where blocking the single thread freezes the page.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Assuming `document` exists | `document is not defined` in Node | `document` is the browser's, not the language's |
| Following a pre-2015 tutorial | Only `var` and callback `function`s, no `let`, arrows or promises | Material that old is a decade out of date |
| Confusing it with Java | Nothing transfers | Unrelated languages, a shared marketing accident |

## Practice

```javascript
console.log("a");
console.log(null.x);
console.log("b");
```

<details><summary>What is printed, and what is not?</summary>

`a` prints, then the program stops with a `TypeError` for reading a property of
`null`. `b` never runs. The failure is at run time, so everything before it had
already happened — unlike a syntax error, which would have stopped all three
lines.

</details>

:::keypoints
- JavaScript is run by an engine hosted inside something else — a browser tab or a Node process.
- The **language** is identical in both; what differs is what it is allowed to touch.
- `document` and `window` come from the browser; `fs` and `process` come from Node.
- It is the only language that runs natively in a web page, which is why it is everywhere.
:::
