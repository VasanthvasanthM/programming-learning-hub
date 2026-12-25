---
title: Custom hooks
description: A custom hook is a function that calls other hooks. How to extract one, what it does and does not share, and why naming it with use matters.
kind: lesson
track: react
block: C · Hooks in depth
order: 14
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: A custom hook is just a function whose name starts with `use` and that calls other hooks. It shares logic between components, never state — each component that calls it gets its own state.
faq:
  - question: What makes something a custom hook?
    answer: It calls at least one other hook, and its name begins with `use`. There is no special registration; it is an ordinary function.
  - question: Do two components sharing a hook share state?
    answer: No. Each call gets its own state. A hook shares the logic, not the data. Use context or a store to share data.
  - question: Why must the name start with use?
    answer: So the rules of hooks can be checked. Tooling uses the name to know the function may call hooks and must not be called conditionally.
  - question: Can a custom hook call another custom hook?
    answer: Yes, as deep as you like. They compose like ordinary functions.
  - question: When should I extract one?
    answer: When the same sequence of hooks appears twice, or when a component's body is mostly wiring rather than markup.
---

A custom hook is a function that calls other hooks. That is the whole
definition.

:::syntax
```javascript
function useCounter(start) {
  const [count, setCount] = useState(start);
  const increment = () => setCount((c) => c + 1);
  return { count, increment };
}
```

An ordinary function. The `use` prefix is what makes it a hook.
:::

On this page you will learn:

- how to extract one from a component
- why two components using it do not share state
- how to compose hooks out of other hooks
- why the `use` prefix is not decoration

## Extracting one

Here is a component with its logic inline.

```react-dom inline.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);
  const increment = () => setCount((c) => c + 1);
  const reset = () => setCount(0);

  return (
    <div>
      <span>count {count} </span>
      <button id="inc" onClick={increment}>
        add
      </button>
      <button id="reset" onClick={reset}>
        reset
      </button>
    </div>
  );
}

export const clicks = ['#inc', '#inc', '#reset'];
```

```output
mount: count 0 addreset
click #inc: count 1 addreset
click #inc: count 2 addreset
click #reset: count 0 addreset
```

The same thing with the logic lifted out:

```react-dom extracted.tsx
import { useState } from 'react';

// The custom hook. Nothing React-specific about it except the hooks it calls.
function useCounter(start: number) {
  const [count, setCount] = useState(start);
  return {
    count,
    increment: () => setCount((c) => c + 1),
    reset: () => setCount(start),
  };
}

export default function Counter() {
  const { count, increment, reset } = useCounter(0);

  return (
    <div>
      <span>count {count} </span>
      <button id="inc" onClick={increment}>
        add
      </button>
      <button id="reset" onClick={reset}>
        reset
      </button>
    </div>
  );
}

export const clicks = ['#inc', '#inc', '#reset'];
```

```output
mount: count 0 addreset
click #inc: count 1 addreset
click #inc: count 2 addreset
click #reset: count 0 addreset
```

Identical behaviour. The component is now about markup, and the hook is about
state.

## Each call gets its own state

This is the part people get wrong.

```react-dom separate.tsx
import { useState } from 'react';

function useCounter(start: number) {
  const [count, setCount] = useState(start);
  return { count, increment: () => setCount((c) => c + 1) };
}

function Counter({ id }: { id: string }) {
  // Same hook, separate state.
  const { count, increment } = useCounter(0);
  return (
    <button id={id} onClick={increment}>
      {id} is {count}
    </button>
  );
}

export default function App() {
  return (
    <div>
      <Counter id="a" />
      <Counter id="b" />
    </div>
  );
}

export const clicks = ['#a', '#a', '#b'];
```

```output
mount: a is 0b is 0
click #a: a is 1b is 0
click #a: a is 2b is 0
click #b: a is 2b is 1
```

Two clicks on `a` and one on `b`. They counted independently.

:::warning
A custom hook shares **logic**, not **state**. If you want two components to
see the same value, that value has to live somewhere they both read from —
context, a store, or a shared parent.
:::

## Hooks compose

A custom hook can call other custom hooks.

```react-dom compose.tsx
import { useEffect, useState } from 'react';

// Hook 1: a counter.
function useCounter(start: number) {
  const [count, setCount] = useState(start);
  return { count, increment: () => setCount((c) => c + 1) };
}

// Hook 2: logs whenever a value changes. Built on useEffect.
function useLogged(label: string, value: number) {
  useEffect(() => {
    console.log(label, 'is now', value);
  }, [label, value]);
}

// Hook 3: both of the above.
function useLoggedCounter(label: string) {
  const { count, increment } = useCounter(0);
  useLogged(label, count);
  return { count, increment };
}

export default function Counter() {
  const { count, increment } = useLoggedCounter('clicks');
  return (
    <button id="inc" onClick={increment}>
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
clicks is now 0
clicks is now 0
clicks is now 1
clicks is now 2
```

Three hooks, each doing one job, composed like any other functions.

## The use prefix

