---
title: Optimistic updates
description: How useOptimistic shows a change before the server confirms it, why the optimistic value disappears on its own, and what happens when the action fails.
kind: lesson
track: nextjs
block: D · Mutations
order: 44
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "useOptimistic takes the real data and a function that applies a pending change to it. The change shows immediately and is discarded automatically when the action finishes, so the server's answer always wins in the end."
faq:
  - question: Do I have to undo the optimistic value if the action fails?
    answer: No. It is discarded when the action settles, either way. The UI returns to the real data on its own, which is why there is no rollback code.
  - question: Why must the update be inside startTransition?
    answer: An optimistic update only exists for the duration of a transition. Outside one, React has nothing to tie it to and warns that it was applied outside a transition.
  - question: Does this replace useActionState?
    answer: No, they pair. useActionState carries the result and the pending flag; useOptimistic carries the provisional view of the data while that is in flight.
  - question: Is the optimistic row real?
    answer: No. It exists only in the browser, only until the action settles. Give it an id you can recognise, because it is not the id the database will assign.
---

`useOptimistic` shows a change **before** the server confirms it.

```tsx
const [shown, addOptimistic] = useOptimistic(todos, (current, next: string) => [
  ...current,
  { id: -1, title: next },
]);
```

Render `shown`. React discards the optimistic part when the action settles.

## The shape that works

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

export async function addTodo(title: string) {
  await new Promise((done) => setTimeout(done, 10));
  revalidatePath('/');
}

// file: app/page.tsx
import { List } from './list';
import { addTodo } from './actions';

export default async function Page() {
  const todos = await Promise.resolve([{ id: 1, title: 'Socks' }]);
  return <List todos={todos} onAdd={addTodo} />;
}

// file: app/list.tsx
'use client';

import { useOptimistic, useState, startTransition } from 'react';

type Todo = { id: number; title: string };

export function List({ todos, onAdd }: { todos: Todo[]; onAdd: (title: string) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [shown, addOptimistic] = useOptimistic(todos, (current, next: string) => [
    ...current,
    { id: -1, title: next },
  ]);

  return (
    <form
      action={() => {
        startTransition(() => addOptimistic(title));
        void onAdd(title);
        setTitle('');
      }}
    >
      <input value={title} onChange={(event) => setTitle(event.target.value)} />
      <button type="submit">Add</button>
      <ul>
        {shown.map((todo) => (
          <li key={todo.id}>{todo.title}</li>
        ))}
      </ul>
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

- The page is a server component and fetches the real list.
- `list.tsx` is a client component, because hooks live there.
- `addTodo` crosses as a prop because it is a server action.
- The route is still `○`. An optimistic UI changes nothing about rendering.

On this page you will learn:

- what the two arguments are
- why `startTransition` is required
- what happens when the action fails
- when the pattern is not worth it

## The two arguments

```tsx
useOptimistic(realData, applyPendingChange)
```

| Argument | What it is |
| --- | --- |
| `realData` | the server's data, as a prop |
| `applyPendingChange` | `(current, payload) => next`, a pure function |

The returned setter takes the **payload**, not the finished state. React calls
your function with the current value and that payload.

So the function must be pure and must not mutate `current`. Spread it.

## The optimistic value expires on its own

This is the part that removes the code you would otherwise write.

```text
1. addOptimistic('Hat')     ->  the list shows Socks, Hat
2. the action runs
3. the action settles       ->  the optimistic entry is dropped
4. the real data arrives     ->  the list shows what the server says
```

| The action | What the user sees |
| --- | --- |
| Succeeds | the optimistic row, then the real row, indistinguishable |
| Fails | the optimistic row, then it vanishes |
| Is slow | the optimistic row for longer |

There is **no rollback code**, because there is nothing to roll back. The
optimistic value was never state you owned.

:::warning
A failing action looks like the row quietly disappearing. That is correct
behaviour and terrible communication. Pair it with `useActionState` so the
failure says something.
:::

## startTransition is required

```tsx
startTransition(() => addOptimistic(title));
```

An optimistic update exists only for the life of a transition. Called outside
one, React warns that it was applied outside a transition and the value does
not survive.

Inside a `<form action={…}>` the submission is already a transition, so a call
made directly in the action callback is covered — but wrapping it explicitly,
as above, is clearer and works in both places.

## When not to use it

| Situation | Better choice |
| --- | --- |
| A delete that cannot be undone | confirm first, no optimism |
| A payment | wait for the server |
| The server assigns something visible, like an invoice number | wait, or do not show it |
| A slow list the user is scanning | optimistic, definitely |
| A like button | optimistic, definitely |

The test is whether a brief wrong answer is cheap. A missing like for 200ms is
cheap. A wrong balance is not.

## Why it works

React keeps the optimistic value in a layer **above** the real data, scoped to
the transition.

```text
render:   realData + any pending optimistic changes
settle:   drop the optimistic layer, keep realData
```

Which gives every behaviour on this page:

- **No rollback.** Dropping the layer is the rollback.
- **The server always wins.** The layer is temporary by construction.
- **It needs a transition**, because the transition is what defines "until
  when".
- **The payload, not the state.** React has to be able to re-apply your change
  to whatever the real data is at the time.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Calling the setter outside a transition | a React warning, no update | wrap it in `startTransition` |
| Mutating `current` in the updater | React cannot re-apply it | return a new array |
| Writing rollback code | it never runs, and hides the real flow | delete it |
| Using the real id for the optimistic row | key collisions when the real row arrives | use a recognisable placeholder |
| Optimism on an irreversible action | the user trusts a result that did not happen | wait for the server |
| No failure message | the row vanishes with no explanation | pair with `useActionState` |

## Practice

<details><summary>Make a like button respond instantly and still tell the truth.</summary>

```tsx
// app/actions.ts
'use server';

import { revalidatePath } from 'next/cache';

export async function like(postId: number) {
  await db.likes.insert({ postId });
  revalidatePath('/posts');
}
```

```tsx
// app/like-button.tsx
'use client';

import { useOptimistic, startTransition } from 'react';
import { like } from './actions';

export function LikeButton({ postId, likes }: { postId: number; likes: number }) {
  const [shown, addOptimistic] = useOptimistic(likes, (current) => current + 1);

  return (
    <button
      onClick={() => {
        startTransition(async () => {
          addOptimistic(null);
          await like(postId);
        });
      }}
    >
      {shown} likes
    </button>
  );
}
```

Three choices make this work:

- **The count is a prop**, so the server's number is the source of truth.
- **The updater just adds one.** It does not need to know the payload.
- **The action is awaited inside the transition**, so the optimistic value
  lasts exactly as long as the request.

These blocks show no output because `db` stands in for your own database. The
block above with an `Output` panel was really built.

</details>

:::keypoints
- `useOptimistic(realData, applyChange)` shows a change before the server agrees.
- The setter takes a payload; React applies your function to the current data.
- The optimistic layer is discarded when the action settles, success or failure.
- There is no rollback code, because there is nothing to roll back.
- The call must happen inside a transition.
- Use it where a brief wrong answer is cheap, never where it is not.
:::
