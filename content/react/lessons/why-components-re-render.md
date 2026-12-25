---
title: Why components re-render
description: What actually causes a re-render, why a child re-renders when its props did not change, and how to count renders before reaching for memo.
kind: lesson
track: react
block: E · Performance
order: 21
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: A component re-renders when its own state changes, or when its parent re-renders. Props have nothing to do with it by default — a child with identical props still re-renders when the parent does. Count renders before optimising, because most are free.
faq:
  - question: What causes a re-render?
    answer: Your own state changing, a context you read changing, or your parent re-rendering. That last one happens whether or not your props changed.
  - question: Does React skip a child whose props are the same?
    answer: No, not by default. It re-renders every child of a re-rendered parent. `memo` is what makes it compare props first.
  - question: Is a re-render the same as a DOM update?
    answer: No. A re-render means your function ran again. If the result is the same, React changes nothing in the DOM.
  - question: Should I wrap everything in memo?
    answer: No. `memo` adds a props comparison on every render. If the component is cheap, you have added work to save nothing.
  - question: Why does memo not work on my component?
    answer: Usually a prop that is a new object, array or function each render. Those are never equal, so the comparison always fails.
---

A component re-renders for one of three reasons:

- its own state changed
- a context it reads changed
- **its parent re-rendered**

That third one is the surprise. It happens whether or not the child's props
changed.

On this page you will learn:

- how to count renders, so you are measuring rather than guessing
- why an unchanged child still re-renders
- what `memo` does, and the prop that defeats it
- why most re-renders are not worth fixing

:::note
A re-render means **your function ran again**. It does not mean the page was
rebuilt. If your function returns the same description as last time, React
touches nothing in the DOM.
:::

## Counting renders

Guessing is useless here. Count.

```react-dom count.tsx
import { useState } from 'react';

// Module-level counters, so they survive every render.
const renders = { parent: 0, child: 0 };

function Child({ label }: { label: string }) {
  renders.child += 1;
  console.log('child render', renders.child, 'label', label);
  return <span>{label}</span>;
}

export default function Parent() {
  const [count, setCount] = useState(0);
  renders.parent += 1;
  console.log('parent render', renders.parent);

  return (
    <div>
      <button id="inc" onClick={() => setCount(count + 1)}>
        count {count}
      </button>
      {/* This prop never changes. */}
      <Child label="fixed" />
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0fixed
click #inc: count 1fixed
click #inc: count 2fixed
--- console ---
parent render 1
parent render 2
child render 1 label fixed
child render 2 label fixed
parent render 3
parent render 4
child render 3 label fixed
child render 4 label fixed
parent render 5
parent render 6
child render 5 label fixed
child render 6 label fixed
```

Read the console. `label` is the string `"fixed"` every single time, and the
child rendered on every click anyway.

That is the default. React does not compare props before re-rendering a child.

:::warning
The counts are doubled here because the harness runs in StrictMode, which
renders everything twice in development. The pattern is what matters — parent
and child always move together.
:::

## memo

`memo` wraps a component so React compares its props first, and skips the
render if they are all equal.

```react-dom memo.tsx
import { memo, useState } from 'react';

const renders = { plain: 0, memoised: 0 };

function PlainChild({ label }: { label: string }) {
  renders.plain += 1;
  console.log('plain child render', renders.plain);
  return <span>{label}</span>;
}

const MemoChild = memo(function MemoChild({ label }: { label: string }) {
  renders.memoised += 1;
  console.log('memo child render', renders.memoised);
  return <span>{label}</span>;
});

export default function Parent() {
  const [count, setCount] = useState(0);
  return (
    <div>
      <button id="inc" onClick={() => setCount(count + 1)}>
        count {count}
      </button>
      <PlainChild label="fixed" />
      <MemoChild label="fixed" />
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0fixedfixed
click #inc: count 1fixedfixed
click #inc: count 2fixedfixed
--- console ---
plain child render 1
plain child render 2
memo child render 1
memo child render 2
plain child render 3
plain child render 4
plain child render 5
plain child render 6
```

The plain child rendered on every click. The memoised one rendered once and
then stopped.

## The prop that defeats memo

`memo` compares with `===`. A new object or function each render is never equal to the last one.

