---
title: Forms and useActionState
description: How a form reports what the server action returned, where the pending flag comes from, and why the hook belongs in a client component and the action does not.
kind: lesson
track: nextjs
block: D · Mutations
order: 31
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "useActionState wraps a server action and gives you back its last return value, a form action to submit to, and a pending flag. The hook needs a client component; the action it wraps must stay in a server file."
faq:
  - question: What does useActionState return?
    answer: Three things, in order: the action's last return value, a form action to pass to the form, and a boolean that is true while a submission is in flight.
  - question: Why does the action take two arguments?
    answer: The first is the previous state, so the action can build on what it returned last time. The second is the FormData. That order is fixed.
  - question: Do I still need revalidatePath?
    answer: Yes, if the page shows data the action changed. The returned state updates the message; it does not refresh the rest of the page.
  - question: Can the action live in the same file as the form?
    answer: Only if that file is a server component. A client component cannot define a server action inline, so the action goes in a file with 'use server' at the top.
---

`useActionState` wraps a server action and gives you back three things.

```tsx
const [state, formAction, pending] = useActionState(action, initialState);
```

| Returned | What it is |
| --- | --- |
| `state` | whatever the action returned last time |
| `formAction` | pass this to `<form action={…}>` |
| `pending` | `true` while a submission is in flight |

:::syntax
```tsx
'use client';

import { useActionState } from 'react';
import { addTodo } from './actions';

const [state, formAction, pending] = useActionState(addTodo, { message: '' });
```

The hook needs `'use client'`. The action does not live here.
:::

## The shape that works

Two files, and the split between them is the whole lesson.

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

export type State = { message: string };

export async function addTodo(previous: State, formData: FormData): Promise<State> {
  const title = String(formData.get('title') ?? '').trim();
  if (!title) return { message: 'Give it a title.' };
  return { message: `Added "${title}".` };
}

// file: app/page.tsx
import { Form } from './form';

export default function Page() {
  return <Form />;
}

// file: app/form.tsx
'use client';

import { useActionState } from 'react';
import { addTodo, type State } from './actions';

const initial: State = { message: '' };

