---
title: The rules of hooks
description: Two rules, one reason. Why React matches hooks by call order, what breaks when the order changes, and the error you get when it does.
kind: lesson
track: react
block: C · Hooks in depth
order: 15
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: Call hooks at the top level, and only from components or other hooks. React matches each call to its stored value by position, so the same hooks must run in the same order on every render.
faq:
  - question: What are the two rules?
    answer: Only call hooks at the top level, never inside a condition, loop or nested function. And only call them from a component or another hook.
  - question: Why does the order matter?
    answer: React stores hook values in a list and matches them by position, not by name. A different order on the second render reads the wrong slot.
  - question: What error do I get?
    answer: React has detected a change in the order of Hooks called by your component, followed by a table comparing the previous render with the next one and pointing at the first call that differs.
  - question: Can I put a condition inside a hook?
    answer: Yes. The condition may go inside the effect or the reducer. What may not be conditional is the call itself.
  - question: How do I render conditionally then?
    answer: Call all your hooks first, then return early. The early return goes after the hooks, never between them.
---

There are two rules.

1. **Call hooks at the top level.** Not in a condition, a loop, or a nested
   function.
2. **Call hooks only from a component or another hook.** Not from a plain
   function or an event handler.

Both come from one fact: React matches hooks **by call order**, not by name.

:::syntax
```javascript
function Component() {
  const [a, setA] = useState(1);   // slot 1
  const [b, setB] = useState(2);   // slot 2
  useEffect(() => {}, []);         // slot 3

  if (!a) return null;             // early return AFTER the hooks
}
```

Same hooks, same order, every render.
:::

On this page you will learn:

- why order is what React uses
- what the error looks like when the order changes
- where a condition is allowed
- how to return early without breaking anything

## What the order means

React keeps a list per component. The first `useState` call gets slot 1, the
second gets slot 2, and so on.

```react-dom order.tsx
import { useState } from 'react';

export default function Profile() {
  // Slot 1, then slot 2. The names are ours; React only counts.
  const [name, setName] = useState('Ada');
  const [age, setAge] = useState(36);

  return (
    <div>
      <span>
        {name} is {age}{' '}
      </span>
      <button id="rename" onClick={() => setName('Grace')}>
        rename
      </button>
      <button id="older" onClick={() => setAge((n) => n + 1)}>
        older
      </button>
    </div>
  );
}

export const clicks = ['#rename', '#older'];
```

```output
mount: Ada is 36 renameolder
click #rename: Grace is 36 renameolder
click #older: Grace is 37 renameolder
```

Nothing surprising — because the order never changed.

## Breaking the rule

Now a hook behind a condition.

```react-dom conditional.tsx
import { useState } from 'react';

export default function Profile() {
  const [show, setShow] = useState(false);

  // Only called when `show` is true, so the hook count changes.
  if (show) {
    const [extra] = useState('extra');
    console.log('extra is', extra);
  }

  return (
    <button id="toggle" onClick={() => setShow(true)}>
      show is {String(show)}
    </button>
  );
}

export const clicks = ['#toggle'];
```

```output
mount: show is false
click #toggle:
--- console ---
error: React has detected a change in the order of Hooks called by Profile. This will lead to bugs and errors if not fixed. For more information, read the Rules of Hooks: https://react.dev/link/rules-of-hooks

   Previous render            Next render
   ------------------------------------------------------
1. useState                   useState
2. undefined                  useState
   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

warn: An error occurred in the <Profile> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

React rendered one hook on the first pass and two on the second, and said so.

:::warning
Read the table React printed. It lists the hooks from the previous render
beside the hooks from this one, and marks the first row where they differ:

```text
1. useState                   useState
2. undefined                  useState
```

Slot 2 did not exist last time and does now. That table is the fastest way to
find the offending call — the row it points at is the hook that moved.
:::

## The early return trap

This is the commonest form, and it looks completely reasonable.

```react-dom early-return.tsx
import { useEffect, useState } from 'react';

