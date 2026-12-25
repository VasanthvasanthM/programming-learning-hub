---
title: Context
description: How to pass data to a deep child without threading props through every level, what context costs on every render, and when a prop is still the better answer.
kind: lesson
track: react
block: D · Data and structure
order: 14
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: Context lets a component read a value from an ancestor without the levels in between passing it down. Create it, wrap a subtree in a provider, and read it with `useContext`. Every consumer re-renders when the value changes, so keep the value stable.
faq:
  - question: What problem does context solve?
    answer: Prop drilling — passing a value through components that do not use it, only to reach one that does.
  - question: Does context replace state?
    answer: No. Context moves a value through the tree. The value still has to live in state somewhere, usually in the provider.
  - question: What happens if there is no provider?
    answer: The consumer gets the default value you passed to `createContext`. That is often a silent bug, so make the default throw or be obviously wrong.
  - question: Why does everything re-render when my context changes?
    answer: Every consumer re-renders when the value changes, and an object literal as the value is a new value on every render of the provider.
  - question: Is context slow?
    answer: Not in itself. It becomes slow when the value is a fresh object each render, because every consumer then re-renders every time.
---

Context passes a value down the tree without the components in between
touching it.

:::syntax
```javascript
const ThemeContext = createContext('light');      // 1. create

<ThemeContext value={theme}>...</ThemeContext>    // 2. provide

const theme = useContext(ThemeContext);           // 3. read
```

Three steps, in three different places.
:::

On this page you will learn:

- the problem context exists to solve
- how to create, provide and read one
- what happens with no provider
- why a fresh object as the value is the mistake everyone makes

## The problem

Here is the same value passed down by hand. `Middle` does not use `theme` and
still has to carry it.

```react drilling.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Button({ theme }: { theme: string }) {
  return <button className={`btn btn--${theme}`}>press</button>;
}

// Does not use theme. Only passes it on.
function Middle({ theme }: { theme: string }) {
  return (
    <div className="middle">
      <Button theme={theme} />
    </div>
  );
}

function App({ theme }: { theme: string }) {
  return <Middle theme={theme} />;
}

console.log(renderToStaticMarkup(<App theme="dark" />));
```

```output
<div class="middle"><button class="btn btn--dark">press</button></div>
```

One level is fine. Five levels, and every one of them has a `theme` prop it
never reads.

## With context

```react context.tsx
import { createContext, useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const ThemeContext = createContext('light');

function Button() {
  // Reads from the nearest provider above it.
  const theme = useContext(ThemeContext);
  return <button className={`btn btn--${theme}`}>press</button>;
}

// Knows nothing about theme at all.
function Middle() {
  return (
    <div className="middle">
      <Button />
    </div>
  );
}

function App() {
  return (
    <ThemeContext value="dark">
      <Middle />
    </ThemeContext>
  );
}

console.log(renderToStaticMarkup(<App />));
```

```output
<div class="middle"><button class="btn btn--dark">press</button></div>
```

Same markup. `Middle` has no `theme` prop, and `Button` reads the value
directly.

:::note
In React 19 you render the context itself as the provider:
`<ThemeContext value={...}>`. The older `<ThemeContext.Provider value={...}>`
still works, so both spellings appear in code you will read.
:::

## No provider

A consumer with no provider above it gets the default.

```react default.tsx
import { createContext, useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const ThemeContext = createContext('light');

function Button() {
  const theme = useContext(ThemeContext);
  return <button className={`btn btn--${theme}`}>press</button>;
}

// Wrapped.
console.log(
  renderToStaticMarkup(
    <ThemeContext value="dark">
      <Button />
    </ThemeContext>,
  ),
);

// Not wrapped. No error, just the default.
console.log(renderToStaticMarkup(<Button />));
```

```output
<button class="btn btn--dark">press</button>
<button class="btn btn--light">press</button>
```

No warning, no error. The second button silently got `light`.

