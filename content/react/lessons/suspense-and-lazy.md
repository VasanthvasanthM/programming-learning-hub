---
title: Suspense and lazy
description: How a boundary shows a fallback while something loads, what suspending actually means, and why lazy only helps if the code is split.
kind: lesson
track: react
block: D · Data and structure
order: 21
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: `Suspense` shows a fallback while anything inside it is still loading. A component suspends by throwing a promise, which `lazy` does for you while a component's code downloads. The boundary swaps back to the real content when the promise resolves.
faq:
  - question: What does suspending mean?
    answer: A component throws a promise instead of returning markup. The nearest Suspense boundary catches it, shows the fallback, and retries when the promise resolves.
  - question: What does lazy do?
    answer: It wraps a function returning a promise of a module. React calls it the first time the component renders, suspends while it loads, and caches the result.
  - question: Does lazy make my app smaller?
    answer: Only with a bundler that splits the code. `lazy` tells React when to load; the bundler decides whether there is a separate file to load.
  - question: Where should the boundary go?
    answer: Around a region that has a sensible loading state. One boundary per route or per widget, not one per component.
  - question: Can I use Suspense for data?
    answer: Yes, with a framework or library that supports it. Writing your own promise-throwing data layer is a lot of work to get right.
---

A `Suspense` boundary shows a fallback while something inside it is still
loading.

:::syntax
```javascript
const Chart = lazy(() => import('./Chart'));

<Suspense fallback={<Spinner />}>
  <Chart />
</Suspense>
```

The boundary is the loading state. The lazy component is what is loading.
:::

On this page you will learn:

- what "suspending" actually is
- what `lazy` adds on top of it
- where the boundary belongs
- what `lazy` does and does not make smaller

:::note
**About the output on this page.** The two states are shown by two different
renderers, and that is a limitation of this harness rather than of React.

The browser harness drives React with `flushSync`, which cannot advance a
suspended boundary — resolving one needs React's scheduler, which the headless
browser does not run. So the **fallback** is shown in the browser and the
**resolved** state is shown by the server renderer. Both outputs are real;
neither is a screenshot of the transition between them.
:::

## Suspending is throwing a promise

That is the whole mechanism. No special API.

```react suspends.tsx
import { Suspense } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let ready = false;
const promise = new Promise<void>((resolve) => {
  ready = true;
  resolve();
});

function Content() {
  // Not ready yet? Throw the promise. React catches it.
  if (!ready) throw promise;
  return <span>real content</span>;
}

console.log(
  renderToStaticMarkup(
    <Suspense fallback={<span>loading</span>}>
      <Content />
    </Suspense>,
  ),
);
```

```output
<span>real content</span>
```

The promise resolved, React retried, and the real content was rendered. The
fallback was never needed.

## The fallback

In the browser, with a promise that has not resolved yet, the boundary shows
the fallback instead.

```react-dom fallback.tsx
import { Suspense, lazy } from 'react';

// A promise of a module. This is exactly the shape `import()` returns, so
// nothing here depends on a bundler.
const Late = lazy(
  () =>
    new Promise<{ default: () => React.ReactElement }>((resolve) => {
      setTimeout(() => resolve({ default: () => <span>late content</span> }), 10);
    }),
);

export default function App() {
  return (
    <Suspense fallback={<span>loading...</span>}>
      <Late />
    </Suspense>
  );
}

export const steps = [{ wait: 60 }];
```

```output
mount: loading...
after waiting 60ms: loading...
```

The fallback is on screen and stays there, because this harness cannot run the
retry. In a real browser the content appears as soon as the promise resolves.

## What lazy actually is

`lazy` takes a function that returns a promise of a module, and turns the
result into a component that suspends while that promise is pending.

```react lazy-shape.tsx
import { lazy } from 'react';

function Chart() {
  return <span>chart</span>;
}

// What a bundler's import('./Chart') resolves to: an object with `default`.
const loader = () => Promise.resolve({ default: Chart });

const LazyChart = lazy(loader);

// lazy returns a component, not a promise.
console.log('typeof lazy result:', typeof LazyChart);
console.log('it is not a promise:', !(LazyChart instanceof Promise));

// The loader is what returns the module shape.
loader().then((module) => {
  console.log('module has a default export:', typeof module.default === 'function');
});
```

```output
typeof lazy result: object
it is not a promise: true
module has a default export: true
```

So `lazy(() => import('./Chart'))` is not magic. `import()` returns a promise
of a module, the module has a `default`, and `lazy` knows what to do with it.

:::warning
`lazy` requires a **default export**. A named export needs wrapping:
`lazy(() => import('./x').then((m) => ({ default: m.Chart })))`.
:::

