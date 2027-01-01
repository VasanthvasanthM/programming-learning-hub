---
title: Text content does not match server-rendered HTML
description: The four things that make a server render and a browser render disagree, why the fix is almost never suppressHydrationWarning, and what that prop really does.
kind: error
track: nextjs
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "The HTML the server sent and the first browser render disagree. The usual causes are a clock, a random value, a locale-dependent format, or reading localStorage during render. Fix the cause; suppressHydrationWarning only hides the warning."
related:
  - usesearchparams-suspense-boundary
  - event-handlers-cannot-be-passed
faq:
  - question: Why does it only happen in the browser?
    answer: Because it is a comparison. The server render succeeded and the browser render succeeded; hydration found they differ. Nothing is wrong with either one alone.
  - question: Does suppressHydrationWarning fix it?
    answer: No. It silences the warning for one element and keeps the server's text. Use it only where the difference is expected and harmless, such as a timestamp.
  - question: Why is a date so often the cause?
    answer: toLocaleString uses the environment's locale and timezone. The server's and the visitor's rarely match, so the same Date produces two different strings.
  - question: Could a browser extension cause it?
    answer: Yes. Extensions that inject attributes into body or html are a known cause, which is why the Next starter puts suppressHydrationWarning on the html element.
---

The HTML the server sent and the browser's first render **disagree**.

Both renders succeeded. Hydration is the comparison that failed.

:::note
This error appears in the browser console, not in a build. Every other error
page in this track shows output captured from a real `next build`; this one
cannot, because no build can perform the comparison. The message below is
quoted from Chrome's console rather than captured here, and the React track's
[hydration mismatch page](/react/errors/hydration-mismatch/) shows the same
warning with its output really captured.
:::

```text
Text content does not match server-rendered HTML.
Warning: Text content did not match. Server: "01/03/2026" Client: "3/1/2026"
```

## The four causes

Nearly every instance is one of these.

| Cause | Why the two differ |
| --- | --- |
| A clock | `Date.now()` moved between the two renders |
| Randomness | `Math.random()` gave two answers |
| A locale or timezone format | the server's locale is not the visitor's |
| Browser-only state | `localStorage` is undefined on the server |

A fifth, outside your code: an extension that injects attributes into `<html>`
or `<body>`.

## The locale case, in detail

This is the most common one, and the most misdiagnosed.

```tsx
// Broken: two environments, two formats.
export default function Published({ at }: { at: Date }) {
  return <p>{at.toLocaleDateString()}</p>;
}
```

The server formats with its own locale. The visitor's browser formats with
theirs. One writes the day first and the other writes the month first, so the
same `Date` becomes two different strings.

```tsx
// Fixed: one format, chosen by you.
export default function Published({ at }: { at: Date }) {
  return <p>{at.toISOString().slice(0, 10)}</p>;
}
```

Or format deliberately, with an explicit locale:

```tsx
new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC' }).format(at)
```

Pin both the locale and the timezone, and both environments agree.

## Browser-only state

```tsx
// Broken: there is no localStorage during the server render.
'use client';

export function Theme() {
  const theme = localStorage.getItem('theme') ?? 'light';
  return <p>{theme}</p>;
}
```

```tsx
// Fixed: render the server-safe value, then correct it.
'use client';

import { useEffect, useState } from 'react';

export function Theme() {
  const [theme, setTheme] = useState('light');

  useEffect(() => {
    setTheme(localStorage.getItem('theme') ?? 'light');
  }, []);

  return <p>{theme}</p>;
}
```

The first render matches the server, and the effect updates it afterwards.
There is a brief flash of the default, which is the honest cost of the server
not knowing.

## What suppressHydrationWarning does

It silences the warning for **one element's** text and keeps the server's
value. It fixes nothing.

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/page.tsx
export default async function Page() {
  const published = new Date('2026-03-01T09:30:00Z');

  return (
    <article>
      <p suppressHydrationWarning>{published.toISOString()}</p>
      <p>{published.getUTCFullYear()}</p>
    </article>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><article><p>2026-03-01T09:30:00.000Z</p><p>2026</p></article></body></html>
```

### Example explained

- `suppressHydrationWarning` leaves **no trace** in the HTML.
- It is an instruction to React, not an attribute for the browser.
- It covers that element's own text, not its children.
- Both paragraphs render identically either way, because neither value varies.

| Use it for | Do not use it for |
| --- | --- |
| A timestamp that is meant to differ | a locale format you could pin |
| `<html>` or `<body>`, against extensions | a value read from `localStorage` |
| A deliberately client-only readout | anything you have not diagnosed |

:::warning
Reaching for it before finding the cause turns a visible warning into an
invisible bug. The DOM keeps the server's value, so the browser's correct value
is the one discarded.
:::

## Why it happens

Hydration attaches React to existing HTML by walking the server's output and
the client's render together.

```text
1. the server renders  -> HTML
2. the browser renders the same tree
3. hydration compares them node by node
4. a difference -> this warning, and React keeps the server's HTML
```

So:

- **Neither render is broken.** Each is correct for where it ran.
- **The fix is to make them agree**, which usually means removing a dependency
  on the environment.
- **React keeps the server's value**, which is why a suppressed mismatch shows
  the server's answer rather than the right one.
- **A build cannot catch it.** There is only one render at build time, so there
  is nothing to compare.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `toLocaleDateString()` with no locale | server and visitor format differently | pass a locale and a timezone |
| `Date.now()` in render | the two renders differ by milliseconds | pass a fixed date down |
| `Math.random()` for a key or an id | two different values | `useId`, or a stable id |
| `localStorage` during render | undefined on the server | read it in an effect |
| `suppressHydrationWarning` as a first response | the bug is hidden, not fixed | diagnose first |
| Assuming your code is at fault | an extension may be injecting attributes | check with extensions disabled |
