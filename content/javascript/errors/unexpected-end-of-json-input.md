---
title: "SyntaxError: Unexpected end of JSON input"
description: Why an empty or truncated response breaks JSON.parse, the four things that produce one, and how to tell an empty body from a broken one.
kind: error
track: javascript
slug: unexpected-end-of-json-input
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: The text ran out before the JSON was complete. Most often it was empty — a 204 response, a body already read once, or a localStorage key that does not exist — rather than genuinely truncated.
related:
  - unexpected-token-json
  - cors-policy
faq:
  - question: How is this different from "Unexpected token"?
    answer: That one means a character appeared that cannot be there. This one means the text simply stopped. An empty string gives this error, not that one.
  - question: Why do I get it on a 204 response?
    answer: Because 204 means No Content, so the body is empty by design. Check the status before parsing, and return null or an empty object for 204.
  - question: Why does it happen the second time I read a response?
    answer: A fetch body is a stream and can be read once. After response.text() the body is used up, so response.json() sees nothing.
  - question: Can a truncated file cause it?
    answer: Yes, though it is rarer than an empty body. A write interrupted part-way, or a file read with the wrong encoding, both leave JSON that stops mid-structure.
---

```javascript app.js
JSON.parse("");
```

```output
<anonymous_script>:1

SyntaxError: Unexpected end of JSON input
    at JSON.parse (<anonymous>)
    at /path/to/example.mjs:1:6
```

The blank line in that output is the text being parsed. There is nothing there,
which is the whole problem — and it is why this error, unlike its neighbours,
cannot point at a position or quote the offending character.

**At a glance**

| | |
| --- | --- |
| What it means | The input ended before the JSON was complete — usually it was **empty** |
| `JSON.parse("")` | Throws this exact error |
| Commonest source | A response with no body, or a storage key never set |
| The check | Read as text first, then parse only if there is something |

**Which cause is yours?**

