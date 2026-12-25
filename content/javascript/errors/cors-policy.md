---
title: "Blocked by CORS policy: No Access-Control-Allow-Origin"
description: Why the browser blocks a response that arrived perfectly well, what a preflight request is, and why only the server can fix it.
kind: error
track: javascript
slug: cors-policy
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: The request succeeded and the browser threw the response away, because the server did not say your origin is allowed to read it. Only the server can fix this by sending an Access-Control-Allow-Origin header — no change to your fetch call will.
related:
  - unexpected-token-json
  - unhandled-promise-rejection
faq:
  - question: Why does it work in Postman or curl but not in the browser?
    answer: Because CORS is a browser rule, not an HTTP one. Postman, curl and Node have no origin to protect, so they never apply it. Seeing the response in curl tells you nothing about whether the browser will allow it.
  - question: Can I disable CORS in my JavaScript?
    answer: No. It is enforced by the browser outside your page's reach. Launching a browser with security flags off is a debugging trick, never a fix, and never something your users can do.
  - question: What is a preflight request?
    answer: An automatic OPTIONS request the browser sends before certain requests, asking which methods, headers and origins are allowed. If it is not answered correctly the real request is never sent.
  - question: What does mode "no-cors" do?
    answer: It stops the error by making the response opaque, which means you cannot read the status, the headers or the body. It is useful for fire-and-forget requests and useless for fetching data.
---

A CORS failure in the console looks like this:

```text
Access to fetch at 'https://api.example.com/users' from origin
'https://app.example.com' has been blocked by CORS policy: No
'Access-Control-Allow-Origin' header is present on the requested resource.
```

The important word is **blocked**, not *failed*. The request left your machine,
the server answered it, and the browser then refused to hand the answer to your
code.

:::warning
CORS is enforced by the **browser** and configured on the **server**. Nothing
you change in your JavaScript can grant access — the fix is always a response
header, a proxy, or the same origin.
:::

| What you see | Means |
| --- | --- |
| No `Access-Control-Allow-Origin` | The server sent no CORS header at all |
| Origin not allowed | It sent one, for a different origin |
| Preflight failed | The `OPTIONS` request was not answered correctly |
| Credentials with a wildcard | `*` is not allowed when sending cookies |

## What the server has to send

Here is a real server answering a real request, so you can see the headers
rather than read about them:

```javascript
import { createServer } from "node:http";

const server = createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-origin": "https://app.example.com",
      "access-control-allow-methods": "GET, POST, DELETE",
      "access-control-allow-headers": "content-type, authorization",
      "access-control-max-age": "86400",
    });
    res.end();
    return;
  }
  res.writeHead(200, {
    "content-type": "application/json",
    "access-control-allow-origin": "https://app.example.com",
  });
  res.end(JSON.stringify({ users: 2 }));
});

await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const preflight = await fetch(`${base}/users`, { method: "OPTIONS" });
console.log("preflight status:", preflight.status);
for (const header of ["allow-origin", "allow-methods", "allow-headers", "max-age"]) {
  console.log(`  ${header}:`, preflight.headers.get(`access-control-${header}`));
}

const response = await fetch(`${base}/users`);
console.log("data:", await response.json());
console.log("allowed origin:", response.headers.get("access-control-allow-origin"));

server.close();
```

```output
preflight status: 204
  allow-origin: https://app.example.com
  allow-methods: GET, POST, DELETE
  allow-headers: content-type, authorization
  max-age: 86400
data: { users: 2 }
allowed origin: https://app.example.com
```

Notice that this script fetched the data with no trouble at all — **because
Node does not enforce CORS**. The same request from a page served at a
different origin would be blocked by the browser on the strength of those
headers alone. That is the single most useful thing to understand here: the
header is a message to the browser, and nothing else reads it.

## Which requests need a preflight

```javascript
const needsPreflight = ({ method = "GET", headers = {} }) => {
  const simpleMethods = new Set(["GET", "HEAD", "POST"]);
  const simpleHeaders = new Set(["accept", "accept-language", "content-language", "content-type"]);
  const simpleTypes = new Set([
    "application/x-www-form-urlencoded",
    "multipart/form-data",
    "text/plain",
  ]);

  if (!simpleMethods.has(method)) return true;
  for (const [name, value] of Object.entries(headers)) {
    const key = name.toLowerCase();
    if (!simpleHeaders.has(key)) return true;
    if (key === "content-type" && !simpleTypes.has(value.split(";")[0].trim())) return true;
  }
  return false;
};

const requests = [
  ["GET with no headers", { method: "GET" }],
  ["POST as a form", { method: "POST", headers: { "content-type": "multipart/form-data" } }],
  ["POST as JSON", { method: "POST", headers: { "content-type": "application/json" } }],
  ["GET with a token", { method: "GET", headers: { authorization: "Bearer x" } }],
  ["DELETE", { method: "DELETE" }],
];

for (const [label, request] of requests) {
  console.log(`${label}: ${needsPreflight(request) ? "preflight" : "sent directly"}`);
}
```