That silence is the danger. Make the default something you will notice:

```react guarded.tsx
import { createContext, useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// No sensible default, so the default is "missing".
const UserContext = createContext<{ name: string } | null>(null);

function useUser() {
  const user = useContext(UserContext);
  if (user === null) {
    throw new Error('useUser must be used inside a UserContext provider');
  }
  return user;
}

function Greeting() {
  return <p>hello {useUser().name}</p>;
}

console.log(
  renderToStaticMarkup(
    <UserContext value={{ name: 'Ada' }}>
      <Greeting />
    </UserContext>,
  ),
);

try {
  renderToStaticMarkup(<Greeting />);
} catch (error) {
  console.log('without a provider:', error instanceof Error ? error.message : '?');
}
```

```output
<p>hello Ada</p>
without a provider: useUser must be used inside a UserContext provider
```

A missing provider is now a loud error instead of a wrong theme.

## The re-render cost

Every consumer re-renders when the value changes. An object literal is a new
value on every render of the provider.

```react-dom value-identity.tsx
import { createContext, memo, useContext, useMemo, useState } from 'react';

const renders = { unstable: 0, stable: 0 };

const UnstableContext = createContext({ name: 'Ada' });
const StableContext = createContext({ name: 'Ada' });

// BOTH readers are wrapped in memo, so a parent render alone cannot re-render
// them. Anything that happens below is therefore caused by context.
const UnstableReader = memo(function UnstableReader() {
  useContext(UnstableContext);
  renders.unstable += 1;
  console.log('unstable reader render', renders.unstable);
  return <span>u</span>;
});

const StableReader = memo(function StableReader() {
  useContext(StableContext);
  renders.stable += 1;
  console.log('stable reader render', renders.stable);
  return <span>s</span>;
});

export default function App() {
  const [count, setCount] = useState(0);

  // A brand new object every render.
  const unstable = { name: 'Ada' };

  // The same object, while nothing it depends on changes.
  const stable = useMemo(() => ({ name: 'Ada' }), []);

  return (
    <div>
      <button id="inc" onClick={() => setCount(count + 1)}>
        count {count}
      </button>
      <UnstableContext value={unstable}>
        <UnstableReader />
      </UnstableContext>
      <StableContext value={stable}>
        <StableReader />
      </StableContext>
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0us
click #inc: count 1us
click #inc: count 2us
--- console ---
unstable reader render 1
unstable reader render 2
stable reader render 1
stable reader render 2
unstable reader render 3
unstable reader render 4
unstable reader render 5
unstable reader render 6
```

Both readers are identical and both are wrapped in `memo`. The one given a
fresh object still re-rendered on every click. The one given a memoised object
stopped.

That is worth sitting with: **`memo` did not protect the first reader.** It
compares props, and a context value does not arrive as a prop. The only thing
that stopped the second reader re-rendering was the value itself staying the
same.

:::warning
This is the context performance problem, and it is always the same cause.
`value={{ user, setUser }}` creates a new object every render, so every
consumer in the app re-renders whenever the provider does.
:::

## When not to use it

| Situation | Use |
| --- | --- |
| One or two levels deep | A prop |
| A value almost nothing reads | A prop |
| Theme, locale, current user, auth | Context |
| Something that changes very often | Neither — a store, or state nearer the use |
| Avoiding "too many props" on one component | Composition, usually `children` |

:::tip
Before reaching for context, try passing `children`. A layout that accepts
`children` often removes the drilling without any context at all.
:::

## Why it works

A context is a channel, not a store. `createContext` makes the channel and
`useContext` reads whatever the nearest provider above put into it.

React walks up from the reading component to find that provider, which is why
position in the tree is what matters and the components in between need to know
nothing. It is also why there is a default: a reader with nothing above it has
to get something.

The re-render behaviour follows from how React tracks consumers. When a
provider renders with a new value, React compares it with the previous one
using `===` and, if it differs, marks every consumer of that context for
re-render — all of them, regardless of whether they use the part of the value
that changed.

