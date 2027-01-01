---
title: "Cannot read properties of undefined in a component"
description: The React-specific causes of this crash — data that has not loaded, an index that misses, and a prop that was never passed — plus the fix for each.
kind: error
track: react
slug: cannot-read-properties-of-undefined
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: Something you read a property from is `undefined`. In a component that is nearly always data that has not arrived yet, an array index that missed, or a prop nobody passed. Render a loading state, or default the value.
related:
  - objects-are-not-valid-as-a-react-child
  - hydration-mismatch
faq:
  - question: Why does it work on the second render?
    answer: Because the data arrived. The first render happens before the fetch resolves, so the component must handle the empty case too.
  - question: Is optional chaining the fix?
    answer: It stops the crash and often hides the real question, which is what to show while the data is missing. Use it, then decide what the empty state looks like.
  - question: Why did TypeScript not catch it?
    answer: It usually does. The common escapes are `as`, `any` from a fetch, and index access, which TypeScript assumes succeeds unless noUncheckedIndexedAccess is on.
  - question: What about a missing prop?
    answer: TypeScript catches a missing required prop. It cannot catch one lost by a spread, or one passed as undefined from untyped code.
  - question: Should I default in the parent or the child?
    answer: The child, if the empty case is its business. The parent, if the child should never see an empty value at all.
---

You read a property from `undefined`. In a component there are three usual
reasons.

:::keypoints
- Data that has not loaded yet — the first render happens before the fetch.
- An array index that missed.
- A prop that was never passed, usually lost in a spread.
- `?.` stops the crash. It does not decide what to show instead.
:::

## Cause 1: the first render

```react-dom not-loaded.tsx
import { Component, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

// A boundary only so the real message is visible on this page. React would
// otherwise replace the whole tree and log a generic warning.
class Show extends Component<{ children: ReactNode }, { message: string | null }> {
  state: { message: string | null } = { message: null };
  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }
  render() {
    if (this.state.message !== null) return <span>caught: {this.state.message}</span>;
    return this.props.children;
  }
}

type User = { name: string; address: { city: string } };

function Profile() {
  // No initial value, so `user` is undefined on the first render.
  const [user, setUser] = useState<User>();

  useEffect(() => {
    setTimeout(() => setUser({ name: 'Ada', address: { city: 'London' } }), 10);
  }, []);

  // The assertion hides the undefined from the checker, which is the only
  // reason this compiles.
  const loaded = user as User;
  return <span>{loaded.address.city}</span>;
}

export default function App() {
  return (
    <Show>
      <Profile />
    </Show>
  );
}

export const steps = [{ wait: 60 }];
```

```output
mount: caught: Cannot read properties of undefined (reading 'address')
after waiting 60ms: caught: Cannot read properties of undefined (reading 'address')
--- console ---
error: TypeError: Cannot read properties of undefined (reading 'address')

The above error occurred in the <Profile> component.

React will try to recreate this component tree from scratch using the error boundary you provided, Show.
```

There is the real message, in full. The component rendered before the data
existed, so `user` was `undefined` and `user.address` could not be read.

Handle the empty case instead:

```react-dom loading-state.tsx
import { useEffect, useState } from 'react';

type User = { name: string; address: { city: string } };

export default function Profile() {
  const [user, setUser] = useState<User>();

  useEffect(() => {
    setTimeout(() => setUser({ name: 'Ada', address: { city: 'London' } }), 10);
  }, []);

  // The empty case gets its own branch, above everything that needs the data.
  if (user === undefined) return <span>loading</span>;

  return <span>{user.address.city}</span>;
}

export const steps = [{ wait: 60 }];
```

```output
mount: loading
after waiting 60ms: London
```

## Cause 2: an index that missed

```react-dom bad-index.tsx
type Row = { label: string };

const rows: Row[] = [{ label: 'first' }];

export default function List() {
  // Index 5 does not exist. TypeScript assumes an index access succeeds.
  const row = rows[5];
  return <span>{row.label}</span>;
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
warn: An error occurred in the <List> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

```react-dom guarded-index.tsx
type Row = { label: string };

const rows: Row[] = [{ label: 'first' }];

export default function List() {
  const row = rows[5];
  // Checked, because an index access can always miss.
  if (!row) return <span>no such row</span>;
  return <span>{row.label}</span>;
}

export const clicks: string[] = [];
```

```output
mount: no such row
```

:::tip
`noUncheckedIndexedAccess` makes TypeScript type every index access as
`T | undefined`, which turns this whole category into a compile error. It is
not part of `strict` — you have to ask for it.
:::

## Cause 3: a prop lost in a spread

```react-dom lost-prop.tsx
type Props = { user: { name: string } };

function Greeting({ user }: Props) {
  return <span>hello {user.name}</span>;
}

export default function App() {
  // Everything except the one prop Greeting needs.
  const props = { title: 'page' } as unknown as Props;
  return <Greeting {...props} />;
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
warn: An error occurred in the <Greeting> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

The `as unknown as Props` is what let it compile. Without the assertion,
TypeScript refuses the spread — which is the real lesson of this one.

## The three causes

| Cause | Symptom | Fix |
| --- | --- | --- |
| Data not loaded | Works on a second render, crashes on the first | A loading branch |
| Index missed | Crashes only for some data | Check the result, or `noUncheckedIndexedAccess` |
| Prop lost in a spread | Crashes always, from one call site | Stop asserting, let the checker look |

## How to fix it

1. Read the property name in the message and find where it is read.
2. Ask what the value is on the **first** render, before anything has loaded.
3. Add a branch for the empty case — not `?.` on its own, which renders
   nothing and tells the user nothing.
4. If the value came through an `as`, remove the assertion and let TypeScript
   explain.

:::warning
`user?.address?.city` makes the crash go away and leaves a blank space where
the city should be. That is a different bug, harder to notice. Decide what the
empty state should say.
:::
