---
title: useTransition and useDeferredValue
description: Two ways to keep the interface responsive while something slow updates. What pending means, which to use when, and what neither of them does.
kind: lesson
track: react
block: E · Performance
order: 27
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: Both mark an update as low priority so an urgent one can go first. `useTransition` wraps the update and gives you an `isPending` flag; `useDeferredValue` lets a value lag behind. Neither makes anything faster — they change the order.
faq:
  - question: What is a transition?
    answer: An update marked as interruptible. React applies urgent updates first and may abandon a transition part way through if a newer one arrives.
  - question: What does isPending mean?
    answer: A transition started and has not finished. Use it to show a subtle indicator, not a full loading screen.
  - question: What is the difference from useDeferredValue?
    answer: `useTransition` wraps the code that sets state. `useDeferredValue` wraps a value you already have, which is what you use when the state is not yours to change.
  - question: Do they make my app faster?
    answer: No. The same work happens. They change which work blocks the user and which can wait, so typing stays responsive while a heavy list catches up.
  - question: Can I await inside startTransition?
    answer: In React 19 yes — an async function in a transition keeps `isPending` true until it settles. Before 19 the update after an await lost its transition.
---

Both tools answer one question: **which update can wait?**

Typing in a box must feel instant. Re-filtering ten thousand rows can lag a
frame behind. These let you say which is which.

:::syntax
```javascript
const [isPending, startTransition] = useTransition();
startTransition(() => setFilter(text));     // this update can wait

const deferred = useDeferredValue(value);   // this value may lag
```
:::

On this page you will learn:

- what marking an update as a transition actually does
- what `isPending` is for
- how `useDeferredValue` differs
- what neither of them fixes

## A transition in action

```react-dom transition.tsx
import { useState, useTransition } from 'react';

export default function Search() {
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState('');

  function handle(next: string) {
    // Urgent: the box must show what was typed, immediately.
    setText(next);
    // Can wait: the expensive filtering.
    startTransition(() => setFilter(next));
  }

  return (
    <div>
      <input id="q" value={text} onChange={(e) => handle(e.target.value)} />
      <span>
        {' '}
        typed "{text}", filtering on "{filter}", pending {String(isPending)}
      </span>
    </div>
  );
}

export const steps = [{ type: ['#q', 'abc'] }, { wait: 50 }];
```

```output
mount: typed "", filtering on "", pending false
type "abc" into #q: typed "abc", filtering on "", pending true
after waiting 50ms: typed "abc", filtering on "abc", pending false
```

Read the middle line. The box already says `abc` while the filter is still on
the old value and `pending` is `true`. After the wait, both agree.

That gap is the whole feature: the urgent update went first.

## useDeferredValue

Same idea, applied to a value rather than a setter.

```react-dom deferred.tsx
import { useDeferredValue, useState } from 'react';

export default function Search() {
  const [text, setText] = useState('');
  // A copy of `text` that is allowed to lag behind.
  const deferred = useDeferredValue(text);

  return (
    <div>
      <input id="q" value={text} onChange={(e) => setText(e.target.value)} />
      <span>
        {' '}
        typed "{text}", list showing "{deferred}", stale{' '}
        {String(text !== deferred)}
      </span>
    </div>
  );
}

export const steps = [{ type: ['#q', 'abc'] }, { wait: 50 }];
```

```output
mount: typed "", list showing "", stale false
type "abc" into #q: typed "abc", list showing "", stale true
after waiting 50ms: typed "abc", list showing "abc", stale false
```

The input is current and the deferred copy trails, then catches up. Comparing
the two tells you whether what is on screen is stale — which is how you dim a
list while it updates.

## Which to use

| | `useTransition` | `useDeferredValue` |
| --- | --- | --- |
| Wraps | The code that sets state | A value you already have |
| Gives you | `isPending` | The lagging value |
| Use when | You own the update | The value comes from a prop or a parent |
| Tell if stale | `isPending` | Compare the value with the deferred one |

:::tip
If you can wrap the `setState`, use `useTransition`. If the value arrives as a
prop and you cannot reach the update, `useDeferredValue` is the one that works.
:::

## What neither of them does

They do not make the work faster. The same filtering happens either way.