```output
GET with no headers: sent directly
POST as a form: sent directly
POST as JSON: preflight
GET with a token: preflight
DELETE: preflight
```

This is why a plain `GET` can work while adding one `Authorization` header
breaks it, and why `POST` with `content-type: application/json` — the most
ordinary request there is — always triggers a preflight.

## The error messages, and what each one means

| Message | What the server did wrong |
| --- | --- |
| No `Access-Control-Allow-Origin` header is present | Sent no CORS headers at all |
| The value does not match the supplied origin | Allowed a different origin — check for a trailing slash or `http` vs `https` |
| Method `DELETE` is not allowed by `Access-Control-Allow-Methods` | Did not list the method in its preflight answer |
| Request header `authorization` is not allowed | Did not list the header in `Access-Control-Allow-Headers` |
| Response to preflight has HTTP status 405 | Does not handle `OPTIONS` at all |
| Wildcard `*` cannot be used when credentials mode is include | Sent `*` while you sent cookies — it must name your exact origin |

That last one catches people often. With `credentials: "include"` the server
must echo a specific origin **and** send `Access-Control-Allow-Credentials:
true`. A wildcard is rejected on purpose, because `*` plus cookies would let
any site read a logged-in response.

## Credentials, concretely

```javascript
import { createServer } from "node:http";

const withCredentials = (origin) => ({
  "access-control-allow-origin": origin,
  "access-control-allow-credentials": "true",
});

const server = createServer((req, res) => {
  const origin = req.headers.origin ?? "https://app.example.com";
  res.writeHead(200, { "content-type": "application/json", ...withCredentials(origin) });
  res.end(JSON.stringify({ signedIn: true }));
});

await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const response = await fetch(`${base}/me`, { headers: { origin: "https://app.example.com" } });
console.log(response.headers.get("access-control-allow-origin"));
console.log(response.headers.get("access-control-allow-credentials"));
console.log(await response.json());

server.close();
```

```output
https://app.example.com
true
{ signedIn: true }
```

Echoing `req.headers.origin` back is the usual implementation — but echo it
only after checking it against a list you control. Echoing any origin that
asks, together with credentials, is the same as having no protection at all.

## How to fix it, in 20 seconds

1. Open the Network tab and find the request. Did it get a response? Usually
   yes — which confirms the server is reachable and the problem is the headers.
2. Look at the response headers for `access-control-allow-origin`. Missing, or
   a different origin?
3. If there is an `OPTIONS` request listed just above, read its status. A 404
   or 405 means the server does not handle preflights.
4. Fix it **on the server**. If it is not your server, you need a proxy.

## The three real fixes

**You control the server.** Add the headers. Every framework has a middleware
for it — `cors` for Express, `CORSMiddleware` for FastAPI, and so on. Name your
origins explicitly rather than using `*`.

**You do not control the server.** Put a small proxy of your own between you
and it. Your page calls your proxy on your own origin, your proxy calls the API
server to server, and CORS never enters into it. This is also where an API key
belongs, since a key in front-end code is public.

**In development.** Use your dev server's proxy option, which serves the API
under your own origin:

```text
// vite.config.js
export default {
  server: {
    proxy: { "/api": { target: "https://api.example.com", changeOrigin: true } },
  },
};
```

Your code then fetches `/api/users` with no cross-origin request at all. Be
aware this hides the problem until production, so make sure the real server
sends the headers too.

## What not to do

**`mode: "no-cors"`.** The error goes away and so does the data: `response.ok`
is `false`, the status is `0` and the body cannot be read. It is only useful
for requests whose answer you genuinely do not need.

**A browser launched with web security disabled.** A debugging trick, not a
fix. Your users will not be launching their browsers that way.

**A CORS proxy you found on the internet.** You are sending every request, and
every token in it, to a stranger's server.

:::keypoints
- The browser enforces CORS; the server decides it. Your code cannot opt out.
- The request usually reached the server — only the **response** was withheld from your page.
- Anything beyond a simple request triggers a preflight `OPTIONS` call.
- With credentials, the origin must be named exactly — `*` is rejected.
- The real fixes are a server header, a proxy, or serving from the same origin.
:::
