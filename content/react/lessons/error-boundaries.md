---
title: Error boundaries
description: What happens when a component throws, why the whole tree disappears, and how a boundary catches it. Including the four things a boundary cannot catch.
kind: lesson
track: react
block: D · Data and structure
order: 23
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: An uncaught error during rendering removes the entire tree. An error boundary is a class component with `getDerivedStateFromError` that catches errors from its children and renders a fallback instead. It cannot catch errors in event handlers, async code, or itself.
faq:
  - question: Why does one broken component blank the whole page?
    answer: React cannot know which part of a half-rendered tree is safe, so it unmounts everything rather than leave something inconsistent on screen.
  - question: Why must a boundary be a class?
    answer: There is no hook equivalent yet. `getDerivedStateFromError` and `componentDidCatch` are class-only, so this is the one place classes are still required.
  - question: What can a boundary not catch?
    answer: Errors in event handlers, in asynchronous code such as a promise callback, in server rendering, and errors thrown by the boundary itself.
  - question: Where should I put them?
    answer: Around independent regions — a sidebar, a widget, a route. One at the root means any error still blanks everything below it.
  - question: How do I catch an error in a handler?
    answer: With an ordinary try/catch. Handlers run outside rendering, so a boundary never sees them.
---

If a component throws while rendering, React unmounts the **whole tree**.

Not just that component. Everything.

:::syntax
```javascript
class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) return <p>something went wrong</p>;
    return this.props.children;
  }
}
```

A class, because there is still no hook for this.
:::

On this page you will learn:

- what an uncaught render error actually does
- how to write a boundary
- the four things it cannot catch
- where to put them

## Without a boundary

```react-dom unprotected.tsx
// Annotated "never" because it only throws. Without that annotation
// TypeScript infers void, which is not a valid JSX element type.
function Broken(): never {
  throw new Error('component failed');
}

export default function App() {
  return (
    <div>
      <span>header </span>
      <Broken />
      <span> footer</span>
    </div>
  );
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
warn: An error occurred in the <Broken> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

The header and footer were perfectly fine and they are gone too. Nothing is
left.

## With a boundary

```react-dom protected.tsx
import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  // Called when a child throws. Return the new state.
  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  // Called with the same error, for logging.
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.log('caught:', error.message);
    console.log('has a component stack:', typeof info.componentStack === 'string');
  }

  render() {
    if (this.state.error) return <span>something went wrong</span>;
    return this.props.children;
  }
}

// Annotated "never" because it only throws. Without that annotation
// TypeScript infers void, which is not a valid JSX element type.
function Broken(): never {
  throw new Error('component failed');
}

export default function App() {
  return (
    <div>
      <span>header </span>
      <Boundary>
        <Broken />
      </Boundary>
      <span> footer</span>
    </div>
  );
}

export const clicks: string[] = [];
```

```output
mount: header something went wrong footer
--- console ---
error: Error: component failed

The above error occurred in the <Broken> component.

React will try to recreate this component tree from scratch using the error boundary you provided, Boundary.

caught: component failed
has a component stack: true
```

The header and footer survived. Only the part inside the boundary was replaced.

:::note
Two methods, two jobs. `getDerivedStateFromError` decides what to render.
`componentDidCatch` is where you log, because it also receives the component
stack.
:::

## What it cannot catch

This is the half people miss.

```react-dom handler-error.tsx
import { Component } from 'react';
import type { ReactNode } from 'react';

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) return <span>caught by the boundary</span>;
    return this.props.children;
  }
}

function Button() {
  return (
    <button
      id="boom"
      onClick={() => {
        // Thrown in a handler, which is not during rendering.
        throw new Error('handler failed');
      }}
    >
      press
    </button>
  );
}

export default function App() {
  return (
    <Boundary>
      <Button />
    </Boundary>
  );
}

export const clicks = ['#boom'];
```

```output
mount: press
click #boom: press
```

The button is still there. The boundary never saw it, because the handler ran
after rendering had finished.

| Error in | Caught by a boundary |
| --- | --- |
| Rendering a child | Yes |
| A child's effect | Yes |
| A child's constructor | Yes |
| An event handler | **No** — use try/catch |
| A promise or `setTimeout` callback | **No** — use catch, or set error state |
| Server rendering | **No** — handle it on the server |
| The boundary's own render | **No** — it cannot catch itself |

Handle a handler with ordinary JavaScript:

```react-dom handler-caught.tsx
import { useState } from 'react';