```react-dom not-faster.tsx
import { useState, useTransition } from 'react';

const counts = { filtered: 0 };

function filterRows(query: string): number {
  counts.filtered += 1;
  console.log('filter ran', counts.filtered, 'for', JSON.stringify(query));
  return query.length;
}

export default function Search() {
  const [, startTransition] = useTransition();
  const [text, setText] = useState('');
  const [result, setResult] = useState(0);

  return (
    <div>
      <input
        id="q"
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          startTransition(() => setResult(filterRows(next)));
        }}
      />
      <span> result {result}</span>
    </div>
  );
}

export const steps = [{ type: ['#q', 'ab'] }, { wait: 50 }];
```

```output
mount: result 0
type "ab" into #q: result 0
after waiting 50ms: result 2
--- console ---
filter ran 1 for "ab"
```

The filter still ran. A transition changed **when**, not **whether**.

:::warning
If the work is genuinely too slow, a transition only moves the slowness. The
fixes for that are fewer items, a cheaper algorithm, or virtualisation — and
`useMemo` before any of them.
:::

## Why it works

React can work on more than one version of the tree at a time, and it assigns
each update a priority.

An ordinary `setState` is urgent: React applies it and paints as soon as it
can. An update inside `startTransition` is marked interruptible, so React
starts it, and if an urgent update arrives mid-way it abandons the work and
begins again with the newer state.

That is why typing stays responsive. Each keystroke is urgent and goes first;
the filtering is restarted from the latest text rather than queued behind every
intermediate version.

`isPending` is simply React telling you a transition is in flight and the
screen is showing the previous result. `useDeferredValue` is the same mechanism
with a different handle: instead of marking an update, you ask for a copy of a
value that is allowed to trail, and React updates that copy at transition
priority.

Neither does less work. They choose which work is allowed to make the user
wait.

## Common mistakes

- **Expecting a speed-up.** The work is unchanged.
- **Showing a full spinner for `isPending`.** It is for a subtle hint; replacing
  the content defeats the point of keeping the old result visible.
- **Wrapping the urgent update.** Putting `setText` inside the transition makes
  the box itself lag, which is the problem you were solving.
- **Using it instead of `useMemo`.** Memoise first; reorder second.
- **Reaching for it on a small list.** On a hundred rows there is nothing to
  reorder.

:::keypoints
- Both mark work as "this can wait".
- `useTransition` wraps the update; `useDeferredValue` wraps a value.
- `isPending`, or comparing value with deferred, tells you it is stale.
- Neither makes anything faster.
:::

## Practice

<details><summary>Why does wrapping both updates in a transition make the input feel worse?</summary>

```react-dom both-wrapped.tsx
import { useState, useTransition } from 'react';

export default function Search() {
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState('');

  return (
    <div>
      <input
        id="q"
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          // BOTH inside the transition, including the one that must be instant.
          startTransition(() => {
            setText(next);
            setFilter(next);
          });
        }}
      />
      <span>
        {' '}
        typed "{text}", filter "{filter}", pending {String(isPending)}
      </span>
    </div>
  );
}

export const steps = [{ type: ['#q', 'abc'] }, { wait: 50 }];
```

```output
mount: typed "", filter "", pending false
type "abc" into #q: typed "", filter "", pending true
after waiting 50ms: typed "abc", filter "abc", pending false
```

Look at the line straight after typing. The box shows nothing yet — `text` is
still empty, because the update that sets it was marked as interruptible along
with everything else.

A controlled input whose `value` lags is exactly the frozen-input problem from
the forms lesson, arriving by a different route.

The split version keeps the urgent half urgent:

```react-dom split-correctly.tsx
import { useState, useTransition } from 'react';

export default function Search() {
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState('');

  return (
    <div>
      <input
        id="q"
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          // Urgent, outside the transition.
          setText(next);
          // Can wait, inside it.
          startTransition(() => setFilter(next));
        }}
      />
      <span>
        {' '}
        typed "{text}", filter "{filter}", pending {String(isPending)}
      </span>
    </div>
  );
}

export const steps = [{ type: ['#q', 'abc'] }, { wait: 50 }];
```

```output
mount: typed "", filter "", pending false
type "abc" into #q: typed "abc", filter "", pending true
after waiting 50ms: typed "abc", filter "abc", pending false
```

Now the box is current immediately and only the filter trails.

The rule: **never put the thing the user is directly manipulating inside a
transition.**

</details>