| Where the input came from | Jump to |
| --- | --- |
| A fetch response | [Cause 1](#cause-1-a-response-with-no-body) |
| A response you already read | [Cause 2](#cause-2-reading-the-body-twice) |
| `localStorage` | [Cause 3](#cause-3-a-storage-key-that-was-never-set) |

## Empty, or truncated

```javascript
const inputs = [
  ["empty string", ""],
  ["whitespace only", "   \n  "],
  ["an open brace", "{"],
  ["a cut-off object", '{"name": "ana", "age":'],
  ["a cut-off array", "[1, 2, 3"],
  ["a cut-off string", '{"name": "an'],
  ["complete", '{"name": "ana"}'],
];

for (const [label, text] of inputs) {
  try {
    JSON.parse(text);
    console.log(`${label}: parsed`);
  } catch (error) {
    console.log(`${label}: ${error.message}`);
  }
}
```

```output
empty string: Unexpected end of JSON input
whitespace only: Unexpected end of JSON input
an open brace: Expected property name or '}' in JSON at position 1 (line 1 column 2)
a cut-off object: Unexpected end of JSON input
a cut-off array: Expected ',' or ']' after array element in JSON at position 8 (line 1 column 9)
a cut-off string: Unterminated string in JSON at position 12 (line 1 column 13)
complete: parsed
```

Only three of those produce *this* page's error, and the pattern is worth
noticing: the parser says "unexpected end" when it ran out somewhere it could
not name, and gives you a position whenever it ran out inside a structure it
was already tracking — an array element, or an open string. A more specific
message is the lucky case.

## Cause 1 · a response with no body

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  if (req.url === "/delete") {
    res.writeHead(204);
    res.end();
  } else {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  }
});
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const deleted = await fetch(`${base}/delete`, { method: "DELETE" });
console.log("status:", deleted.status, "content-length:", deleted.headers.get("content-length"));
try {
  await deleted.json();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

server.close();
```

```output
status: 204 content-length: null
SyntaxError: Unexpected end of JSON input
```

A `204 No Content` is a success. `DELETE` and `PUT` return one routinely, so
code that always calls `.json()` breaks on the happy path.

## Cause 2 · reading the body twice

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true }));
});
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const response = await fetch(base);
console.log("as text:", await response.text());
console.log("bodyUsed:", response.bodyUsed);
try {
  await response.json();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

const second = await fetch(base);
const text = await second.text();
console.log("read once, parsed from the text:", JSON.parse(text));

server.close();
```

```output
as text: {"ok":true}
bodyUsed: true
TypeError: Body is unusable: Body has already been read
read once, parsed from the text: { ok: true }
```

Node is unusually helpful here and says what actually happened rather than
reporting it as an empty body — but the cause is the one this page is about: a
body is a stream you may read **once**, and after that there is nothing left to
parse. Some runtimes and older Node versions do surface it as
`Unexpected end of JSON input`, with nothing to suggest the body was the
problem.

`response.bodyUsed` is the way to check. The usual version of this bug is
logging the response during debugging and then parsing it, and the fix is on the
last two lines: take the text once, and parse *that*.

## Cause 3 · a storage key that was never set

```javascript
const store = new Map([["settings", '{"theme":"dark"}'], ["cleared", ""]]);
const getItem = (key) => store.get(key) ?? null;

for (const key of ["settings", "cleared", "missing"]) {
  const raw = getItem(key);
  try {
    console.log(`${key}: ${JSON.stringify(JSON.parse(raw))}`);
  } catch (error) {
    console.log(`${key}: ${error.message}`);
  }
}
```

```output
settings: {"theme":"dark"}
cleared: Unexpected end of JSON input
missing: null
```

That output is the opposite way round from what most people expect. A key that
**was never set** parses without complaint, and a key holding an **empty
string** throws.

The reason is a conversion nobody asks for:

```javascript
console.log("String(null) is", JSON.stringify(String(null)));
console.log("JSON.parse(null) is", JSON.parse(null));

console.log("String(undefined) is", JSON.stringify(String(undefined)));
for (const [label, value] of [["undefined", undefined], ["empty string", ""]]) {
  try {
    JSON.parse(value);
  } catch (error) {
    console.log(`JSON.parse(${label}):`, error.message);
  }
}
```

```output
String(null) is "null"
JSON.parse(null) is null
String(undefined) is "undefined"
JSON.parse(undefined): "undefined" is not valid JSON
JSON.parse(empty string): Unexpected end of JSON input
```

`JSON.parse(null)` returns `null` because `String(null)` is `"null"`, which is
valid JSON. `JSON.parse(undefined)` fails because `String(undefined)` is
`"undefined"`, which is not. So a missing `localStorage` key is safe by
accident, and a missing object property is not.

## The reliable shape for reading stored JSON

```javascript
const store = new Map([
  ["good", '{"theme":"dark"}'],
  ["empty", ""],
  ["corrupt", "{partial"],
]);

const readJson = (key, fallback) => {
  const raw = store.get(key);
  if (raw === undefined || raw === null || raw.trim() === "") return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

for (const key of ["good", "empty", "corrupt", "absent"]) {
  console.log(`${key}:`, readJson(key, { theme: "light" }));
}
```

```output
good: { theme: 'dark' }
empty: { theme: 'light' }
corrupt: { theme: 'light' }
absent: { theme: 'light' }
```

Four inputs, one code path, no crash. Note the `trim() === ""` check: an empty
string would otherwise reach `JSON.parse` and throw, and a first run is not an
error worth throwing over.

## The reliable shape for reading a response

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  if (req.url === "/empty") {
    res.writeHead(204);
    res.end();
  } else {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ id: 7 }));
  }
});
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const getJson = async (url) => {
  const response = await fetch(url);
  if (response.status === 204 || response.headers.get("content-length") === "0") return null;
  const text = await response.text();
  if (text.trim() === "") return null;
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new SyntaxError(`${url} returned ${text.length} bytes that are not JSON: ${error.message}`);
  }
};

console.log("with a body:", await getJson(`${base}/data`));
console.log("no content:", await getJson(`${base}/empty`));

server.close();
```

```output
with a body: { id: 7 }
no content: null
```

Reading `text()` first costs nothing and gives you the bytes to put in the
error message. A failure then tells you how much arrived, which distinguishes
"empty" from "truncated" without any guessing.

## How to fix it, in 20 seconds

1. Print the length before parsing: `console.log(text.length)`.
2. `0` means empty — check the status code. A 204, a `HEAD`, or a `DELETE` has
   no body by design.
3. Already read the body once? `response.bodyUsed` tells you. Read `text()`
   once and parse that.
4. Non-zero but incomplete? Something truncated it — a write that was
   interrupted, or a proxy with a size limit.
5. Reading from storage? Treat a missing or empty key as a first run and return
   a default.

:::keypoints
- `JSON.parse("")` throws this — an empty body is the usual cause.
- A 204, a 304 and many error responses have no body at all.
- A `Response` body can be read **once**; the second read gives an empty string.
- `localStorage.getItem` returns `null` for a key that was never set.
- Read as text, check it is non-empty, then parse — inside a `try`.
:::
