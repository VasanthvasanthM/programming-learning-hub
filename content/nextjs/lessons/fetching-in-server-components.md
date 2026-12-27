---
title: Fetching in server components
description: How a server component awaits data directly, why that removes the loading state you used to write, and how to spot a waterfall in your own build output.
kind: lesson
track: nextjs
block: C · Data
order: 20
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A server component can be async, so it awaits data directly and returns finished HTML. There is no effect, no loading state and no client-side fetch. Independent requests must be started together or they queue into a waterfall."
faq:
  - question: Do I still need useEffect to fetch data?
    answer: Not in a server component. Mark the component async and await the data. useEffect is for the browser, and a server component never runs there.
  - question: Can I query a database directly in a page?
    answer: Yes, and you should. The page runs on the server, so there is no reason to call your own API endpoint from it.
  - question: What is a waterfall?
    answer: Two independent requests that run one after the other because the second await cannot start until the first finishes. Promise.all starts them together instead.
  - question: Where does error handling go?
    answer: Throw, and let error.tsx catch it. A try/catch in the component works too, but the boundary is usually what you want for a failed fetch.
---

A server component can be `async`. So it awaits its data and returns HTML.

No effect. No loading flag. No second request from the browser.

:::syntax
```tsx
export default async function Page() {
  const user = await getUser(1);
  return <h1>{user.name}</h1>;
}
```

`await` at the top of the component. That is the whole pattern.
:::

## Example

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/db.ts
export async function getUser(id: number) {
  return { id, name: 'Ada', teamId: 3 };
}

export async function getTeam(id: number) {
  return { id, name: 'Platform' };
}

export async function getInvoices(userId: number) {
  return [{ id: 1, total: '12.00' }, { id: 2, total: '8.50' }];
}

// file: app/page.tsx
import { getUser, getTeam, getInvoices } from './db';

export default async function Page() {
  const user = await getUser(1);

  const [team, invoices] = await Promise.all([
    getTeam(user.teamId),
    getInvoices(user.id),
  ]);

  return (
    <main>
      <h1>{user.name}</h1>
      <p>Team: {team.name}</p>
      <ul>
        {invoices.map((invoice) => (
          <li key={invoice.id}>{invoice.total}</li>
        ))}
      </ul>
    </main>
  );
}
```

```output
<!DOCTYPE html><html lang="en"><head></head><body><main><h1>Ada</h1><p>Team: <!-- -->Platform</p><ul><li>12.00</li><li>8.50</li></ul></main></body></html>
```

### Example explained

- The page is `async` and awaits three things.
- `getUser` runs first, because the other two need its result.
- `getTeam` and `getInvoices` are independent, so they run **together**.
- The HTML contains the finished data. Nothing is fetched in the browser.

On this page you will learn:

- how to await data in a component
- how to see a waterfall in your own build
- when to use `Promise.all`
- where errors should go

:::note
These examples use a local `async` function rather than a network call, so the
page does not depend on anybody's server. `fetch` behaves the same way: it
returns a promise, and you `await` it.
:::

## Seeing a waterfall

Two independent awaits, one after the other. Watch the build output.

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/db.ts
export async function load(name: string) {
  console.log('start ' + name);
  await new Promise((done) => setTimeout(done, 20));
  console.log('done ' + name);
  return name;
}

// file: app/page.tsx
import { load } from './db';

export default async function Page() {
  const user = await load('user');
  const team = await load('team');

  return <p>{user} {team}</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
start user
done user
start team
done team
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
└ ○ /_not-found

○  (Static)  prerendered as static content
```

`team` did not start until `user` finished. The page took both waits, one after
the other.

## Fixing it with Promise.all

Same two loads, started together.

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/db.ts
export async function load(name: string) {
  console.log('start ' + name);
  await new Promise((done) => setTimeout(done, 20));
  console.log('done ' + name);
  return name;
}

// file: app/page.tsx
import { load } from './db';

export default async function Page() {
  const [user, team] = await Promise.all([load('user'), load('team')]);

  return <p>{user} {team}</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
start user
start team
done user
done team
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
└ ○ /_not-found

○  (Static)  prerendered as static content
```

### Compare the two

| Shape | Order in the log | Total wait |
| --- | --- | --- |
| `await a; await b;` | start a, done a, start b, done b | a **plus** b |
| `await Promise.all([a, b])` | start a, start b, done a, done b | the slower of the two |

Both starts now happen before either finishes. That is what you are looking for.

:::tip
`console.log` in a server component prints to your terminal during the build
and during a request. It is the quickest way to find a waterfall in a real
page.
:::

## When a waterfall is unavoidable

Sometimes the second request genuinely needs the first result.

```tsx
const user = await getUser(1);
const team = await getTeam(user.teamId);   // needs user
```

That is a dependency, not a mistake. The fix is not `Promise.all` — it is to
start the independent parts alongside it:

```tsx
const user = await getUser(1);
const [team, invoices] = await Promise.all([
  getTeam(user.teamId),
  getInvoices(user.id),
]);
```

## Why it works

A server component returns a promise, and React waits for it before writing
that part of the HTML.

```text
1. call the component
2. it returns a promise
3. React awaits it
4. the resolved JSX becomes HTML
```

Three things follow:

- **No loading state.** The HTML is not written until the data is there, so
  there is no "empty then filled" step to manage.
- **Awaits are sequential by default.** JavaScript's `await` blocks the
  function, exactly as it does anywhere else. Nothing about Next changes that.
- **Errors propagate.** A rejected promise throws, and the nearest `error.tsx`
  catches it.

To overlap work, start the promises before awaiting any of them. `Promise.all`
does that; two `await` lines do not.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `useEffect` to fetch in a server component | hooks are not allowed there | `await` the data |
| Two `await` lines for independent data | a waterfall, twice the wait | `Promise.all` |
| Calling your own `/api` route from a page | an extra network hop | query the data directly |
| `Promise.all` on dependent calls | the second needs the first's result | keep the dependency, parallelise the rest |
| A loading flag in a server component | there is no state to hold it | use `loading.tsx` or `<Suspense>` |
| Swallowing a fetch error with `catch` | the page renders half-empty | throw and let `error.tsx` handle it |

## Practice

<details><summary>Load a user, then that user's team and invoices, without a third wait.</summary>

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/db.ts
export async function load(name: string) {
  console.log('start ' + name);
  await new Promise((done) => setTimeout(done, 20));
  console.log('done ' + name);
  return name;
}

// file: app/page.tsx
import { load } from './db';

export default async function Page() {
  const user = await load('user');
  const [team, invoices] = await Promise.all([load('team'), load('invoices')]);

  return <p>{user} {team} {invoices}</p>;
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
start user
done user
start team
start invoices
done team
done invoices
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
└ ○ /_not-found

○  (Static)  prerendered as static content
```

One unavoidable wait, then two in parallel. The log shows `done user` before
either of the other two starts, and then both starts together.

</details>

:::keypoints
- A server component can be `async` and awaits data directly.
- There is no effect, no loading flag and no browser fetch.
- Two `await` lines run one after the other. That is a waterfall.
- `Promise.all` starts independent work together.
- `console.log` in a server component prints during the build, which is how you find one.
- Throw on failure and let `error.tsx` catch it.
:::
