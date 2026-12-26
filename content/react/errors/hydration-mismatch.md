---
title: "Hydration failed: the server HTML did not match"
description: The server and the browser rendered different markup. The five things that differ between them, and why a date or a random number guarantees this.
kind: error
track: react
slug: hydration-mismatch
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: The HTML the server sent and the first render in the browser disagree. Anything that reads the clock, randomness, the window or `localStorage` differs between the two, because the server has none of those. Render the same thing on both, then change it in an effect.
related:
  - cannot-read-properties-of-undefined
faq:
  - question: What is hydration?
    answer: The browser reusing the server's HTML instead of rebuilding it. React walks the existing DOM and attaches its own handlers and state to it.
  - question: Why does a date cause this?
    answer: The server formats it at request time and the browser at load time, in a different time zone. Two different strings for the same value.
  - question: What else differs?
    answer: Math.random, Date, window and document, localStorage, user agent checks, and anything that depends on the viewport.
  - question: What is the fix?
    answer: Render the server's answer on the first browser render too, then update in an effect. The effect runs only in the browser, after hydration has matched.
  - question: Is suppressHydrationWarning a fix?
    answer: It silences one element where a difference is genuinely expected, such as a timestamp. It does not fix a mismatch caused by a real bug.
---

The HTML the server produced and the browser's first render do not match.

:::keypoints
- The server has no clock in your time zone, no randomness you control, no
  window and no storage.
- Anything reading those renders differently in the two places.
- Render the same thing on both, then change it in an effect.
- An effect never runs on the server, which is what makes it the right place.
:::

:::note
**About the output on this page.** The harness mounts with `createRoot`, not
`hydrateRoot`, so it cannot reproduce the hydration warning itself.

What it *can* show is the cause: the same component rendered on the server and
in the browser, producing two different strings. That difference is the whole
mechanism. The warning is React noticing it.
:::

## A clock differs

```react server-render.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Stamp({ at }: { at: number }) {
  // Reads the clock during render. The hour depends on the time zone.
  return <span>rendered at {new Date(at).getHours()}:00</span>;
}

// One instant in time, rendered twice.
const instant = 1767268800000;

// The server: running in UTC, as servers usually are.
process.env.TZ = 'UTC';
const server = renderToStaticMarkup(<Stamp at={instant} />);

// The browser: the reader's own zone.
process.env.TZ = 'Asia/Kolkata';
const browser = renderToStaticMarkup(<Stamp at={instant} />);

console.log('server :', server);
console.log('browser:', browser);
console.log('match  :', server === browser);
```

```output
server : <span>rendered at 12:00</span>
browser: <span>rendered at 17:00</span>
match  : false
```

Same instant, same component, two different strings. React compares the HTML
it was given against what it just rendered, finds `12` where it expected `17`,
and reports a mismatch.

## What differs between the two

| Read during render | Server | Browser |
| --- | --- | --- |
| `new Date()` | Request time, server zone | Load time, reader's zone |
| `Math.random()` | One value | A different value |
| `window`, `document` | **Undefined** | Present |
| `localStorage` | **Undefined** | Present |
| `navigator.userAgent` | The request header | The real browser |
| Viewport width | Unknown | Real |

:::warning
`window is not defined` on the server and a hydration mismatch in the browser
are the same mistake seen from two sides: reading something during render that
only one of the two environments has.
:::

## The fix: render the same, then change

```react-dom after-hydration.tsx
import { useEffect, useState } from 'react';

export default function Stamp() {
  // The value both sides can agree on.
  const [shown, setShown] = useState('loading the time');

  // Effects never run on the server, so this changes nothing about the HTML
  // the server produced — it only runs after the browser has matched it.
  useEffect(() => {
    setShown('the browser time, set after hydration');
  }, []);

  return <span>{shown}</span>;
}

export const steps = [{ wait: 150 }];
```

```output
mount: loading the time
after waiting 150ms: the browser time, set after hydration
```

The first render is the server's answer, so hydration matches. The effect then
replaces it with the browser's.

That is the general pattern, and it applies to every row in the table above:

```text
render   ->  something both sides can produce
effect   ->  the browser-only value
```

## Five common causes

| Cause | Looks like | Fix |
| --- | --- | --- |
| A formatted date | `{date.toLocaleString()}` | Format on one side, or an effect |
| A random id or value | `Math.random()` | `useId`, or an effect |
| Reading `window` | `window.innerWidth` | An effect |
| Reading storage | `localStorage.getItem(...)` | An effect |
| Markup the parser moves | `<div>` inside `<p>` | Fix the nesting |

That last one surprises people. The browser's HTML parser silently corrects
invalid nesting, so the DOM it builds is not what the server sent — and React
compares against the corrected DOM.

## How to fix it

1. Read which element React names, and look at what it renders.
2. Ask whether any part of it reads the clock, randomness, the window or
   storage during render.
3. Move that read into an effect, and render something neutral first.
4. If the difference is genuinely expected on one element — a live timestamp —
   `suppressHydrationWarning` on that element only.
5. Check the nesting is valid HTML. A `<div>` inside a `<p>` is a mismatch the
   parser creates for you.

:::tip
`suppressHydrationWarning` is not a general fix. It silences one element and
nothing else, and it does not make the content correct — it only says you
expected the two to differ there.
:::