export function Form() {
  const [state, formAction, pending] = useActionState(addTodo, initial);

  return (
    <form action={formAction}>
      <input name="title" />
      <button type="submit" disabled={pending}>
        {pending ? 'Adding…' : 'Add'}
      </button>
      <p aria-live="polite">{state.message}</p>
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

- `app/actions.ts` has `'use server'`. The action is registered on the server.
- `app/form.tsx` has `'use client'`. The hook needs state, so it must.
- `app/page.tsx` has neither, and stays a server component.
- The route is still `○`: a form does not make a page dynamic.

Four files, three of them one job each. That separation is the pattern.

On this page you will learn:

- what the three returned values are for
- why the action takes two arguments
- what `pending` is good for
- the error when the hook is in the wrong file

## The action signature changes

A plain server action takes only the form data. One wrapped by
`useActionState` takes the previous state first.

| Used as | Signature |
| --- | --- |
| `<form action={addTodo}>` | `(formData: FormData)` |
| `useActionState(addTodo, …)` | `(previous: State, formData: FormData)` |

That order is fixed, and getting it the wrong way round is a type error rather
than a runtime surprise.

The previous state is there so an action can build on its own last answer —
counting attempts, or keeping the values a failed submission already had.

## Using pending

`pending` is `true` from submit until the action resolves.

```tsx
<button type="submit" disabled={pending}>
  {pending ? 'Adding…' : 'Add'}
</button>
```

| Without it | With it |
| --- | --- |
| Double submissions | the button is disabled while in flight |
| No feedback | the label says what is happening |

:::note
`useFormStatus` reads the same flag from **inside** a child of the form, which
is useful when the button is its own component and does not receive `pending`
as a prop.
:::

## The error when the hook is in the wrong file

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
import { useActionState } from 'react';

async function submit(previous: string, formData: FormData): Promise<string> {
  'use server';
  return String(formData.get('title') ?? '');
}

export default function Page() {
  const [state, formAction] = useActionState(submit, '');

  return (
    <form action={formAction}>
      <input name="title" />
      <p>{state}</p>
    </form>
  );
}
```

```output
▲ Next.js 16.5.3 (Turbopack)

  Creating an optimized production build ...

> Build error occurred
Error: Turbopack build failed with 1 error:
./app/page.tsx:1:10
Error: You're importing a module that depends on `useActionState` into a React Server Component module. This API is only available in Client Components. To fix, mark the file (or its parent) with the `"use client"` directive.
    Learn more: https://nextjs.org/docs/app/api-reference/directives/use-client
> 1 | import { useActionState } from 'react';
    |          ^^^^^^^^^^^^^^
  2 |
  3 | async function submit(previous: string, formData: FormData): Promise<string> {
  4 |   'use server';

Ecmascript file had an error
```

The message names `useActionState` rather than `useState`, and the fix is the
same: the **file** holding the hook needs the directive.

Adding `'use client'` to this page would then break the inline `'use server'`
function, because a client component cannot define one. That is why the working
version is split across two files.

## Why it works

The hook keeps the action's last return value in client state and re-submits
through it.

```text
1. the form posts to formAction
2. Next calls the server action with (previousState, formData)
3. the action returns a new state
4. the hook stores it and re-renders
```

Which explains each piece:

- **Two arguments** exist because step 2 always has a previous value to pass.
- **`pending` is client state**, which is why the whole hook needs a client
  component.
- **The action stays on the server**, because only a reference to it crosses.
- **The page stays static**, because nothing in the form reads the request at
  build time.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `useActionState` in a server component | the build error above | `'use client'` on that file |
| An action with only `(formData)` | a type error on the first argument | add `previous` first |
| Expecting the list to refresh | only the returned state changed | call `revalidatePath` in the action |
| Returning a class instance as state | it cannot be serialised back | return plain data |
| No `disabled={pending}` | double submissions on a slow network | disable while in flight |
| An inline `'use server'` inside the client file | a build error | put the action in its own file |

## Practice

<details><summary>Report a validation failure back to the form without losing what was typed.</summary>

```tsx
// app/actions.ts
'use server';

export type State = { message: string; title: string };

export async function addTodo(previous: State, formData: FormData): Promise<State> {
  const title = String(formData.get('title') ?? '').trim();

  // Keep the value, so the input can be refilled.
  if (title.length === 0) return { message: 'Give it a title.', title };
  if (title.length > 200) return { message: 'Too long.', title };

  await db.todos.insert({ title });
  return { message: `Added "${title}".`, title: '' };
}
```

```tsx
// app/form.tsx
'use client';

import { useActionState } from 'react';
import { addTodo, type State } from './actions';

const initial: State = { message: '', title: '' };

export function Form() {
  const [state, formAction, pending] = useActionState(addTodo, initial);

  return (
    <form action={formAction}>
      <input name="title" defaultValue={state.title} />
      <button type="submit" disabled={pending}>Add</button>
      <p aria-live="polite">{state.message}</p>
    </form>
  );
}
```

Three choices make this work:

- **The state carries the value, not just the message.** That is what the
  previous-state argument is for.
- **`defaultValue`, not `value`.** The input stays uncontrolled, so typing
  needs no state of its own.
- **`aria-live="polite"`** so a screen reader announces the result.

These two blocks are shown without output because `db` stands in for your own
database. Every block on this page with an `Output` panel was really built.

</details>

:::keypoints
- `useActionState` returns the last state, a form action, and a pending flag.
- The wrapped action takes `(previousState, formData)`, in that order.
- The hook needs `'use client'`; the action needs its own `'use server'` file.
- `pending` is client state, so it exists only inside a client component.
- The returned state updates the message, not the rest of the page.
- Put the submitted value in the state to refill a failed form.
:::
