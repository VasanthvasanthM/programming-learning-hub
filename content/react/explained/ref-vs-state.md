---
title: useRef vs useState
description: A ref changes immediately and re-renders nothing. State re-renders and arrives on the next one. Which to use for a value, a DOM node and a timer id.
kind: concept
track: react
slug: ref-vs-state
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: Both survive a re-render. Changing state asks React to render again; changing a ref does not, so the screen keeps the old value. Use state for anything the user sees, and a ref for anything they do not — a DOM node, a timer id, a previous value.
related:
  - use-ref
  - use-state
  - state-vs-props
faq:
  - question: Why did my screen not update?
    answer: Because you changed a ref. React is not watching `.current`, so nothing re-renders. Any value the user reads must be state.
  - question: Is a ref faster than state?
    answer: It avoids a re-render, which is the only sense in which it is faster. Using one to avoid a render the user needs is not an optimisation.
  - question: Can I read a ref during render?
    answer: Avoid it. Render must be pure, and `.current` can change without a render, so two renders could disagree. Read it in an event handler or an effect.
  - question: Does a ref survive a re-render?
    answer: Yes. That is what makes it different from an ordinary variable, which is recreated on every render.
  - question: What is ref.current for a DOM element?
    answer: The real DOM node, set by React after it commits. It is null during the first render, because the node does not exist yet.
---

Both remember a value between renders. Only one of them tells React.

```react-dom ref-only.tsx
import { useRef } from 'react';

export default function Counter() {
  const count = useRef(0);

  function handleClick() {
    count.current += 1;
    console.log('the ref is now', count.current);
  }

  return (
    <button id="inc" onClick={handleClick}>
      count {count.current}
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0
click #inc: count 0
click #inc: count 0
--- console ---
the ref is now 1
the ref is now 2
```

The value really did change — twice — and the screen never moved. Nothing
asked React to render again.

:::note
This example breaks the rule given further down, by reading `.current` during
render. That is deliberate: it is the only way to show on a page that the
rendered value is stale. In real code, a value you render is state.
:::

The same component with state:

```react-dom state-version.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    setCount(count + 1);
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
```

**The short version**

| | `useRef` | `useState` |
| --- | --- | --- |
| Survives a re-render | Yes | Yes |
| Changing it re-renders | **No** | **Yes** |
| New value readable | **Immediately** | On the next render |
| Read during render | Avoid it | Yes, that is the point |
| Use for | Things the user does not see | Things the user sees |

:::tip
If the user is meant to notice the change, it is state. That is the whole
decision, and everything else is detail.
:::

## A ref is immediate; state is not

```react-dom immediate.tsx
import { useRef, useState } from 'react';

export default function Both() {
  const [stateCount, setStateCount] = useState(0);
  const refCount = useRef(0);

  function handleClick() {
    setStateCount(stateCount + 1);
    refCount.current += 1;

    // Read on the very next line, in the same handler.
    console.log('ref:  ', refCount.current);
    console.log('state:', stateCount);
  }

  return (
    <button id="inc" onClick={handleClick}>
      clicked
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: clicked
click #inc: clicked
click #inc: clicked
--- console ---
ref:   1
state: 0
ref:   2
state: 1
```

Two values incremented together; one is readable at once and one is not. The
ref is an ordinary mutable object, so `.current` is just a property. The state
variable is a `const` belonging to the render that is still running.

## Not the same as a plain variable

A variable declared in the component body is created again on every render, so
it forgets.

```react-dom plain-variable.tsx
import { useRef, useState } from 'react';

export default function App() {
  // Created from scratch on every render.
  let plain = 0;
  const kept = useRef(0);
  const [, force] = useState(0);

  function handleClick() {
    plain += 1;
    kept.current += 1;
    console.log('plain', plain, '- ref', kept.current);
    // Force a re-render so the two can be compared after one.
    force((n) => n + 1);
  }

  return (
    <button id="inc" onClick={handleClick}>
      clicked
    </button>
  );
}

export const clicks = ['#inc', '#inc', '#inc'];
```

```output
mount: clicked
click #inc: clicked
click #inc: clicked
click #inc: clicked
--- console ---
plain 1 - ref 1
plain 1 - ref 2
plain 1 - ref 3
```

`plain` goes back to 0 every time the component re-renders. The ref is the
same object across all of them, which is the only thing `useRef` really
guarantees.

## What refs are actually for

The most common use is not a value at all — it is a DOM node.

```react-dom focus.tsx
import { useRef } from 'react';

export default function Form() {
  // null until React has created the node and attached it.
  const input = useRef<HTMLInputElement>(null);

  return (
    <div>
      <input id="name" ref={input} defaultValue="" />
      <button id="focus" onClick={() => input.current?.focus()}>
        focus it
      </button>
      <span> </span>
      <button
        id="check"
        onClick={() => console.log('focused element:', document.activeElement?.tagName)}
      >
        which is focused
      </button>
    </div>
  );
}

export const clicks = ['#check', '#focus', '#check'];
export const reads = ['#name'];
```

```output
mount: focus it which is focused | #name=""
click #check: focus it which is focused | #name=""
click #focus: focus it which is focused | #name=""
click #check: focus it which is focused | #name=""
--- console ---
focused element: BODY
focused element: INPUT
```

React gave the real DOM node to `input.current` after it committed, and
`focus()` is the browser's own method. There is no React way to focus
something; you reach for the node.

| Refs are for | Why not state |
| --- | --- |
| A DOM node | It is not rendered, it *is* the render |
| A `setTimeout` / `setInterval` id | Nothing needs re-rendering to clear it |
| The previous value of a prop | Reading it must not cause a render |
| Whether an effect has already run | Changing it should change nothing on screen |
| A value a slow animation writes constantly | 60 renders a second for nothing |

## The rule about render

```text
During render:  do not read .current, do not write .current
In a handler:   both are fine
In an effect:   both are fine
```

React may call your component twice before committing — StrictMode does
exactly that in development — so a render that writes to a ref does it an
unpredictable number of times. Keep render a pure function of props and state.

:::warning
A ref is not an escape from the rules of state. Reaching for one because the
screen "re-renders too much" usually means the value belongs somewhere else,
not that it should stop being state.
:::

## Choosing

| The value | Use |
| --- | --- |
| Shown on screen | State |
| A form input the user types into | State, or an uncontrolled input |
| A DOM node you need to call a method on | A ref |
| A timer or subscription id | A ref |
| Derived from props or other state | Neither — calculate it |
| Fixed for the component's whole life | A constant, or `useRef` for an object |

:::keypoints
- Both survive re-renders; only state causes one.
- `.current` is readable immediately; a state variable is not.
- A plain variable is recreated every render — a ref is not.
- The common use for a ref is a DOM node, not a value.
- Do not read or write `.current` during render.
:::
