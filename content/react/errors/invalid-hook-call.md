---
title: "Invalid hook call"
description: A hook was called somewhere React was not rendering. The four causes, including the two copies of React that produce this with correct-looking code.
kind: error
track: react
slug: invalid-hook-call
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: A hook ran outside a component's render. Either you called it from a handler, a plain function or a class, or there are two copies of React in the project. The message lists those as the three causes because they are genuinely the common ones.
related:
  - hooks-order-changed
  - too-many-re-renders
faq:
  - question: Where may a hook be called?
    answer: At the top level of a function component, or of another hook. Nowhere else — not handlers, not plain functions, not classes, not callbacks.
  - question: Why does the message mention two copies of React?
    answer: Because hooks work through a shared internal pointer. Two Reacts means two pointers, and the one your component uses is not the one that is rendering.
  - question: How do I check for two copies?
    answer: Look for duplicate react entries in your lock file, or a linked package with its own react in node_modules. `npm ls react` lists every copy.
  - question: Is this the same as the hooks-order error?
    answer: No. That one is about the number or order of hooks changing between renders. This one is about calling a hook when nothing is rendering at all.
  - question: Can a custom hook cause it?
    answer: Only by being called from the wrong place. The hook itself is fine; the caller is what matters.
---

A hook ran when React was not rendering a component.

:::keypoints
- Hooks go at the top level of a component or another hook.
- A handler is not a render.
- A plain function is not a component, whatever it returns.
- Two copies of React produce this with code that looks perfect.
:::

## Cause 1: called from a handler

```react-dom in-handler.tsx
import { useState } from 'react';

const NEWLINE = String.fromCharCode(10);

export default function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    try {
      // Handlers run after rendering has finished. There is no hook list.
      const [extra] = useState(0);
      console.log('extra', extra);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.log('threw:', message.split(NEWLINE)[0]);
    }
    setCount((n) => n + 1);
  }

  return (
    <button id="inc" onClick={handleClick}>
      count {count}
    </button>
  );
}

export const clicks = ['#inc'];
```

```output
mount: count 0
click #inc: count 1
--- console ---
threw: Invalid hook call. Hooks can only be called inside of the body of a function component. This could happen for one of the following reasons:
```

The count still reached 1 — only the hook call was refused. Whatever the
handler needs should be read during render instead:

```react-dom in-handler-fixed.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);
  // Read during render, used in the handler.
  const [extra, setExtra] = useState(0);

  function handleClick() {
    setCount((n) => n + 1);
    setExtra((n) => n + 10);
  }

  return (
    <button id="inc" onClick={handleClick}>
      count {count}, extra {extra}
    </button>
  );
}

export const clicks = ['#inc'];
```

```output
mount: count 0, extra 0
click #inc: count 1, extra 10
```

## Cause 2: a plain function that returns JSX

A function is only a component if React calls it as one.

```react-dom called-directly.tsx
import { useState } from 'react';

function Inner() {
  const [value] = useState('from a hook');
  return <span>{value}</span>;
}

export default function App() {
  // Called as a FUNCTION, not rendered as a component. React is not told
  // this is a component boundary, so the hook has no slot of its own.
  const asFunction = Inner();

  return (
    <div>
      <span>direct call: </span>
      {asFunction}
    </div>
  );
}

export const clicks: string[] = [];
```

```output
mount: direct call: from a hook
```

That one happens to work, and it is still wrong. `Inner()`'s `useState` was
added to **App's** hook list, not its own. Render it properly:

```react-dom rendered-properly.tsx
import { useState } from 'react';

function Inner() {
  const [value] = useState('from a hook');
  return <span>{value}</span>;
}

export default function App() {
  return (
    <div>
      <span>rendered: </span>
      <Inner />
    </div>
  );
}

export const clicks: string[] = [];
```

```output
mount: rendered: from a hook
```

:::warning
`Inner()` and `<Inner />` are not the same thing. The first borrows the
caller's hook list, which breaks the moment the call becomes conditional. The
second gives `Inner` its own.
:::

## The four causes

| Cause | How to tell | Fix |
| --- | --- | --- |
| Called in a handler or callback | The error appears on interaction | Call it during render |
| A plain function returning JSX | `Thing()` rather than `<Thing />` | Render it as an element |
| A class component | `this.` nearby | Convert to a function, or use state |
| **Two copies of React** | Code looks correct and still fails | `npm ls react` |

## Two copies of React

This is the one that wastes an afternoon, because the code is right.

Hooks work through a module-level pointer inside React that says "the
component currently rendering". If the app's React and a library's React are
two different modules, there are two pointers. The renderer sets one, your
component reads the other, finds nothing, and reports an invalid call.

Common causes:

- `npm link` on a library that has its own `react` in `node_modules`
- a dependency listing `react` as a dependency rather than a peer dependency
- two versions of `react` in the lock file
- a monorepo where packages resolve `react` to different places

```text
npm ls react       -> every copy, and who asked for it
```

The fix is to make the library's `react` a peer dependency, or to alias both to
one path in the bundler.

## How to fix it

1. Read which component the error names and find the hook calls in it.
2. Check every one is at the top level — not in a handler, loop, condition or
   nested function.
3. Check for `Thing()` where you meant `<Thing />`.
4. If all of that is correct, run `npm ls react` and look for more than one.
