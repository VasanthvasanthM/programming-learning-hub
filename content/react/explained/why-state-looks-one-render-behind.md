---
title: Why state looks one render behind
description: You call setCount and the next line still prints the old number. What a state variable actually is, why three increments give one, and the updater form.
kind: concept
track: react
slug: why-state-looks-one-render-behind
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: A state variable is a constant belonging to one render. Calling the setter asks React for another render with a new value; it does not change the variable you are holding. The old value is correct for the render you are still in.
related:
  - use-state
  - why-components-re-render
  - usestate-vs-usereducer
faq:
  - question: Is setState asynchronous?
    answer: Not in the promise sense. It queues a re-render, and the variable in the current render never changes, because it is a const.
  - question: Why did three increments only add one?
    answer: All three read the same count from the same render, so all three queued the same value. The updater form reads the queue instead.
  - question: How do I read the new value?
    answer: You do not need to. Keep it in a local variable if this line needs it, and otherwise read it on the next render, where it is just the state variable.
  - question: Does awaiting help?
    answer: No. There is nothing to await, and the variable is captured by the closure, so after an await it is still the old one.
  - question: Does React batch updates in a timeout?
    answer: Yes, since React 18. Timeouts, promises and native event handlers are all batched, not only React event handlers.
---

The classic first surprise with `useState`.

```react-dom one-behind.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    setCount(count + 1);
    // The next line runs immediately, in the render we are still in.
    console.log('right after setCount, count is', count);
  }

  return (
    <button id="inc" onClick={handleClick}>
      count {count}
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0
click #inc: count 1
click #inc: count 2
--- console ---
right after setCount, count is 0
right after setCount, count is 1
```

The screen is right and the log is right. They are describing different
renders.

**The short version**

```text
count is a const belonging to THIS render.
setCount asks React for a NEW render, with a new value.
Nothing can change the const you are holding.
```

| | What it does |
| --- | --- |
| `count` | The value for the render you are in. Never changes. |
| `setCount(v)` | Queues a re-render in which `count` will be `v` |
| Reading `count` after | Still this render, so still the old value |

:::tip
It is not "asynchronous". It is a `const`. Nothing was ever going to reassign
it, and React never claimed it would.
:::

## Three increments, one increase

```react-dom three-times.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    // All three read the SAME count, from this render.
    setCount(count + 1);
    setCount(count + 1);
    setCount(count + 1);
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
```

With `count` as `0`, every one of the three calls queued "set it to 1". React
applied all three, and 1 three times is 1.

## The updater form reads the queue

```react-dom updater.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    // Each function receives whatever the previous one produced.
    setCount((n) => n + 1);
    setCount((n) => n + 1);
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
click #inc: count 3
```

Same three calls, same component, and now the answer is 3. The difference is
where the previous value came from: the render, or the queue.

| Form | Reads | Three calls give |
| --- | --- | --- |
| `setCount(count + 1)` | The render's `count` | 1 |
| `setCount(n => n + 1)` | The pending value | 3 |

:::warning
`setCount(count + 1)` is not wrong — it is wrong *twice in one handler*. One
call per handler is the normal case and reads better. Reach for the updater
when the new value depends on the old one and something else might also be
updating it.
:::

## Awaiting does not help

```react-dom after-await.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  async function handleClick() {
    setCount(count + 1);
    await new Promise((resolve) => setTimeout(resolve, 10));
    // A different render has already happened by now. This closure still
    // holds the old one.
    console.log('after awaiting, count is still', count);
  }

  return (
    <button id="inc" onClick={handleClick}>
      count {count}
    </button>
  );
}

export const steps = [{ click: '#inc' }, { wait: 150 }];
```

```output
mount: count 0
click #inc: count 1
after waiting 150ms: count 1
--- console ---
after awaiting, count is still 0
```

The screen moved on and the closure did not. `count` was captured when this
render ran, and awaiting cannot reach into a function that has already been
called.

## What to do instead

Keep the value you need in an ordinary variable:

```react-dom local-variable.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    // One value, used for both the state and this line.
    const next = count + 1;
    setCount(next);
    console.log('the new value is', next);
  }

  return (
    <button id="inc" onClick={handleClick}>
      count {count}
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0
click #inc: count 1
click #inc: count 2
--- console ---
the new value is 1
the new value is 2
```

That covers almost every real case. If the value has to reach a server or a
parent, send `next`; do not wait for the state to catch up.

## React batches, everywhere

Two state changes in one go produce one render, and since React 18 that
applies outside event handlers too.

```react-dom batching.tsx
import { useState } from 'react';

let renders = 0;

export default function App() {
  renders += 1;
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);

  console.log('render', renders, '- a', a, 'b', b);

  function later() {
    setTimeout(() => {
      // Two changes, in a timeout, outside any React event.
      setA((n) => n + 1);
      setB((n) => n + 1);
    }, 10);
  }

  return (
    <button id="go" onClick={later}>
      a {a} b {b}
    </button>
  );
}

export const steps = [{ click: '#go' }, { wait: 150 }];

// StrictMode is off for this one, so the count below is renders, not
// renders doubled. See the note underneath.
export const strictMode = false;
```

```output
mount: a 0 b 0
click #go: a 0 b 0
after waiting 150ms: a 1 b 1
--- console ---
render 1 - a 0 b 0
render 2 - a 1 b 1
```

Two setters, one render. A state change is not a render; a batch of them is.

:::note
Every other example on this page runs in `StrictMode`, which deliberately
calls your component twice to expose impure renders. That would have printed
`render 1`, `render 2` for the first render alone and made this example
unreadable, so it is switched off here. If your own render counts arrive in
pairs during development, this is why.
:::

## The mental model

```text
render 1:  count = 0   ->  click  ->  setCount(1) queued
render 2:  count = 1   ->  the screen shows 1
```

There is no moment where `count` is both. Each render is a separate call to
your function, with its own constants, its own closures and its own handlers.
Asking "what is `count` now" is asking about a render, not about a variable.

:::keypoints
- A state variable is a `const` belonging to one render.
- The setter queues a new render; it never changes the current variable.
- Two `set(count + 1)` calls in one handler both read the same `count`.
- `set(n => n + 1)` reads the pending value, so repeats accumulate.
- Need the new value on this line? Put it in a local variable first.
:::
