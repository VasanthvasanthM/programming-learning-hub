---
title: Server actions
description: How a function marked 'use server' becomes something a form or a button can call, the two rules the build enforces, and what to do after the data changes.
kind: lesson
track: nextjs
block: D · Mutations
order: 40
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "A server action is an async function marked 'use server'. Next registers it on the server and gives the browser a reference, so a form can call it directly. No endpoint, no fetch and no client-side JSON handling."
faq:
  - question: Do server actions replace API routes?
    answer: For your own forms and buttons, yes. Route handlers are still right for webhooks and public APIs, where the caller is not your own UI.
  - question: Must a server action be async?
    answer: Yes. The build fails with "Server Actions must be async functions" if it is not, because the browser always calls it across the network.
  - question: Can I define one inside a client component?
    answer: No. Put it in a file with 'use server' at the top and import it, or define it in a server component and pass it down as a prop.
  - question: Does the page update after the action runs?
    answer: Not by itself. Call revalidatePath or revalidateTag inside the action, or redirect, so the next render sees the new data.
---

A server action is an `async` function marked `'use server'`.

Next registers it on the server. The browser gets a **reference**, not the code.

:::syntax
```tsx
// app/actions.ts
'use server';

export async function addTodo(formData: FormData) {
  await db.todos.insert({ title: formData.get('title') });
}
```

Then: `<form action={addTodo}>`. No endpoint, no `fetch`.
:::

## A form that calls one

```tsx
// app/actions.ts
'use server';

export async function addTodo(formData: FormData) {
  const title = String(formData.get('title') ?? '');
  await db.todos.insert({ title });
}
```

```tsx
// app/page.tsx
import { addTodo } from './actions';

export default function Page() {
  return (
    <form action={addTodo}>
      <input name="title" />
      <button type="submit">Add</button>
    </form>
  );
}
```

The page stays a server component. The form posts to the action, and the
browser never sees the insert.

On this page you will learn:

- the two rules the build enforces
- where an action may be defined
- how to read the form data
- what to do after the data changes

## Rule 1 — it must be async

```next-errors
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

export function addTodo(formData: FormData) {
  console.log(formData.get('title'));
}

// file: app/page.tsx
import { addTodo } from './actions';

export default function Page() {
  return (
    <form action={addTodo}>
      <button type="submit">Add</button>
    </form>
  );
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...

> Build error occurred
Error: Turbopack build failed with 1 error:
./app/actions.ts:3:17
Error: Server Actions must be async functions.
  1 | 'use server';
  2 |
> 3 | export function addTodo(formData: FormData) {
    |                 ^^^^^^^
  4 |   console.log(formData.get('title'));
  5 | }
  6 |

Ecmascript file had an error

Import trace:
  Server Component:
    ./app/actions.ts
    ./app/page.tsx
```

Every export of a `'use server'` file must be `async`. The call always crosses
the network, so the return value is always a promise.

## Rule 2 — not inline in a client component

```next-errors
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/page.tsx
import { Form } from './form';

export default function Page() {
  return <Form />;
}

// file: app/form.tsx
'use client';

export function Form() {
  async function save(formData: FormData) {
    'use server';
    console.log(formData.get('title'));
  }

  return (
    <form action={save}>
      <button type="submit">Add</button>
    </form>
  );
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...

> Build error occurred
Error: Turbopack build failed with 1 error:
./app/form.tsx:5:5
Error: It is not allowed to define inline "use server" annotated Server Actions in Client Components.
    To use Server Actions in a Client Component, you can either export them from a separate file with "use server" at the top, or pass them down through props from a Server Component.

    Read more: https://nextjs.org/docs/app/api-reference/directives/use-server#using-server-functions-in-a-client-component
  3 | export function Form() {
  4 |   async function save(formData: FormData) {
> 5 |     'use server';
    |     ^^^^^^^^^^^^
  6 |     console.log(formData.get('title'));
  7 |   }
  8 |

Ecmascript file had an error

Import trace:
  Server Component:
    ./app/form.tsx
    ./app/page.tsx
```