The name is how the rules of hooks can be enforced. Call a hook-shaped
function without the prefix and nothing warns you, but the rule is still
broken.

```react-dom naming.tsx
import { useState } from 'react';

// Named correctly.
function useName() {
  return useState('Ada');
}

export default function Profile() {
  const [name, setName] = useName();
  return (
    <button id="rename" onClick={() => setName('Grace')}>
      {name}
    </button>
  );
}

export const clicks = ['#rename'];
```

```output
mount: Ada
click #rename: Grace
```

| Name | Allowed to call hooks | Linting can check it |
| --- | --- | --- |
| `useThing` | Yes | Yes |
| `getThing` | Technically yes, and it will break | No |
| `Thing` (a component) | Yes | Yes |
| A plain callback | No | Only if named `use...` |

:::tip
If a function calls a hook, name it `use...`. If it does not, do not — a
`useFormatDate` that only formats a string misleads every reader into thinking
it has state.
:::

## Why it works

React does not know what a custom hook is. There is no registration and no
special call path.

When your component renders, React keeps a list of hook calls in the order they
happened. `useState` is "the next slot in that list". A custom hook's
`useState` is just another call, arriving at the same point in the same list,
so it behaves exactly as if you had written it inline.

That single fact explains everything on this page. **Each component gets its own
list**, which is why two components calling the same hook do not share state.
The **order must be identical on every render**, which is why hooks cannot be
called conditionally, including inside a custom hook. And a custom hook is
genuinely just a function, which is why they compose without ceremony.

The `use` prefix carries no runtime meaning at all. It exists so that linting,
and your own reading, can tell which functions take part in that ordered list.

## Common mistakes

- **Expecting shared state.** Each call is independent.
- **Calling a hook conditionally inside a custom hook.** The rule applies
  there too.
- **Naming a plain function `useSomething`.** It suggests state that does not
  exist.
- **Extracting too early.** One use is not duplication. Extract on the second.
- **Returning an array for more than two values.** An object names things;
  `const [a, b, c, d] = useThing()` makes call sites unreadable.

:::keypoints
- A custom hook is a function that calls hooks. Nothing more.
- It shares logic. Each call has its own state.
- Hooks compose, as deep as you like.
- The `use` prefix is for tooling and readers, not for React.
:::

## Practice

<details><summary>Two components use the same hook and one of them shows the wrong value. What is being shared and what is not?</summary>

```react-dom shared.tsx
import { useState } from 'react';

// A module-level variable, outside any hook.
let total = 0;

function useTally() {
  const [mine, setMine] = useState(0);
  function add() {
    // One of these is per-component. The other is not.
    total += 1;
    setMine((n) => n + 1);
  }
  return { mine, total, add };
}

function Tally({ id }: { id: string }) {
  const { mine, total, add } = useTally();
  return (
    <button id={id} onClick={add}>
      {id}: mine {mine}, total {total}
    </button>
  );
}

export default function App() {
  return (
    <div>
      <Tally id="a" />
      <Tally id="b" />
    </div>
  );
}

export const clicks = ['#a', '#a', '#b'];
```

```output
mount: a: mine 0, total 0b: mine 0, total 0
click #a: a: mine 1, total 1b: mine 0, total 0
click #a: a: mine 2, total 2b: mine 0, total 0
click #b: a: mine 2, total 2b: mine 1, total 3
```

`mine` is per-component, as expected. `total` is a module variable, so both
components change the same one.

But look closely at the final line: the two buttons disagree about `total`.
Component `a` shows one number and `b` shows another, even though there is only
one `total`.

That is because `total` is not state. Changing it does not re-render anything.
Each button shows whatever `total` happened to be the last time **that**
component rendered — and clicking `a` only re-renders `a`.

This is the worst of both: shared data that does not trigger updates, so the
screen shows several different stale values at once.

If the value should be shared and visible, it has to be state somewhere both
components read:

```react-dom shared-fixed.tsx
import { useState } from 'react';

function Tally({ id, total, onAdd }: { id: string; total: number; onAdd: () => void }) {
  const [mine, setMine] = useState(0);
  return (
    <button
      id={id}
      onClick={() => {
        setMine((n) => n + 1);
        onAdd();
      }}
    >
      {id}: mine {mine}, total {total}
    </button>
  );
}

export default function App() {
  // Shared state, in the common parent.
  const [total, setTotal] = useState(0);
  const add = () => setTotal((n) => n + 1);
  return (
    <div>
      <Tally id="a" total={total} onAdd={add} />
      <Tally id="b" total={total} onAdd={add} />
    </div>
  );
}

export const clicks = ['#a', '#a', '#b'];
```

```output
mount: a: mine 0, total 0b: mine 0, total 0
click #a: a: mine 1, total 1b: mine 0, total 1
click #a: a: mine 2, total 2b: mine 0, total 2
click #b: a: mine 2, total 3b: mine 1, total 3
```

Now both buttons agree, because the shared value is state in a shared parent
and both are re-rendered when it changes.

</details>
