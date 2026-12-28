---
title: Environment variables
description: Which variables reach the browser, which stay on the server, and how to prove which is which by searching the bundle Next actually built.
kind: lesson
track: nextjs
block: E · Production
order: 53
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "Only variables named NEXT_PUBLIC_ are sent to the browser. Everything else is readable on the server and absent from the client bundle. The prefix is the whole mechanism, and a missing prefix is why a value is undefined in a client component."
faq:
  - question: Why is my variable undefined in a client component?
    answer: Because it has no NEXT_PUBLIC_ prefix. Next only inlines prefixed variables into client code; everything else is left out entirely.
  - question: Is a NEXT_PUBLIC_ variable a secret?
    answer: No. It is compiled into JavaScript that anybody can read. Treat every prefixed value as public, because it is.
  - question: Do I need to restart after changing .env?
    answer: Yes. The values are read at build and at server start, not per request, so a change needs a restart or a rebuild.
  - question: Can I read process.env on the server at request time?
    answer: Yes, in a server component, a server action or a route handler. Unprefixed values are available there and nowhere else.
---

One rule: the **`NEXT_PUBLIC_`** prefix decides what reaches the browser.

| Variable | Server | Browser |
| --- | --- | --- |
| `PAYMENT_KEY` | yes | **no** |
| `NEXT_PUBLIC_SHOP_NAME` | yes | yes |

## Example

The question is whether a value really stayed on the server. So this searches
the JavaScript Next wrote for the browser.

```next-build
// env: PAYMENT_KEY=sk-live-7f3a9
// env: NEXT_PUBLIC_SHOP_NAME=Socks Co
// find: sk-live-7f3a9
// find: Socks Co
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/page.tsx
import { Banner } from './banner';

export default async function Page() {
  const key = process.env.PAYMENT_KEY ?? '';

  return (
    <main>
      <p>payments: {key.startsWith('sk-') ? 'ready' : 'not configured'}</p>
      <Banner />
    </main>
  );
}

// file: app/banner.tsx
'use client';

export function Banner() {
  return <p>{process.env.NEXT_PUBLIC_SHOP_NAME ?? 'shop'}</p>;
}
```

```output
client bundle contains "sk-live-7f3a9": no
client bundle contains "Socks Co": yes
```

### Example explained

- Both variables were set for the build. Both were read by the code.
- The server component used `PAYMENT_KEY` and it is **not** in the bundle.
- The client component used the prefixed one and its value **is**.
- That is a search of the real `.next/static` JavaScript, not a claim about it.

On this page you will learn:

- what the prefix does
- where unprefixed values are readable
- why the value is inlined rather than looked up
- which file to put them in

On the next page, [what reached the
browser](/nextjs/what-reached-the-browser/), the same search is used to answer
a different question: what your imports cost.

## Where each is readable

| Code | `PAYMENT_KEY` | `NEXT_PUBLIC_SHOP_NAME` |
| --- | --- | --- |
| Server component | yes | yes |
| Server action | yes | yes |
| Route handler | yes | yes |
| Client component | **undefined** | yes |
| `next.config` | yes | yes |

A missing prefix is the single reason a variable is `undefined` in a client
component. Nothing else causes it.

:::warning
`NEXT_PUBLIC_` is not a security setting you can be careless with. The value
ends up in a JavaScript file served to everybody. There is no such thing as a
prefixed secret.
:::

## The value is inlined, not looked up

In client code, `process.env.NEXT_PUBLIC_SHOP_NAME` is **replaced at build
time** with the literal string. There is no `process` in a browser.

```text
source:  process.env.NEXT_PUBLIC_SHOP_NAME
bundle:  "Socks Co"
```

Three consequences follow:

- **You cannot build the name dynamically.** `process.env['NEXT_PUBLIC_' + x]`
  has nothing to replace, so it is not inlined.
- **A rebuild is needed to change it.** The value is in the file.
- **The same build cannot serve two values.** One build, one value, which
  matters if you promote the same artefact between environments.

For a value that must differ per environment without a rebuild, read it on the
server at request time and pass it down as a prop.

## Which file

| File | Loaded |
| --- | --- |
| `.env` | always |
| `.env.local` | always, except in tests; **git-ignore this one** |
| `.env.development` | `next dev` |
| `.env.production` | `next build` and `next start` |

Later files win. Real secrets belong in `.env.local` or in your host's
dashboard, never in a committed file.

## Why it works

Next compiles two bundles and decides what each is allowed to see.

```text
server bundle   process.env is the real thing, at runtime
client bundle   NEXT_PUBLIC_ reads are replaced with literals; others are not
```

That one difference explains everything above:

- **No prefix, no value.** The read is not replaced and there is no `process`
  in the browser, so it evaluates to `undefined`.
- **The prefix is a declaration of intent.** Writing it is you saying "this may
  be public".
- **Inlining makes it final.** A value compiled into a file cannot change
  without recompiling the file.
- **The server is unaffected.** It has a real `process.env`, so every variable
  is available there.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading an unprefixed value in a client component | `undefined` | prefix it, or fetch it from the server |
| Putting a secret behind `NEXT_PUBLIC_` | it is served to everybody | remove the prefix |
| `process.env['NEXT_PUBLIC_' + name]` | not inlined, so `undefined` | write the full name literally |
| Expecting a change without restarting | the old value persists | restart, or rebuild |
| Committing `.env.local` | the secret is in your history | git-ignore it |
| One build promoted across environments | the baked-in value goes with it | read it on the server per request |

## Practice

<details><summary>Expose a site name to the browser and keep an API key out of it.</summary>

```next-build
// env: ANALYTICS_SECRET=as-9f2b-secret
// env: NEXT_PUBLIC_SITE_NAME=Learn Hub
// find: as-9f2b-secret
// find: Learn Hub
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/track.ts
export async function track(event: string) {
  const secret = process.env.ANALYTICS_SECRET ?? '';
  return secret.length > 0 ? 'sent ' + event : 'not configured';
}

// file: app/page.tsx
import { track } from './track';
import { Footer } from './footer';

export default async function Page() {
  const status = await track('view');

  return (
    <main>
      <p>{status}</p>
      <Footer />
    </main>
  );
}

// file: app/footer.tsx
'use client';

export function Footer() {
  return <footer>{process.env.NEXT_PUBLIC_SITE_NAME ?? 'site'}</footer>;
}
```

```output
client bundle contains "as-9f2b-secret": no
client bundle contains "Learn Hub": yes
```

The secret is used on every request and appears in no file a browser
downloads. The site name is in the bundle, which is exactly what asking for it
in a client component means.

</details>

:::keypoints
- Only `NEXT_PUBLIC_` variables reach the browser.
- Everything else is readable on the server and absent from the client bundle.
- A missing prefix is the only reason a value is `undefined` in client code.
- Prefixed values are inlined as literals, so changing one needs a rebuild.
- A prefixed value is public. There is no such thing as a prefixed secret.
- Keep real secrets in `.env.local`, and git-ignore it.
:::