function Panel({ ready }: { ready: boolean }) {
  const [count, setCount] = useState(0);

  // Returns before the effect's hook call.
  if (!ready) return <span>not ready</span>;

  useEffect(() => {
    console.log('effect ran');
  }, []);

  return (
    <button id="inc" onClick={() => setCount((n) => n + 1)}>
      count {count}
    </button>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  return (
    <div>
      <Panel ready={ready} />
      <button id="go" onClick={() => setReady(true)}>
        go
      </button>
    </div>
  );
}

export const clicks = ['#go'];
```

```output
mount: not readygo
click #go:
--- console ---
error: React has detected a change in the order of Hooks called by Panel. This will lead to bugs and errors if not fixed. For more information, read the Rules of Hooks: https://react.dev/link/rules-of-hooks

   Previous render            Next render
   ------------------------------------------------------
1. useState                   useState
2. undefined                  useEffect
   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

warn: An error occurred in the <Panel> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

Same error, and the table names the hook. Slot 2 was `undefined` before and is
`useEffect` now, because the early return meant the effect was never reached on
the first render.

The fix is to move the return **below** every hook:

```react-dom early-return-fixed.tsx
import { useEffect, useState } from 'react';

function Panel({ ready }: { ready: boolean }) {
  // Every hook first, unconditionally.
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!ready) return;
    console.log('effect ran, ready');
  }, [ready]);

  // Then the early return.
  if (!ready) return <span>not ready</span>;

  return (
    <button id="inc" onClick={() => setCount((n) => n + 1)}>
      count {count}
    </button>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  return (
    <div>
      <Panel ready={ready} />
      <button id="go" onClick={() => setReady(true)}>
        go
      </button>
    </div>
  );
}

export const clicks = ['#go'];
```

```output
mount: not readygo
click #go: count 0go
--- console ---
effect ran, ready
```

Same behaviour, no error. The condition moved **inside** the effect, which is
always allowed.

## Where a condition is allowed

| Position | Allowed |
| --- | --- |
| Around the hook call | No |
| Inside the effect body | Yes |
| Inside a reducer | Yes |
| In the dependency array's values | Yes |
| An early return before a hook | No |
| An early return after every hook | Yes |

:::tip
The question to ask is never "is this conditional" but "does the number and
order of hook calls change". A condition inside a hook changes neither.
:::

## Rule two: who may call a hook

```react-dom in-handler.tsx
import { useState } from 'react';

const NEWLINE = String.fromCharCode(10);

export default function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    try {
      // A hook, called from an event handler. Caught here only so the
      // message is visible; in real code it reaches the console.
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

*Invalid hook call. Hooks can only be called inside of the body of a function
component.* Only the first line is shown here; the full message goes on to
list the three usual causes.

Handlers run after rendering has finished, so there is no hook list to add a
slot to. Note that the count still reached 1 — the `setCount` after the catch
worked fine. Only the hook call was refused.

## Why it works

React stores hook values in an ordered list attached to the component, and a
hook call is "give me the next slot".

There is no name to match on. `useState('Ada')` does not register anything
called `name` — your variable name exists only in your code. React sees the
first call, the second call, the third, and hands back slot 1, 2, 3.

So if the first render makes three calls and the second makes four, every slot
after the change is read by the wrong hook. `useState` would read an effect's
stored value, or an effect would read a piece of state. Rather than let that
happen, React counts the calls and throws when the number changes.

Rule two follows from the same design. The list belongs to "the component
currently rendering", and React only knows which component that is while it is
calling your function. An event handler runs long after, with no component
rendering, so there is nothing to add a slot to.

That is also why the `use` prefix exists. It is the only way tooling can tell
which functions participate in that ordered list and so must obey rule one.

## Common mistakes

- **An early return above a hook.** The commonest version by far. Move the
  return down.
- **A hook inside `if` or `&&`.** Same problem, more obvious.
- **A hook in a loop.** The count changes with the data.
- **A hook in an event handler.** Nothing is rendering.
- **Skipping the lint rule.** It catches every one of these before they run.

:::keypoints
- React matches hooks by position, not by name.
- Same hooks, same order, every render.
- Conditions go inside hooks, never around them.
- Early returns go after every hook call.
:::

## Practice

<details><summary>A list renders one hook per item. It works until the list changes. What happens?</summary>

```react-dom loop.tsx
import { useState } from 'react';

export default function List() {
  const [items, setItems] = useState(['a']);

  // One hook per item. The count follows the data.
  const labels = items.map((item) => {
    const [label] = useState(item.toUpperCase());
    return label;
  });

  return (
    <div>
      <span>{labels.join(',')} </span>
      <button id="add" onClick={() => setItems((current) => [...current, 'b'])}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#add'];
```

```output
mount: A add
click #add:
--- console ---
error: React has detected a change in the order of Hooks called by List. This will lead to bugs and errors if not fixed. For more information, read the Rules of Hooks: https://react.dev/link/rules-of-hooks

   Previous render            Next render
   ------------------------------------------------------
1. useState                   useState
2. useState                   useState
3. undefined                  useState
   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

warn: An error occurred in the <List> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

One item on the first render, two on the second, so the hook count went from
one to two and React threw.

This one is worth recognising because the loop can look innocent: the hook is
not inside an `if`, and on a list that never changes it would work forever.

The fix is to move the hook into a component, so each item gets its own list:

```react-dom loop-fixed.tsx
import { useState } from 'react';

// One component per item. Each has its own hook list of exactly one.
function Label({ item }: { item: string }) {
  const [label] = useState(item.toUpperCase());
  return <span>{label},</span>;
}

export default function List() {
  const [items, setItems] = useState(['a']);

  return (
    <div>
      {items.map((item) => (
        <Label key={item} item={item} />
      ))}
      <button id="add" onClick={() => setItems((current) => [...current, 'b'])}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#add'];
```

```output
mount: A,add
click #add: A,B,add
```

Each `Label` calls exactly one hook, every render, forever. The number of
*components* may change freely — it is the number of hooks **within** one
component that must not.

</details>
