---
title: "SyntaxError: Unexpected token in JSON"
description: Why JSON.parse throws on a character it did not expect, why that character is nearly always the start of an HTML error page, and the real fix.
kind: error
track: javascript
slug: unexpected-token-json
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: The text you parsed is not JSON. When the unexpected token is a less-than sign the server returned an HTML page — usually an error page or a login redirect — so the bug is in the request, not in the parsing.
related:
  - unexpected-end-of-json-input
  - cors-policy
faq:
  - question: Why does it say "Unexpected token <"?
    answer: Because the response begins with an HTML tag. The server sent a page rather than data, which happens on a 404, a 500, or a redirect to a login screen.
  - question: Should I wrap JSON.parse in try/catch?
    answer: Yes, whenever the input came from outside your program. But catch it to produce a useful message, not to hide it — log the first hundred characters of what you actually received.
  - question: Why does response.json() throw the same error?
    answer: Because it calls JSON.parse internally. Check response.ok and the content-type header before parsing.
  - question: Is single-quoted JSON valid?
    answer: No. JSON requires double quotes on both strings and keys, and allows no trailing commas and no comments. A JavaScript object literal is not automatically valid JSON.
---

```javascript app.js
JSON.parse("<!DOCTYPE html><html><body>404 Not Found</body></html>");
```

```output
<anonymous_script>:1
<!DOCTYPE html><html><body>404 Not Found</body></html>
^

SyntaxError: Unexpected token '<', "<!DOCTYPE "... is not valid JSON
    at JSON.parse (<anonymous>)
    at /path/to/example.mjs:1:6
```

Two useful details. Modern Node quotes the first characters it saw, which
usually tells you the whole story at a glance. And the caret points into the
**text being parsed**, not into your file — that is what `<anonymous_script>`
means, and it is why the arrow seems to be pointing at nothing you wrote.

**What the token tells you**

| Unexpected token | Almost certainly |
| --- | --- |
| `<` | An HTML page — a 404, a login redirect, or an error page |
| `o` in `"[object Object]"` | Something was stringified by accident |
| `'` | Single quotes — JSON requires double |
| `}` or `]` | A trailing comma |
| `N` | `NaN` in the output |
| `u` | The literal text `undefined` |

## What each unexpected token tells you

```javascript
const inputs = [
  ["an HTML error page", "<!DOCTYPE html>"],
  ["single quotes", "{'name': 'ana'}"],
  ["a trailing comma", '{"a": 1,}'],
  ["an unquoted key", "{name: 1}"],
  ["a comment", '{"a": 1} // note'],
  ["the word undefined", "undefined"],
  ["plain text", "OK"],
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
an HTML error page: Unexpected token '<', "<!DOCTYPE html>" is not valid JSON
single quotes: Expected property name or '}' in JSON at position 1 (line 1 column 2)
a trailing comma: Expected double-quoted property name in JSON at position 8 (line 1 column 9)
an unquoted key: Expected property name or '}' in JSON at position 1 (line 1 column 2)
a comment: Unexpected non-whitespace character after JSON at position 9 (line 1 column 10)
the word undefined: "undefined" is not valid JSON
plain text: Unexpected token 'O', "OK" is not valid JSON
```

Seven inputs, five distinct messages. Each one either names the position or
quotes the text, so the message is worth reading carefully rather than
skimming — but note that single quotes and an unquoted key produce the *same*
message, because from the parser's point of view they are the same mistake: the
character at position 1 is not the `"` a property name must start with.

## The common case: a response that is not JSON

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  if (req.url === "/data") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  } else {
    res.writeHead(404, { "content-type": "text/html" });
    res.end("<!DOCTYPE html><html><body>Not Found</body></html>");
  }
});

await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const good = await fetch(`${base}/data`);
console.log("status", good.status, "->", await good.json());

const bad = await fetch(`${base}/typo`);
console.log("status", bad.status, "content-type", bad.headers.get("content-type"));
try {
  await bad.json();
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

server.close();
```

```output
status 200 -> { ok: true }
status 404 content-type text/html
SyntaxError: Unexpected token '<', "<!DOCTYPE "... is not valid JSON
```

Note what the error is *not* about. The URL was wrong. `response.json()` simply
reported the symptom two steps later.

## Check the response before parsing it

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  res.writeHead(500, { "content-type": "text/html" });
  res.end("<html><body>Internal Server Error</body></html>");
});
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const getJson = async (url) => {
  const response = await fetch(url);
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status} ${response.statusText}`);
  }
  if (!type.includes("application/json")) {
    const preview = (await response.text()).slice(0, 60);
    throw new TypeError(`expected JSON, got ${type}: ${preview}`);
  }
  return response.json();
};

try {
  await getJson(`${base}/anything`);
} catch (error) {
  console.log(error.constructor.name + ":", error.message.replace(base, "http://server"));
}

server.close();
```

```output
Error: http://server/anything returned 500 Internal Server Error
```

Two guards — `response.ok` and the content type — turn an unexplained
`SyntaxError` into a message that names the URL and the status.

## Parsing safely when the input may be anything

```javascript
const parseJson = (text, fallback = null) => {
  try {
    return JSON.parse(text);
  } catch (error) {
    console.log(`could not parse ${JSON.stringify(text.slice(0, 30))}: ${error.message}`);
    return fallback;
  }
};

console.log(parseJson('{"a": 1}'));
console.log(parseJson("<html>", { a: 0 }));
console.log(parseJson(""));
```

```output
{ a: 1 }
could not parse "<html>": Unexpected token '<', "<html>" is not valid JSON
{ a: 0 }
could not parse "": Unexpected end of JSON input
null
```

This is the right shape for data read from `localStorage` or a file, where
corrupt input is normal rather than exceptional. It is the wrong shape for an
API call, where you want the failure to be loud.

## What JSON actually allows

```javascript
console.log(JSON.parse('{"double": "quotes only"}'));
console.log(JSON.parse('{"nested": {"n": [1, 2, null, true]}}'));
console.log(JSON.stringify({ a: undefined, b: () => 1, c: NaN, d: Infinity, e: 1 }));
console.log(JSON.stringify({ when: new Date(Date.UTC(2026, 11, 19)) }));
```

```output
{ double: 'quotes only' }
{ nested: { n: [ 1, 2, null, true ] } }
{"c":null,"d":null,"e":1}
{"when":"2026-12-19T00:00:00.000Z"}
```

Strings and keys take **double** quotes. There are no comments, no trailing
commas, no `undefined` and no `NaN`. `undefined` and functions are dropped
entirely; `NaN` and `Infinity` become `null`; a `Date` becomes a string.

## How to fix it, in 20 seconds

1. Print what you are about to parse: `console.log(text.slice(0, 100))`.
2. Starts with `<`? The server sent HTML. Check the URL, the status code and
   whether you are signed in.
3. Starts with `'` or an unquoted key? The text is a JavaScript literal, not
   JSON.
4. Empty? The response had no body — see
   [Unexpected end of JSON input](/javascript/errors/unexpected-end-of-json-input/).
5. Fix the request, not the parse. Guard with `response.ok` so the next failure
   names itself.

:::keypoints
- The unexpected token names the first character that could not be JSON.
- A `<` means you received HTML — check the status and the content type.
- JSON requires double quotes, no trailing commas, and no comments.
- Check `response.ok` and the content type **before** parsing.
- Log the first 200 characters of the body when a parse fails; the cause is usually obvious.
:::
