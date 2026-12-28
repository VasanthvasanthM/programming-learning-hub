---
title: Revalidating after a mutation
description: Why a page still shows old data after a successful write, what revalidatePath and revalidateTag each clear, and where the call has to go.
kind: lesson
track: nextjs
block: D · Mutations
order: 42
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "A server action changes the data but not the rendered page. Call revalidatePath to mark a route stale, or revalidateTag to mark every fetch carrying that tag stale. Without one of them the next render serves the cached version."
faq:
  - question: Why does my list not update after adding a row?
    answer: Because the page was cached. The write succeeded and nothing told Next the render was out of date, so it served the old HTML.
  - question: Which should I use, path or tag?
    answer: A path when you know exactly which route changed. A tag when several routes show the same data and you do not want to list them all.
  - question: Can I call revalidatePath during a render?
    answer: No. It belongs in a server action or a route handler. Calling it while rendering is a request to invalidate what you are currently producing.
  - question: Does redirect also refresh the data?
    answer: Navigating loads the destination fresh, so a redirect often hides the problem. It does not clear the cache, so the route you left can still be stale.
---

A write changes the **data**. It does not change the **rendered page**.

So the next visit serves the cached render, with the old rows in it.

:::syntax
```tsx
'use server';

import { revalidatePath } from 'next/cache';

export async function addTodo(formData: FormData) {
  await db.todos.insert({ title: formData.get('title') });
  revalidatePath('/todos');
}
```

The call goes **after** the write, inside the action.
:::

## Example

```next-build
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/actions.ts
'use server';

import { revalidatePath } from 'next/cache';

export async function refresh() {
  revalidatePath('/');
}

// file: app/page.tsx
import { refresh } from './actions';

export default function Page() {
  return (
    <form action={refresh}>
      <button type="submit">Refresh</button>
    </form>
  );
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...
✓ Compiled successfully in <time>
  Running TypeScript ...
  Finished TypeScript in <time> ...
  Collecting page data using <workers> workers ...
✓ Generating static pages using <workers> workers (3/3) in <time>
  Finalizing page optimization ...

Route (app)
┌ ○ /
└ ○ /_not-found

○  (Static)  prerendered as static content
```

### Example explained

- The route is still `○`, prerendered at build time.
- `revalidatePath` does not make the route dynamic.
- It marks the prerendered output stale, so the **next** request rebuilds it.
- The action is in its own `'use server'` file, as actions must be.

On this page you will learn:

- what each function clears
- where the call must go
- how tags avoid listing every route
- why a redirect can hide the problem

## Path or tag

| Call | Clears |
| --- | --- |
| `revalidatePath('/todos')` | that one route |
| `revalidatePath('/blog/[slug]', 'page')` | every URL of that dynamic route |
| `revalidatePath('/', 'layout')` | that route and everything below it |
| `revalidateTag('todos')` | every cached fetch carrying that tag |

A path is precise and needs you to know the routes. A tag is indirect and does
not.

### Tagging a fetch

```tsx
const res = await fetch('https://api.example.com/todos', {
  next: { tags: ['todos'] },
});
```

Then one call reaches every route that used it:

```tsx
revalidateTag('todos');
```

Use a tag when three pages show the same list. Use a path when one page does.

## Where the call goes

| Called from | Allowed |
| --- | --- |
| A server action | yes |
| A route handler | yes |
| During a render | **no** |
| A client component | no, call an action instead |

Revalidating while rendering asks Next to throw away the thing it is building.
It belongs after a write, not during a read.

:::warning
`revalidatePath` is not a refresh of the current response. It marks the cache
stale so the **next** request rebuilds. The user who submitted the form sees
the new data because the action's response carries the fresh render with it.
:::

## A redirect is not a revalidation

```tsx
export async function addTodo(formData: FormData) {
  await db.todos.insert({ title: formData.get('title') });
  redirect('/todos');   // navigates, but clears nothing
}
```

Navigating loads the destination, so the list often looks correct — and the
route the user came **from** is still stale.

| After a write | Needed |
| --- | --- |
| Stay on the page | `revalidatePath` |
| Redirect elsewhere | `revalidatePath` for the route you left, then `redirect` |
| Nothing is cached anywhere | neither |

## Why it works

Next caches the rendered output of a route, not just the data inside it.

```text
1. build       render /todos, store the HTML
2. a request   serve the stored HTML
3. a write     the database changes; the stored HTML does not
4. revalidate  mark the stored HTML stale
5. next request  render again, store again
```

Which explains the parts people get wrong:

- **The write succeeding is not the problem.** Step 3 really did happen.
- **The cache does not know what your action touched.** Step 4 is manual
  because only you know which routes show that data.
- **It affects the next request.** Marking something stale is not the same as
  rebuilding it now.
- **Tags exist because paths do not compose.** One piece of data can appear on
  routes you have never thought about.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No revalidation after a write | the list never updates | call `revalidatePath` |
| Calling it during a render | it is not allowed there | move it into the action |
| `revalidatePath('/todos')` for a dynamic route | only that exact URL | pass the pattern and `'page'` |
| Relying on `redirect` to refresh | the previous route stays stale | revalidate, then redirect |
| Revalidating the whole layout every time | every route below rebuilds | target the route that changed |
| Tagging nothing and using tags | the call matches no fetch | add `next: { tags: [...] }` |

## Practice

<details><summary>Add a row, refresh just the list, and leave the rest of the site cached.</summary>

```tsx
// app/actions.ts
'use server';

import { revalidatePath } from 'next/cache';

export async function addTodo(formData: FormData) {
  const title = String(formData.get('title') ?? '').trim();
  if (!title) return;

  await db.todos.insert({ title });

  // Just this route. Not the layout, and not the whole site.
  revalidatePath('/todos');
}
```

```tsx
// app/todos/page.tsx
import { addTodo } from '../actions';

export default async function Todos() {
  const todos = await db.todos.all();

  return (
    <main>
      <form action={addTodo}>
        <input name="title" required />
        <button type="submit">Add</button>
      </form>
      <ul>
        {todos.map((todo) => (
          <li key={todo.id}>{todo.title}</li>
        ))}
      </ul>
    </main>
  );
}
```

Three choices make this right:

- **The call is after the write.** Revalidating first would cache the old rows
  again.
- **One path, not the layout.** `'layout'` would rebuild every route below `/`.
- **No redirect.** The user stays where they are, and the action's response
  already carries the new list.

These blocks show no output because `db` stands in for your own database. Every
block on this page with an `Output` panel was really built.

</details>

:::keypoints
- A successful write leaves the rendered page unchanged until you say otherwise.
- `revalidatePath` marks a route stale; `revalidateTag` marks tagged fetches stale.
- The call belongs in a server action or a route handler, never in a render.
- It affects the next request, not the current response.
- `redirect` navigates but clears nothing.
- Target the route that changed, not the layout above it.
:::