So `memo` cannot help a consumer. `memo` compares props, and the context value
does not arrive as a prop. The only fix is to keep the value itself stable,
which is why `useMemo` on the provider's value is the standard pattern.

## Common mistakes

- **An object literal as the value.** Every consumer re-renders on every
  provider render. Wrap it in `useMemo`.
- **A default that looks valid.** `createContext('light')` hides a missing
  provider. Default to `null` and throw.
- **Using context for everything.** A prop one level down is simpler and
  faster.
- **One huge context.** Split by how often each part changes; a value nobody
  reads together does not belong together.
- **Expecting `memo` to stop context re-renders.** It cannot see context.

:::keypoints
- Create, provide, read — three steps, three places.
- No provider means the default, silently. Make the default throw.
- Every consumer re-renders when the value changes.
- A fresh object as the value is the entire context performance problem.
:::

## Practice

<details><summary>A context holding a value and its setter re-renders a component that only needs the setter. Fix it.</summary>

```react-dom split-bad.tsx
import { createContext, memo, useContext, useState } from 'react';

const renders = { reader: 0 };

type Store = { name: string; setName: (name: string) => void };
const StoreContext = createContext<Store | null>(null);

// memo, so only context can re-render it. It reads setName and never name.
const Controls = memo(function Controls() {
  const store = useContext(StoreContext);
  renders.reader += 1;
  console.log('controls render', renders.reader);
  return (
    <button id="set" onClick={() => store?.setName('Grace')}>
      set
    </button>
  );
});

export default function App() {
  const [name, setName] = useState('Ada');
  const [other, setOther] = useState(0);
  // A new object every render, holding both halves.
  return (
    <StoreContext value={{ name, setName }}>
      <span>
        {name} {other}{' '}
      </span>
      <button id="tick" onClick={() => setOther((n) => n + 1)}>
        tick
      </button>
      <Controls />
    </StoreContext>
  );
}

export const clicks = ['#tick', '#tick'];
```

```output
mount: Ada 0 tickset
click #tick: Ada 1 tickset
click #tick: Ada 2 tickset
--- console ---
controls render 1
controls render 2
controls render 3
controls render 4
controls render 5
controls render 6
```

Clicking `tick` does not change `name` at all. `Controls` never reads `name`
anyway. And it re-rendered every time, because the value object was new.

Split the context in two: one for the value, one for the setter. A `useState`
setter is the same function on every render, so its context value never
changes.

```react-dom split-good.tsx
import { createContext, memo, useContext, useState } from 'react';

const renders = { reader: 0 };

const NameContext = createContext('Ada');
const SetNameContext = createContext<(name: string) => void>(() => undefined);

const Controls = memo(function Controls() {
  // Reads only the setter, which React keeps stable.
  const setName = useContext(SetNameContext);
  renders.reader += 1;
  console.log('controls render', renders.reader);
  return (
    <button id="set" onClick={() => setName('Grace')}>
      set
    </button>
  );
});

export default function App() {
  const [name, setName] = useState('Ada');
  const [other, setOther] = useState(0);
  return (
    <SetNameContext value={setName}>
      <NameContext value={name}>
        <span>
          {name} {other}{' '}
        </span>
        <button id="tick" onClick={() => setOther((n) => n + 1)}>
          tick
        </button>
        <Controls />
      </NameContext>
    </SetNameContext>
  );
}

export const clicks = ['#tick', '#tick'];
```

```output
mount: Ada 0 tickset
click #tick: Ada 1 tickset
click #tick: Ada 2 tickset
--- console ---
controls render 1
controls render 2
```

`Controls` now stops. Nothing it reads changed, so nothing re-rendered it.

Two contexts is more code than one. It is worth it exactly when the setter has
consumers that do not need the value — which, in a real app, is most of them.

</details>
