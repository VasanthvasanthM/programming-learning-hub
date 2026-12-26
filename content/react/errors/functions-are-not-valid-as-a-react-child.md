---
title: "Functions are not valid as a React child"
description: You rendered a function instead of calling it or rendering it as a component. The three shapes this takes, and the one case where a function child is correct.
kind: error
track: react
slug: functions-are-not-valid-as-a-react-child
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: A function ended up in the JSX where React expected content. Usually `{Component}` instead of `<Component />`, or a handler written `{handleClick}` outside a prop. React cannot render a function, because it does not know what to pass it.
related:
  - objects-are-not-valid-as-a-react-child
faq:
  - question: What is the difference between {Thing} and <Thing />?
    answer: The first is the function itself. The second is an element describing a call to it. Only the second renders.
  - question: Why does React not just call the function?
    answer: Because it does not know what arguments to pass, and a component needs its own place in the tree. Calling it blindly would also break hooks.
  - question: Is a function child ever correct?
    answer: Yes, as a render prop — a component that explicitly calls `props.children(value)`. React does not render it; your component does.
  - question: Why did my handler render?
    answer: It was placed in the children position rather than in a prop. `<button>{handleClick}</button>` renders it; `<button onClick={handleClick}>` wires it up.
  - question: Does TypeScript catch this?
    answer: Usually. A function is not a valid `ReactNode`, so most of these need an assertion to compile at all.
---

A function ended up where React expected content.

:::keypoints
- `{Component}` is the function. `<Component />` is an element.
- A handler belongs in a prop, not in the children.
- A missing `()` on a function that returns JSX does it too.
- A function child is correct only when your own component calls it.
:::

## Cause 1: the component itself

```react-dom component-not-element.tsx
function Greeting() {
  return <span>hello</span>;
}

export default function App() {
  // The function, not an element made from it.
  return <div>{Greeting as unknown as string}</div>;
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
error: Functions are not valid as a React child. This may happen if you return Greeting instead of <Greeting /> from render. Or maybe you meant to call this function rather than return it.
  <div>{Greeting}</div>
```

```react-dom element-instead.tsx
function Greeting() {
  return <span>hello</span>;
}

export default function App() {
  // An element: React knows to call Greeting and where to put the result.
  return (
    <div>
      <Greeting />
    </div>
  );
}

export const clicks: string[] = [];
```

```output
mount: hello
```

## Cause 2: a handler in the children

```react-dom handler-as-child.tsx
export default function Button() {
  function handleClick() {
    console.log('clicked');
  }

  // The handler is in the CHILDREN position, not in a prop.
  return <button id="go">{handleClick as unknown as string}</button>;
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
error: Functions are not valid as a React child. This may happen if you return handleClick instead of <handleClick /> from render. Or maybe you meant to call this function rather than return it.
  <button>{handleClick}</button>
```

```react-dom handler-in-prop.tsx
export default function Button() {
  function handleClick() {
    console.log('clicked');
  }

  return (
    <button id="go" onClick={handleClick}>
      press
    </button>
  );
}

export const clicks = ['#go'];
```

```output
mount: press
click #go: press
--- console ---
clicked
```

## The one correct case

A render prop is a function child, and it works because **your** component
calls it rather than React.

```react render-prop.tsx
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';

// children is a FUNCTION, and this component calls it.
function Provide({ children }: { children: (value: number) => ReactNode }) {
  return <div>{children(42)}</div>;
}

console.log(
  renderToStaticMarkup(<Provide>{(value) => <span>got {value}</span>}</Provide>),
);
```

```output
<div><span>got 42</span></div>
```

Note the difference: `children(42)` is a call. React never sees the function —
it only ever sees what the call returned.

| In the JSX | React does | Result |
| --- | --- | --- |
| `{Greeting}` | Tries to render a function | **Error** |
| `<Greeting />` | Calls it as a component | The markup |
| `{Greeting()}` | You call it; React gets the result | Works, but breaks hooks |
| `{children(42)}` | You call it; React gets the result | A render prop |

:::warning
`{Greeting()}` renders, and it is still wrong: `Greeting`'s hooks are added to
the **caller's** hook list. It is the same mistake as the invalid-hook-call
page, without the error.
:::

## How to fix it

1. Find the braces in the failing component and ask what is inside each.
2. If it is a component, write `<Thing />`.
3. If it is a handler, move it into a prop: `onClick={handleClick}`.
4. If it is meant to be called, check the `()` is there — and that calling it
   is really your component's job.

:::tip
In TypeScript most of these cannot compile: a function is not a `ReactNode`.
Every broken example on this page needed an assertion, which is a fair measure
of how much the types prevent.
:::
