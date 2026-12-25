---
title: useMemo and useCallback
description: Both keep a value stable between renders. What each one is for, how to prove it is working, and why most uses of them cost more than they save.
kind: lesson
track: react
block: E · Performance
order: 19
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: `useMemo` remembers a computed value, `useCallback` remembers a function. Both exist to keep an identity stable so a memoised child can skip rendering. Neither makes anything faster on its own, and both cost work on every render.
faq:
  - question: What is the difference between useMemo and useCallback?
    answer: `useMemo` remembers the result of calling a function. `useCallback` remembers the function itself. `useCallback(fn, d)` is `useMemo(() => fn, d)`.
  - question: Does useMemo make my app faster?
    answer: Not by itself. It avoids recomputing a value and adds a dependency check on every render. It only wins when the computation is genuinely expensive.
  - question: When do I actually need useCallback?
    answer: When the function is passed to a memoised child, or used as an effect dependency. Otherwise a fresh function each render costs nothing.
  - question: Should I memoise everything just in case?
    answer: No. Each one adds code, a dependency array to keep correct, and a comparison on every render. Wrong dependencies are a real bug source.
  - question: How do I know whether it worked?
    answer: Count. Print a counter in the expensive function or in the child, click something unrelated, and see whether the count moves.
---

Both hooks do the same job: keep something the same between renders.

- `useMemo` remembers a **value** you computed
- `useCallback` remembers a **function** you created

:::syntax
```javascript
const total = useMemo(() => expensive(items), [items]);
const onSave = useCallback(() => save(id), [id]);
```

Each returns the previous result while its dependencies are unchanged.
:::

On this page you will learn:

- what each hook actually prevents
- how to prove one is working
- why `useCallback` is usually pointless without `memo`
- when both are a net loss

## useMemo skips the work

```react-dom memo-value.tsx
import { useMemo, useState } from 'react';

const counts = { plain: 0, memoised: 0 };

function slowTotal(items: number[], label: 'plain' | 'memoised'): number {
  counts[label] += 1;
  console.log(label, 'computed', counts[label]);
  return items.reduce((sum, n) => sum + n, 0);
}

export default function Cart() {
  const [other, setOther] = useState(0);
  // The list never changes.
  const items = useMemo(() => [1, 2, 3], []);

  // Recomputed on every render.
  const plain = slowTotal(items, 'plain');

  // Recomputed only when `items` changes, which is never.
  const memoised = useMemo(() => slowTotal(items, 'memoised'), [items]);

  return (
    <div>
      <button id="inc" onClick={() => setOther(other + 1)}>
        other {other}
      </button>
      <span>
        {' '}
        {plain} / {memoised}
      </span>
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: other 0 6 / 6
click #inc: other 1 6 / 6
click #inc: other 2 6 / 6
--- console ---
plain computed 1
memoised computed 1
memoised computed 2
plain computed 2
plain computed 3
plain computed 4
plain computed 5
plain computed 6
```

Clicking a button unrelated to the list recomputed the plain total every time:
it reaches 6. The memoised one stops at 2 and never moves again.

:::note
Counts appear twice per render because the harness uses StrictMode. Compare
the two labels with each other, not with the number of clicks.
:::

## useCallback keeps a function stable

A function written in the body is a new function on every render.

```react-dom callback.tsx
import { memo, useCallback, useState } from 'react';

const renders = { withInline: 0, withStable: 0 };

const WithInline = memo(function WithInline({ onSave }: { onSave: () => void }) {
  renders.withInline += 1;
  console.log('inline-prop child render', renders.withInline);
  return <span onClick={onSave}>inline</span>;
});

const WithStable = memo(function WithStable({ onSave }: { onSave: () => void }) {
  renders.withStable += 1;
  console.log('stable-prop child render', renders.withStable);
  return <span onClick={onSave}>stable</span>;
});

export default function Parent() {
  const [count, setCount] = useState(0);

  // New function every render.
  const inline = () => console.log('saved');

  // The same function, while its dependencies hold.
  const stable = useCallback(() => console.log('saved'), []);

  return (
    <div>
      <button id="inc" onClick={() => setCount(count + 1)}>
        count {count}
      </button>
      <WithInline onSave={inline} />
      <WithStable onSave={stable} />
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0inlinestable
click #inc: count 1inlinestable
click #inc: count 2inlinestable
--- console ---
inline-prop child render 1
inline-prop child render 2
stable-prop child render 1
stable-prop child render 2
inline-prop child render 3
inline-prop child render 4
inline-prop child render 5
inline-prop child render 6
```

Both children are memoised. Only the one given a stable function actually
skipped.

## Without memo, useCallback does nothing

This is the most common wasted hook in React code.