export default function Button() {
  const [error, setError] = useState<string | null>(null);

  function handle() {
    try {
      throw new Error('handler failed');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'unknown');
    }
  }

  if (error) return <span>handled: {error}</span>;

  return (
    <button id="boom" onClick={handle}>
      press
    </button>
  );
}

export const clicks = ['#boom'];
```

```output
mount: press
click #boom: handled: handler failed
```

## Where to put them

| Placement | Effect |
| --- | --- |
| One at the root | Any error still blanks the whole app |
| Around each route | A broken page does not take the shell with it |
| Around each independent widget | A broken chart leaves the rest usable |
| Around every component | Noise, and fallbacks nobody designed |

:::tip
Put a boundary wherever you could write a sensible fallback. If the honest
fallback is "the whole app is broken", that boundary belongs at the root and
nowhere else.
:::

## Why it works

React builds a tree and commits it in one go. If rendering throws part way
through, there is no complete tree to commit.

It could leave the previously committed tree on screen, but that tree may now
be inconsistent with the state that caused the error — showing stale data as
though it were current. React chooses the safer option: unmount everything and
let you decide what to show.

A boundary is how you decide. `getDerivedStateFromError` turns the error into
state, and the next render takes the fallback branch instead of the children.
The subtree is replaced; everything outside it never knew.

The limits all follow from "during rendering". An event handler runs after the
commit, on an ordinary DOM event, with no render in progress to fail. A promise
callback is the same. React has no way to associate either with a position in
the tree, which is precisely what a boundary needs in order to know what to
replace.

And a class is still required because `getDerivedStateFromError` has no hook
equivalent. It is the one remaining reason to write one.

## Common mistakes

- **Expecting a handler error to be caught.** Use try/catch.
- **One boundary at the root.** Any error still blanks everything.
- **Throwing inside the boundary's own render.** It cannot catch itself; the
  error goes to the next boundary up.
- **A fallback with no way out.** Give the user a retry, or a link away.
- **Swallowing the error silently.** Log it in `componentDidCatch`, or you will
  never know it happened.

:::keypoints
- An uncaught render error unmounts the whole tree.
- A boundary is a class with `getDerivedStateFromError`.
- It cannot catch handlers, async code, server rendering, or itself.
- Place them where a sensible fallback exists.
:::

## Practice

<details><summary>An effect throws. Does the boundary catch it?</summary>

```react-dom effect-error.tsx
import { Component, useEffect } from 'react';
import type { ReactNode } from 'react';

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) return <span>caught: {this.state.error.message}</span>;
    return this.props.children;
  }
}

function Loader() {
  useEffect(() => {
    // Thrown synchronously inside the effect.
    throw new Error('effect failed');
  }, []);
  return <span>loading</span>;
}

export default function App() {
  return (
    <Boundary>
      <Loader />
    </Boundary>
  );
}

export const steps = [{ wait: 30 }];
```

```output
mount: caught: effect failed
after waiting 30ms: caught: effect failed
--- console ---
error: Error: effect failed

The above error occurred in the <Loader> component.

React will try to recreate this component tree from scratch using the error boundary you provided, Boundary.

error: Error: effect failed

The above error occurred in the <Loader> component.

React will try to recreate this component tree from scratch using the error boundary you provided, Boundary.
```

Yes. An effect is part of React's own work, so a throw inside one is reported
to the nearest boundary exactly like a render error.

Now the version that is **not** caught:

```react-dom async-error.tsx
import { Component, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) return <span>caught: {this.state.error.message}</span>;
    return this.props.children;
  }
}

function Loader() {
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    // Thrown LATER, inside a promise callback.
    Promise.resolve().then(() => {
      try {
        throw new Error('async failed');
      } catch (caught) {
        // Nothing else will catch this, so turn it into state.
        setStatus(caught instanceof Error ? 'handled: ' + caught.message : 'unknown');
      }
    });
  }, []);

  return <span>{status}</span>;
}

export default function App() {
  return (
    <Boundary>
      <Loader />
    </Boundary>
  );
}

export const steps = [{ wait: 30 }];
```

```output
mount: loading
after waiting 30ms: handled: async failed
```

The boundary is not involved at all. The promise callback runs long after the
effect returned, so the only thing that can catch it is the `catch` written
inside it — and turning the result into state is how it reaches the screen.

That is the general rule: **if React did not call it, React cannot catch it.**

</details>