```react-dom defeated.tsx
import { memo, useState } from 'react';

const renders = { withObject: 0, withString: 0 };

const WithObject = memo(function WithObject({ style }: { style: { margin: number } }) {
  renders.withObject += 1;
  console.log('object-prop child render', renders.withObject);
  return <span>margin {style.margin}</span>;
});

const WithString = memo(function WithString({ label }: { label: string }) {
  renders.withString += 1;
  console.log('string-prop child render', renders.withString);
  return <span>{label}</span>;
});

export default function Parent() {
  const [count, setCount] = useState(0);
  return (
    <div>
      <button id="inc" onClick={() => setCount(count + 1)}>
        count {count}
      </button>
      {/* A brand new object on every render. */}
      <WithObject style={{ margin: 0 }} />
      <WithString label="fixed" />
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0margin 0fixed
click #inc: count 1margin 0fixed
click #inc: count 2margin 0fixed
--- console ---
object-prop child render 1
object-prop child render 2
string-prop child render 1
string-prop child render 2
object-prop child render 3
object-prop child render 4
object-prop child render 5
object-prop child render 6
```

Both children are wrapped in `memo`. Only one of them actually skipped.

`{ margin: 0 }` is a fresh object each render, so the comparison fails every
time and `memo` does nothing but add work.

| Prop value | Equal next render | memo helps |
| --- | --- | --- |
| A string, number or boolean | Yes, if the value is the same | Yes |
| An object or array literal | No, it is a new one | No |
| An inline arrow function | No, it is a new one | No |
| A value from `useMemo` | Yes, while its deps are unchanged | Yes |
| A function from `useCallback` | Yes, while its deps are unchanged | Yes |
| A `useState` setter | Yes, React keeps it stable | Yes |

:::tip
If `memo` seems to do nothing, print the props and look for an object, an
array or a function. That is almost always the reason.
:::

## Why it works

React's job is to find the smallest set of DOM changes. It does that by
rendering and comparing descriptions.

Calling your component is cheap, so React does it freely. Comparing props is
*not* free — it is work on every render, and for a component that returns three
elements the comparison can cost more than the render it avoids.

So the default is "render the child and compare the result". That is correct
and fast for almost everything. `memo` changes the deal: compare the props
first, and skip the render if they match. You are trading a guaranteed small
cost for an occasional large saving, which only pays when the render is
genuinely expensive and the props genuinely stay the same.

That is also why a new object defeats it. `memo` uses `===`, and two objects
with identical contents are different objects. You have now paid for the
comparison and still done the render.

## Common mistakes

- **Wrapping everything in `memo`.** You pay for a comparison everywhere and
  save almost nothing.
- **Memoising a component whose props are fresh objects.** The comparison can
  never succeed.
- **Optimising before counting.** Add a counter and find out.
- **Assuming a re-render means a DOM write.** It usually does not.
- **Reaching for `memo` when the real fix is structure.** Moving state down, or
  passing `children` through, often removes the re-render entirely.

:::keypoints
- State, context, or a parent render causes a re-render. Props do not.
- A child re-renders with its parent, identical props or not.
- `memo` compares props and may skip. It costs a comparison every render.
- Any object, array or inline function prop makes `memo` useless.
:::

## Practice

<details><summary>Two ways to stop a slow child re-rendering. One needs no memo at all. Which is better?</summary>

```react-dom structure.tsx
import { memo, useState } from 'react';

const renders = { slow: 0 };

// Pretend this one is expensive.
const Slow = memo(function Slow() {
  renders.slow += 1;
  console.log('slow render', renders.slow);
  return <span>slow</span>;
});

// The counter state lives in its own component, so only it re-renders.
function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button id="inc" onClick={() => setCount(count + 1)}>
      count {count}
    </button>
  );
}

export default function Parent() {
  return (
    <div>
      <Counter />
      <Slow />
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0slow
click #inc: count 1slow
click #inc: count 2slow
--- console ---
slow render 1
slow render 2
```

`Slow` rendered once and never again — and the `memo` is not what did it.

`Parent` has no state now, so `Parent` never re-renders. Only `Counter` does,
and `Slow` is not inside `Counter`.

Remove the `memo` and nothing changes:

```react-dom structure-no-memo.tsx
import { useState } from 'react';

const renders = { slow: 0 };

// No memo at all.
function Slow() {
  renders.slow += 1;
  console.log('slow render', renders.slow);
  return <span>slow</span>;
}

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button id="inc" onClick={() => setCount(count + 1)}>
      count {count}
    </button>
  );
}

export default function Parent() {
  return (
    <div>
      <Counter />
      <Slow />
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0slow
click #inc: count 1slow
click #inc: count 2slow
--- console ---
slow render 1
slow render 2
```

Identical counts.

**Moving state down is the better fix.** It needs no comparison on any render,
it cannot be defeated by a prop shape, and there is nothing to maintain. Reach
for `memo` when you cannot change the structure.

</details>