The message gives you both fixes. A client component's code is in the browser,
so a server function cannot be written inside it.

## Where an action may live

| Defined in | Allowed | Notes |
| --- | --- | --- |
| A file starting with `'use server'` | yes | the usual place |
| Inside a server component, with `'use server'` in the body | yes | fine for one-offs |
| Inside a client component | **no** | the error above |
| Imported by a client component from a `'use server'` file | yes | this is the way |

## Reading the form

The argument is a standard `FormData`.

```tsx
'use server';

export async function addTodo(formData: FormData) {
  const title = String(formData.get('title') ?? '');
  const done = formData.get('done') === 'on';

  if (!title) return;
  await db.todos.insert({ title, done });
}
```

| Input | Read with |
| --- | --- |
| `<input name="title">` | `formData.get('title')` |
| A checkbox | `formData.get('done') === 'on'` |
| Several values | `formData.getAll('tag')` |
| A file | `formData.get('file') as File` |

Everything arrives as a string or a `File`. Convert and validate it yourself —
the browser is not to be trusted here.

## After the data changes

The action runs, and the page still shows the old data. Tell Next what to
refresh.

```tsx
'use server';

import { revalidatePath } from 'next/cache';

export async function addTodo(formData: FormData) {
  await db.todos.insert({ title: formData.get('title') });
  revalidatePath('/todos');
}
```

| Call | Effect |
| --- | --- |
| `revalidatePath('/todos')` | that route is re-rendered on the next visit |
| `revalidateTag('todos')` | every fetch tagged `todos` is refreshed |
| `redirect('/todos')` | navigate, which also loads fresh data |
| nothing | the user sees stale data |

## Why it works

Next compiles a `'use server'` function into a **registered endpoint**, and
gives the client an id for it.

```text
build:    register addTodo    -> id
browser:  <form action=…>     -> POST the id plus the form data
server:   look up the id, run the function
```

That single mechanism explains every rule:

- **It must be async**, because the call is a network round trip.
- **It cannot be inline in a client component**, because there is no server
  module to register.
- **It may be passed as a prop**, because only the id crosses, which is why
  this one function type escapes the serialisation rule.
- **It does not refresh the page**, because rendering and mutating are
  separate steps. `revalidatePath` joins them.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A non-async export in a `'use server'` file | the build fails | make it `async` |
| `'use server'` inside a client component | the build fails | move it to its own file |
| Trusting `formData` values | invalid or hostile data reaches the database | validate on the server |
| Forgetting `revalidatePath` | the page shows stale data | revalidate or redirect |
| Returning a class instance from an action | it cannot be serialised back | return plain data |
| Using an action as a general API | it is tied to your UI | use `route.ts` for public endpoints |

## Practice

<details><summary>Write an action that validates, writes, and refreshes the list.</summary>

```tsx
// app/actions.ts
'use server';

import { revalidatePath } from 'next/cache';

export async function addTodo(formData: FormData) {
  const title = String(formData.get('title') ?? '').trim();

  // Validate on the server. The browser's `required` attribute is a hint.
  if (title.length === 0 || title.length > 200) return;

  await db.todos.insert({ title });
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
        <input name="title" required maxLength={200} />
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

Three things make this correct:

- **The action is `async` and in its own file**, so both build rules are met.
- **Validation happens on the server.** `required` and `maxLength` are
  convenience, not enforcement.
- **`revalidatePath` runs after the write**, so the list reflects it.

These two blocks are shown without output because `db` is a stand-in for your
own database. Every block on this page with an `Output` panel was really built.

</details>

:::keypoints
- A server action is an `async` function marked `'use server'`.
- Every export of a `'use server'` file must be async, or the build fails.
- An action cannot be defined inline in a client component.
- It may be passed to a client component as a prop, because only an id crosses.
- `formData` values are strings or files, and must be validated on the server.
- Call `revalidatePath` or `redirect` afterwards, or the page stays stale.
:::