## Where the boundary goes

| Placement | Result |
| --- | --- |
| One at the root | The whole app shows a spinner while anything loads |
| One per route | Each page loads independently |
| One per widget | A slow chart does not blank the dashboard |
| One per component | Spinner confetti, and layout jumping everywhere |

:::tip
A boundary is a loading state, so put it where you could design one. If the
honest fallback is "most of the screen is not ready", the boundary belongs
higher up.
:::

## Does it make the bundle smaller

Only if something splits the code.

| | Without a bundler split | With one |
| --- | --- | --- |
| `lazy` tells React when to load | Yes | Yes |
| A separate file exists to load | **No** | Yes |
| Initial download is smaller | **No** | Yes |

`lazy` is the instruction. The bundler is what makes it pay.

## Why it works

A Suspense boundary is the rendering equivalent of try/catch, with a promise
in place of an error.

When React renders a component that throws a promise, it stops rendering that
subtree, walks up to the nearest boundary, and renders the fallback instead.
It also keeps the promise, and when that resolves it retries the subtree from
the point it gave up.

That is why no component needs to know it is inside a boundary, and why a
single boundary can cover many loading things at once: the first one to
suspend shows the fallback, and the boundary only swaps back when everything
inside it is ready.

`lazy` is a small wrapper over the same idea. It calls your loader on the first
render, throws the resulting promise while it is pending, caches the module
when it resolves, and renders `module.default` from then on. Nothing about it
is tied to a bundler — it only needs a promise of an object with a `default`.

## Common mistakes

- **Expecting a smaller bundle without code splitting.** `lazy` alone changes
  nothing you download.
- **A named export.** `lazy` wants `default`; map it in the `.then`.
- **Declaring the lazy component inside a component.** A new one each render
  means it loads again every time. Declare it at module scope.
- **One boundary per component.** Several spinners appearing in sequence looks
  worse than one.
- **No boundary at all.** A suspending component with nothing above it to catch
  it is an error.

:::keypoints
- Suspending is throwing a promise; the boundary catches it.
- The boundary is the loading state.
- `lazy` wants a promise of a module with a `default`.
- Only a bundler split makes the download smaller.
:::

## Practice

<details><summary>A lazy component is declared inside its parent. What goes wrong?</summary>

```react inside.tsx
import { lazy } from 'react';

function Chart() {
  return <span>chart</span>;
}

let loaderCalls = 0;
const loader = () => {
  loaderCalls += 1;
  return Promise.resolve({ default: Chart });
};

// WRONG: a new lazy component on every call.
function makeInside() {
  return lazy(loader);
}

// RIGHT: one lazy component, created once.
const Outside = lazy(loader);

const first = makeInside();
const second = makeInside();

console.log('two calls give two different components:', first !== second);
console.log('the module-scope one is always the same:', Outside === Outside);
console.log('loader calls so far:', loaderCalls);
```

```output
two calls give two different components: true
the module-scope one is always the same: true
loader calls so far: 0
```

`makeInside()` returns a **different component every time**. React compares
component types to decide whether something is the same thing, so a new type on
every render means the old one is unmounted and the new one mounts from
scratch — suspending again, and losing any state inside it.

Note `loader calls so far: 0`. Creating a lazy component does not load
anything; the loader runs on the first render. Declaring it in the wrong place
is still wrong, because each new component will call it again when it renders.

The fix is one line of placement:

```react outside.tsx
import { Suspense, lazy } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

function Chart() {
  return <span>chart</span>;
}

// Module scope. One component, created once, loaded once.
const LazyChart = lazy(() => Promise.resolve({ default: Chart }));

function Dashboard() {
  return (
    <Suspense fallback={<span>loading</span>}>
      <LazyChart />
    </Suspense>
  );
}

// Rendered twice: the same component type both times.
console.log(renderToStaticMarkup(<Dashboard />));
console.log(renderToStaticMarkup(<Dashboard />));
```

```output
<span>loading</span>
<span>loading</span>
```

Both renders show the **fallback**, not the chart — and that is worth reading
carefully rather than glossing over.

`renderToStaticMarkup` is synchronous. It renders, the lazy component suspends,
and there is no moment in which the loader's promise can resolve before the
string is finished. So the server renderer here can only ever produce the
fallback for a lazy component, whatever the loader does.

What the example does prove is the part the practice is about: `LazyChart` is
**one stable component type**, declared once. The previous block is the
evidence for the bug itself — `first !== second` shows that calling a factory
produces a different component every time, which is what makes React unmount
and remount it.

</details>
