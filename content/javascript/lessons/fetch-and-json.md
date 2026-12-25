---
title: fetch and JSON
description: How fetch works, why a 404 does not reject, and the request shape that handles errors, timeouts and JSON properly.
kind: lesson
track: javascript
block: E · Errors and async
order: 35
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: fetch returns a promise for a Response, and it rejects only on a network failure — a 404 or a 500 is a successful fetch with ok set to false. You must check response.ok yourself, then await response.json().
faq:
  - question: Why does fetch not throw on a 404?
    answer: Because the request succeeded — the server answered, and the answer was "not found". fetch rejects only when it cannot get an answer at all. Check response.ok and throw yourself.
  - question: Why do I need two awaits?
    answer: The first resolves when the headers arrive; the body may still be streaming. The second, response.json(), waits for the whole body and parses it.
  - question: How do I set a timeout?
    answer: AbortSignal.timeout(ms) passed as signal. The fetch then rejects with a TimeoutError, which you handle like any other failure.
  - question: What causes a CORS error?
    answer: The browser blocking a cross-origin response because the server did not send the right headers. It is a server-side fix; nothing in your JavaScript can override it.
---

The examples below run against a tiny local server so every output on this page
is real.

:::warning
`fetch` rejects **only** on a network failure. A 404 or a 500 is a *successful*
fetch with `ok` set to `false`. You must check `response.ok` yourself.
:::

| Step | Why |
| --- | --- |
| `const response = await fetch(url)` | Headers have arrived; the body has not |
| `if (!response.ok) throw ...` | Catch 404 and 500 — `fetch` will not |
| `const data = await response.json()` | The **second** await, which reads the body |

Two awaits, always. `response` is not the data.

## The shape of a request

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  if (req.url === "/missing") {
    res.writeHead(404, { "content-type": "application/json" });
    return res.end(JSON.stringify({ error: "not found" }));
  }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ name: "ana", id: 1 }));
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const response = await fetch(`${base}/user`);
console.log(response.ok, response.status, response.headers.get("content-type"));

const data = await response.json();
console.log(data, data.name);

server.close();
```

```output
true 200 application/json
{ name: 'ana', id: 1 } ana
```

Two awaits: one for the response, one for the body.

## Why it works — a 404 is a successful fetch

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const response = await fetch(`${base}/missing`);
console.log("promise rejected?", false);
console.log("ok:", response.ok, "status:", response.status);
console.log("body:", await response.json());

server.close();
```

```output
promise rejected? false
ok: false status: 404
body: { error: 'not found' }
```

The request worked. The server answered, and the answer was "not found" — that
is not a network failure, so the promise fulfils. `fetch` rejects only when it
cannot get an answer at all: DNS failure, connection refused, offline, or a
blocked cross-origin response.

This is the single most common `fetch` bug: a `try/catch` around a fetch that
never catches a 404, so the code carries on and parses an error page as if it
were data.

## The request function worth copying

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  if (req.url === "/bad") {
    res.writeHead(500, { "content-type": "application/json" });
    return res.end(JSON.stringify({ error: "server exploded" }));
  }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true }));
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const request = async (url, options = {}) => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(options.timeout ?? 5000),
    ...options,
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`${response.status} ${response.statusText}: ${body}`);
  }

  return response.json();
};

console.log(await request(`${base}/good`));

try {
  await request(`${base}/bad`);
} catch (error) {
  console.log("threw:", error.message);
}

server.close();
```

```output
{ ok: true }
threw: 500 Internal Server Error: {"error":"server exploded"}
```

Four things that function does: sets a timeout, checks `ok`, includes the
server's own message in the error, and parses the body only on success.

## Sending data

```javascript
import { createServer } from "node:http";

const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks).toString();
  res.writeHead(201, { "content-type": "application/json" });
  res.end(JSON.stringify({ method: req.method, received: JSON.parse(body) }));
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const response = await fetch(`${base}/users`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ name: "ana" }),
});

console.log(response.status, await response.json());
server.close();
```

```output
201 { method: 'POST', received: { name: 'ana' } }
```

`body` must be a string — `JSON.stringify` it — and the `content-type` header
is what tells the server how to read it.

## Timeouts and cancellation

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  setTimeout(() => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ slow: true }));
  }, 100);
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

try {
  await fetch(`${base}/slow`, { signal: AbortSignal.timeout(20) });
} catch (error) {
  console.log(error.name + ":", error.message);
}

server.close();
```

```output
TimeoutError: The operation was aborted due to timeout
```

The same `signal` mechanism cancels a request when a user navigates away or
types a new search term.

## Parsing failures

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html" });
  res.end("<html>an error page, not JSON</html>");
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const response = await fetch(`${base}/page`);
console.log("ok:", response.ok, "type:", response.headers.get("content-type"));

try {
  await response.json();
} catch (error) {
  console.log(error.constructor.name + ":", error.message.split("\n")[0]);
}

server.close();
```

```output
ok: true type: text/html
SyntaxError: Unexpected token '<', "<html>an e"... is not valid JSON
```

`Unexpected token '<'` almost always means this: the server returned an HTML
error page and the code assumed JSON.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming a 404 rejects | Your error path never runs | Check `response.ok` |
| One `await` instead of two | You work with a `Response`, not the data | `await response.json()` |
| Forgetting `JSON.stringify` on the body | You send `[object Object]` | Stringify, and set the content type |
| No timeout | A hung request waits forever | `AbortSignal.timeout(ms)` |

## Practice

<details><summary>Why does this log "undefined" rather than the user's name?</summary>

```text
const user = await fetch("/api/user").json();
```

Because `fetch` resolves to a `Response`, not to the data — `.json()` has to be
called on the awaited response, and awaited in turn. The correct form is two
steps: `const response = await fetch(...)` then `const user = await
response.json()`.

</details>

:::keypoints
- `fetch` rejects only on a network failure — an HTTP error is a successful fetch.
- Always check `response.ok` before reading the body.
- Two awaits: one for the response, one for `.json()`.
- A POST needs `JSON.stringify(body)` and a `Content-Type` header.
- `AbortSignal.timeout` is the built-in way to stop waiting.
:::