```react-dom pointless.tsx
import { useCallback, useState } from 'react';

const renders = { child: 0 };

// NOT memoised.
function Child({ onSave }: { onSave: () => void }) {
  renders.child += 1;
  console.log('child render', renders.child);
  return <span onClick={onSave}>child</span>;
}

export default function Parent() {
  const [count, setCount] = useState(0);
  // Carefully stabilised, and it changes nothing.
  const onSave = useCallback(() => console.log('saved'), []);

  return (
    <div>
      <button id="inc" onClick={() => setCount(count + 1)}>
        count {count}
      </button>
      <Child onSave={onSave} />
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0child
click #inc: count 1child
click #inc: count 2child
--- console ---
child render 1
child render 2
child render 3
child render 4
child render 5
child render 6
```

The child re-rendered every time anyway. Nothing was comparing its props, so a
stable function bought nothing.

:::warning
`useCallback` only helps if something is comparing the function: a `memo`
child, an effect dependency list, or another hook's dependencies. On its own it
is pure cost.
:::

## What each one costs

| | Without the hook | With the hook |
| --- | --- | --- |
| Work on every render | Create the value or function | Compare the dependency array |
| Extra code to read | None | A wrapper and a dependency list |
| Can be wrong | No | Yes — a missing dependency gives a stale value |
| Helps when | — | The work is expensive, or a memoised child compares it |

| Use | Reach for |
| --- | --- |
| A genuinely expensive calculation | `useMemo` |
| A function passed to a `memo` child | `useCallback` |
| A function in an effect's dependencies | `useCallback` |
| An object prop for a `memo` child | `useMemo` |
| Anything else | Neither |

## Why it works

Both hooks store a value in React's records for the component, alongside the
dependency array from last time.

On each render React compares the arrays with `===`, entry by entry. If every
entry matches, it hands back the stored value and skips your function. If
anything differs, it calls your function again and stores the new result.

So the saving is "do not run this function", and the cost is "compare this
array, every render, forever". For `items.reduce` over three numbers the
comparison costs more than the work. For a sort over ten thousand rows it does
not.

`useCallback` is the same mechanism with the function itself as the value.
`useCallback(fn, deps)` is exactly `useMemo(() => fn, deps)` — which is why
neither is faster in itself. They buy **stability of identity**, and identity
only matters to something that compares it.

That is the rule the whole page turns on: memoising a value nothing compares is
work with no benefit.

## Common mistakes

- **`useCallback` with no `memo` child.** Nothing compares the function. Pure
  cost.
- **Memoising cheap work.** An array of three numbers is not expensive.
- **A missing dependency.** The stored value goes stale and the bug is hard to
  see.
- **An object in the dependency array.** It is new each render, so the memo
  never hits.
- **Memoising instead of restructuring.** Moving state down often removes the
  re-render entirely, with no hook at all.

:::keypoints
- `useMemo` stores a value; `useCallback` stores a function.
- Neither is faster alone. They keep identity stable.
- Identity only matters to something that compares it.
- Count renders before and after. If the count does not move, remove the hook.
:::

## Practice

<details><summary>This memo is carefully written and never hits. What is wrong?</summary>

```react-dom never-hits.tsx
import { useMemo, useState } from 'react';

const counts = { computed: 0 };

export default function Report() {
  const [count, setCount] = useState(0);

  // A new object every render, used as a dependency.
  const options = { includeTax: true };

  const total = useMemo(() => {
    counts.computed += 1;
    console.log('computed', counts.computed);
    return options.includeTax ? 120 : 100;
  }, [options]);

  return (
    <div>
      <button id="inc" onClick={() => setCount(count + 1)}>
        count {count}
      </button>
      <span> total {total}</span>
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0 total 120
click #inc: count 1 total 120
click #inc: count 2 total 120
--- console ---
computed 1
computed 2
computed 3
computed 4
computed 5
computed 6
computed 7
computed 8
computed 9
```

It recomputed on every render, exactly as if the `useMemo` were not there.

`options` is built fresh each render, so `[options]` never matches the previous
array. React compares with `===`, two objects with identical contents are not
equal, and the memo misses every time.

You have paid for the wrapper, the array and the comparison, and saved nothing.

Depend on the value, not the container:

```react-dom never-hits-fixed.tsx
import { useMemo, useState } from 'react';

const counts = { computed: 0 };

export default function Report() {
  const [count, setCount] = useState(0);
  const includeTax = true;

  const total = useMemo(() => {
    counts.computed += 1;
    console.log('computed', counts.computed);
    return includeTax ? 120 : 100;
  }, [includeTax]);

  return (
    <div>
      <button id="inc" onClick={() => setCount(count + 1)}>
        count {count}
      </button>
      <span> total {total}</span>
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0 total 120
click #inc: count 1 total 120
click #inc: count 2 total 120
--- console ---
computed 1
computed 2
```

Now it stops at 2 and stays there. `includeTax` is a boolean, so `===` can
actually succeed.

The general fix: put primitives in the dependency array wherever you can. An
object or array in there needs its own `useMemo`, and at that point ask whether
any of it was worth it.

</details>
