---
title: Context vs prop drilling
description: Passing a prop through components that do not use it, against putting it in context. What context does not fix, and the re-render cost nobody mentions.
kind: concept
track: react
slug: context-vs-prop-drilling
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: Prop drilling passes a value through components that do not need it. Context skips the middle and lets any descendant read it directly. Context is not a state manager and does not reduce re-renders — it only removes the plumbing.
related:
  - context
  - lifting-state-up
  - why-components-re-render
faq:
  - question: Is prop drilling bad?
    answer: No. Two or three levels is clearer than context, because the path is visible in the code. It becomes a problem at depth, or when the middle components exist only to pass things on.
  - question: Does context stop re-renders?
    answer: No, and it is often the opposite. Every consumer re-renders when the value changes, and a new object as the value re-renders them all on every render of the provider.
  - question: Is context a state manager?
    answer: No. It is a way to pass a value down without props. The state still lives in a component, with useState or useReducer.
  - question: Why does my whole app re-render?
    answer: Because the provider was given a fresh object literal as its value. A new object is a new value, so every consumer is told it changed.
  - question: How many contexts should I have?
    answer: One per thing that changes at its own pace. Splitting a fast-changing value out of a slow-changing one is the usual fix for a context that re-renders too much.
---

The same value reaching the same component, two ways.

```react drilling.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Deep({ theme }: { theme: string }) {
  return <span>theme is {theme}</span>;
}

// This component does not use theme. It only passes it on.
function Middle({ theme }: { theme: string }) {
  return <Deep theme={theme} />;
}

// Nor does this one.
function Layout({ theme }: { theme: string }) {
  return <Middle theme={theme} />;
}

console.log(renderToStaticMarkup(<Layout theme="dark" />));
```

```output
<span>theme is dark</span>
```

Three components, one of which needs the value. The other two exist in the
chain and have to mention `theme` anyway, in their props, their types, and
every call site.

```react with-context.tsx
import { createContext, useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const ThemeContext = createContext('light');

function Deep() {
  // Reads it directly, from wherever the nearest provider is.
  const theme = useContext(ThemeContext);
  return <span>theme is {theme}</span>;
}

// Neither of these mentions theme at all now.
function Middle() {
  return <Deep />;
}

function Layout() {
  return <Middle />;
}

console.log(
  renderToStaticMarkup(
    <ThemeContext.Provider value="dark">
      <Layout />
    </ThemeContext.Provider>,
  ),
);
```

```output
<span>theme is dark</span>
```

Same markup. The middle two components no longer know the value exists.

**The short version**

| | Prop drilling | Context |
| --- | --- | --- |
| Middle components | Must pass it on | Know nothing about it |
| Where the value comes from | **Visible in the code** | Found at runtime |
| Re-renders | The ones that got new props | **Every consumer** |
| Good for | Two or three levels | Deep trees, many readers |
| Testing a component alone | Pass a prop | Wrap it in a provider |

:::tip
Context removes plumbing. It does not store state, reduce renders, or make
anything faster. Expect exactly one benefit from it.
:::

## What context costs

Every component reading a context re-renders when its value changes — whether
or not it uses the part that changed.

```react-dom every-consumer.tsx
import { createContext, useContext, useState } from 'react';

const AppContext = createContext({ theme: 'light', user: 'nobody' });

function ThemeReader() {
  const { theme } = useContext(AppContext);
  console.log('ThemeReader rendered, theme =', theme);
  return <span> theme {theme} </span>;
}

function UserReader() {
  const { user } = useContext(AppContext);
  console.log('UserReader rendered, user =', user);
  return <span> user {user} </span>;
}

export default function App() {
  const [theme, setTheme] = useState('light');

  // One value holding two unrelated things.
  const value = { theme, user: 'ada' };

  return (
    <AppContext.Provider value={value}>
      <button id="go" onClick={() => setTheme('dark')}>
        change the theme
      </button>
      <ThemeReader />
      <UserReader />
    </AppContext.Provider>
  );
}

export const clicks = ['#go'];
export const strictMode = false;
```

```output
mount: change the theme theme light  user ada
click #go: change the theme theme dark  user ada
--- console ---
ThemeReader rendered, theme = light
UserReader rendered, user = ada
ThemeReader rendered, theme = dark
UserReader rendered, user = ada
```

`UserReader` re-rendered and `user` never changed. It reads the same context,
so it is told whenever anything in it moves.

## Splitting fixes it

Two contexts, each changing at its own pace, plus `memo` so the unchanged one
can actually skip.

```react-dom split.tsx
import { createContext, memo, useContext, useState } from 'react';

const ThemeContext = createContext('light');
const UserContext = createContext('nobody');

const ThemeReader = memo(function ThemeReader() {
  const theme = useContext(ThemeContext);
  console.log('ThemeReader rendered, theme =', theme);
  return <span> theme {theme} </span>;
});

const UserReader = memo(function UserReader() {
  const user = useContext(UserContext);
  console.log('UserReader rendered, user =', user);
  return <span> user {user} </span>;
});

export default function App() {
  const [theme, setTheme] = useState('light');

  return (
    <ThemeContext.Provider value={theme}>
      <UserContext.Provider value="ada">
        <button id="go" onClick={() => setTheme('dark')}>
          change the theme
        </button>
        <ThemeReader />
        <UserReader />
      </UserContext.Provider>
    </ThemeContext.Provider>
  );
}

export const clicks = ['#go'];
export const strictMode = false;
```

```output
mount: change the theme theme light  user ada
click #go: change the theme theme dark  user ada
--- console ---
ThemeReader rendered, theme = light
UserReader rendered, user = ada
ThemeReader rendered, theme = dark
```

`UserReader` rendered once and then stopped. Two things changed to make that
true: the contexts are separate, and the values are strings rather than a fresh
object each render.

:::warning
`value={{ theme, user }}` builds a new object on every render of the provider,
so every consumer re-renders every time — even when both fields are unchanged.
This is the single most common context performance bug.
:::

## Context is not state

A provider has to get its value from somewhere, and that somewhere is still a
component holding state.

```text
useState / useReducer   ->  holds the value
Context.Provider        ->  carries it down
useContext              ->  reads it
```

Which is why "move it to context" is never the answer to "where should this
state live". The state still lives in a component; context only changes who has
to pass it.

## Choosing

| Your situation | Use |
| --- | --- |
| One or two levels deep | Props |
| The middle components use the value too | Props |
| Deep tree, many unrelated readers | Context |
| Theme, locale, the signed-in user | Context |
| A value that changes many times a second | Neither — keep it local |
| Server data used all over the app | A data library, not raw context |

:::note
There is a middle option people forget: pass the component instead of the
value. A `children` prop or a slot lets the parent build the subtree with the
value already in it, so nothing has to be drilled and no context is needed.
:::

:::keypoints
- Prop drilling is explicit and fine at two or three levels.
- Context removes the plumbing and nothing else.
- Every consumer re-renders when the context value changes.
- A fresh object as the provider value re-renders all of them, always.
- The state still lives in a component — context is not a store.
:::
