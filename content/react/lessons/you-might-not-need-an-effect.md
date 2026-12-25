---
title: You might not need an effect
description: Most effects in real code should not exist. The four cases that belong in render or an event handler instead, each shown with the extra render it costs.
kind: lesson
track: react
block: C · Hooks in depth
order: 14
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: Effects are for talking to things outside React. If you are only computing a value from props or state, do it during render. If you are reacting to a click, do it in the handler. Both are simpler and avoid an extra render.
faq:
  - question: When do I actually need an effect?
    answer: When you need to reach outside React — a subscription, a timer, a network request, a browser API. Not for calculating values.
  - question: Why is computing in an effect worse?
    answer: It renders with the wrong value first, then sets state, then renders again. Computing during render gets it right the first time.
  - question: Should I cache the computed value?
    answer: Only if it is genuinely expensive. Measure first with a counter, then reach for `useMemo`.
  - question: Where does code that runs on a click belong?
    answer: In the click handler. An effect that watches state to decide what the click meant is harder to read and runs at the wrong time.
  - question: How do I reset state when a prop changes?
    answer: Usually with a `key` on the component, which makes React treat it as a new one. That beats an effect watching the prop.
---

An effect is for reaching **outside** React.

If you are only working something out from props and state, you do not need
one. Render is where values are computed.

On this page you will learn:

- the four cases that look like effects and are not
- the extra render each one costs
- when a `key` replaces an effect entirely
- what is actually left for effects to do

:::keypoints
- Computing a value? Do it during render.
- Reacting to a click? Do it in the handler.
- Resetting on a prop change? Use a `key`.
- Talking to something outside React? **Now** you need an effect.
:::

## 1. Deriving a value

The most common unnecessary effect.

```react-dom derive-bad.tsx
import { useEffect, useState } from 'react';

const renders = { count: 0 };

export default function Cart() {
  const [items, setItems] = useState([10, 20]);
  const [total, setTotal] = useState(0);

  renders.count += 1;
  console.log('render', renders.count, 'total is', total);

  // The effect sets state, which causes another render.
  useEffect(() => {
    setTotal(items.reduce((sum, n) => sum + n, 0));
  }, [items]);

  return (
    <div>
      <span>total {total}</span>
      <button id="add" onClick={() => setItems([...items, 30])}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#add'];
```

```output
mount: total 0add
click #add: total 30add
--- console ---
render 1 total is 0
render 2 total is 0
render 3 total is 30
render 4 total is 30
```

Look at the first render: `total is 0`, which is wrong. The effect then runs,
sets state, and React renders again with the right number.

Every change costs two renders and shows a wrong value in between.

Compute it during render instead:

```react-dom derive-good.tsx
import { useState } from 'react';

const renders = { count: 0 };

export default function Cart() {
  const [items, setItems] = useState([10, 20]);

  // Just a variable. Correct on the first render, every time.
  const total = items.reduce((sum, n) => sum + n, 0);

  renders.count += 1;
  console.log('render', renders.count, 'total is', total);

  return (
    <div>
      <span>total {total}</span>
      <button id="add" onClick={() => setItems([...items, 30])}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#add'];
```

```output
mount: total 30add
click #add: total 60add
--- console ---
render 1 total is 30
render 2 total is 30
render 3 total is 60
render 4 total is 60
```

`total 30` on the very first render, and `total 60` after the click. Compare
that with the previous output, which showed `0` and then `30` — permanently one
step behind.

One less piece of state, and no dependency array to keep correct.

:::warning
Two pieces of state that must agree are a bug waiting to happen. `items` and
`total` can drift; a `total` computed from `items` cannot.
:::

## 2. Reacting to a click

If something should happen because the user clicked, put it in the handler.

```react-dom click-bad.tsx
import { useEffect, useState } from 'react';

export default function Form() {
  const [submitted, setSubmitted] = useState(false);

  // An effect watching state to work out that a click happened.
  useEffect(() => {
    if (submitted) {
      console.log('sending to the server');
    }
  }, [submitted]);

  return (
    <button id="send" onClick={() => setSubmitted(true)}>
      send
    </button>
  );
}

export const clicks = ['#send', '#send'];
```

```output
mount: send
click #send: send
click #send: send
--- console ---
sending to the server
```

Click `send` twice and it sends once, because `submitted` was already `true`
and the dependency did not change. The effect is not tracking clicks; it is
tracking a boolean.

```react-dom click-good.tsx
import { useState } from 'react';

export default function Form() {
  const [count, setCount] = useState(0);

  function send() {
    // Runs once per click, because it is the click.
    console.log('sending to the server');
    setCount((c) => c + 1);
  }

  return (
    <button id="send" onClick={send}>
      sent {count}
    </button>
  );
}

export const clicks = ['#send', '#send'];
```

```output
mount: sent 0
click #send: sent 1
click #send: sent 2
--- console ---
sending to the server
sending to the server
```

Two clicks, two sends.

## 3. Resetting state when a prop changes

```react-dom reset-bad.tsx
import { useEffect, useState } from 'react';

function Editor({ userId }: { userId: number }) {
  const [draft, setDraft] = useState('');

  // Reset when the user changes.
  useEffect(() => {
    setDraft('');
  }, [userId]);

  return (
    <div>
      <span>
        editing {userId}, draft {draft || '(empty)'}
      </span>
      <button id="type" onClick={() => setDraft('hello')}>
        type
      </button>
    </div>
  );
}

export default function App() {
  const [userId, setUserId] = useState(1);
  return (
    <div>
      <Editor userId={userId} />
      <button id="switch" onClick={() => setUserId(2)}>
        switch
      </button>
    </div>
  );
}

export const clicks = ['#type', '#switch'];
```

```output
mount: editing 1, draft (empty)typeswitch
click #type: editing 1, draft hellotypeswitch
click #switch: editing 2, draft hellotypeswitch
```

It works, but the draft is briefly visible under the new user before the effect
clears it. A `key` tells React the component is a different one:

```react-dom reset-good.tsx
import { useState } from 'react';

function Editor({ userId }: { userId: number }) {
  // No effect. A new key gives a brand new component with fresh state.
  const [draft, setDraft] = useState('');

  return (
    <div>
      <span>
        editing {userId}, draft {draft || '(empty)'}
      </span>
      <button id="type" onClick={() => setDraft('hello')}>
        type
      </button>
    </div>
  );
}

export default function App() {
  const [userId, setUserId] = useState(1);
  return (
    <div>
      <Editor key={userId} userId={userId} />
      <button id="switch" onClick={() => setUserId(2)}>
        switch
      </button>
    </div>
  );
}

export const clicks = ['#type', '#switch'];
```

```output
mount: editing 1, draft (empty)typeswitch
click #type: editing 1, draft hellotypeswitch
click #switch: editing 2, draft (empty)typeswitch
```

Same behaviour, no effect, no dependency array, and no moment where the old
draft is shown with the new user.

## 4. Telling the parent about a change

```react-dom notify-good.tsx
import { useState } from 'react';

function Toggle({ onChange }: { onChange: (on: boolean) => void }) {
  const [on, setOn] = useState(false);

  function handle() {
    const next = !on;
    setOn(next);
    // Tell the parent here, where the change happened.
    onChange(next);
  }

  return (
    <button id="toggle" onClick={handle}>
      {on ? 'on' : 'off'}
    </button>
  );
}

export default function App() {
  const [log, setLog] = useState<string[]>([]);
  return (
    <div>
      <Toggle onChange={(on) => setLog((l) => [...l, on ? 'on' : 'off'])} />
      <span> log: {log.join(',') || '(empty)'}</span>
    </div>
  );
}

export const clicks = ['#toggle', '#toggle'];
```

```output
mount: off log: (empty)
click #toggle: on log: on
click #toggle: off log: on,off
```

No effect watching `on` to decide when to call the parent. The change and the
notification happen in the same place.

## What is left for effects

| You want to | Use |
| --- | --- |
| Compute a value from props or state | A variable in render |
| Cache an expensive computation | `useMemo` |
| Respond to a click or submit | The event handler |
| Reset state when a prop changes | A `key` |
| Tell a parent something changed | Call its callback in the handler |
| Subscribe to something | An effect |
| Start a timer or interval | An effect |
| Fetch data | An effect, or a data library |
| Read or write a browser API | An effect |

:::note
Notice the pattern: everything in the top half is *inside* React, and
everything in the bottom half is *outside* it. That is the whole test.
:::

## Why it works

Render is a calculation. Effects are for consequences.

When you compute a value during render, it is correct the moment the component
returns, because it was derived from the same props and state the render used.
There is no window in which the screen and the data disagree.

An effect cannot do that. It runs *after* the screen has been updated, so the
first render always shows the old value. Setting state from an effect then
schedules a second render. That is the extra render in the first example, and
the wrong `total is 0` in between.

Event handlers are the same argument from the other direction. A click is a
thing that happened once. State is a value that *is*. An effect watching state
to infer that a click occurred loses information — which is exactly why the
second example sends once for two clicks: the boolean was already `true`, so
nothing changed, so the effect did not run.

The `key` case works because `key` is how React decides whether two elements
are the same component. Change it and React discards the old one with all its
state and mounts a new one. "Reset everything" is what React already does for
a new component, so you do not have to write it.

## Common mistakes

- **State derived from other state.** Compute it in render; two states that
  must agree will eventually not.
- **An effect that only calls `setState`.** Almost always a value that should
  have been computed.
- **An effect watching a boolean to detect an event.** It fires on the change,
  not on the action, and misses repeats.
- **Reaching for `useEffect` to reset.** Try a `key` first.
- **Adding `useMemo` before measuring.** Compute plainly, count, then decide.

## Practice

<details><summary>A search box filters a list in an effect. What is wrong with it?</summary>

```react-dom filter-bad.tsx
import { useEffect, useState } from 'react';

const renders = { count: 0 };
const ALL = ['apple', 'banana', 'cherry'];

export default function Search() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<string[]>(ALL);

  renders.count += 1;
  console.log('render', renders.count, 'showing', results.join('|') || '(none)');

  useEffect(() => {
    setResults(ALL.filter((item) => item.includes(query)));
  }, [query]);

  return (
    <div>
      <input id="q" value={query} onChange={(e) => setQuery(e.target.value)} />
      <span> {results.join(', ') || 'nothing'}</span>
    </div>
  );
}

export const steps = [{ type: ['#q', 'an'] }];
```

```output
mount: apple, banana, cherry
type "an" into #q: apple, banana, cherry
--- console ---
render 1 showing apple|banana|cherry
render 2 showing apple|banana|cherry
render 3 showing apple|banana|cherry
render 4 showing apple|banana|cherry
```

Look at what is on screen after typing: **all three fruits**, when the query is
`an`.

The results are a keystroke behind. The render that happens when you type still
holds the previous list, because the effect has not run yet. Only the render
after that catches up — and the harness captured the screen in between.

On a fast machine you may never notice. On a slow one it is a visible lag, and
with a slower filter it is a guaranteed flash of stale results.

There is no state to keep here at all:

```react-dom filter-good.tsx
import { useState } from 'react';

const renders = { count: 0 };
const ALL = ['apple', 'banana', 'cherry'];

export default function Search() {
  const [query, setQuery] = useState('');

  // Derived. Always matches the query it was rendered with.
  const results = ALL.filter((item) => item.includes(query));

  renders.count += 1;
  console.log('render', renders.count, 'showing', results.join('|') || '(none)');

  return (
    <div>
      <input id="q" value={query} onChange={(e) => setQuery(e.target.value)} />
      <span> {results.join(', ') || 'nothing'}</span>
    </div>
  );
}

export const steps = [{ type: ['#q', 'an'] }];
```

```output
mount: apple, banana, cherry
type "an" into #q: banana
--- console ---
render 1 showing apple|banana|cherry
render 2 showing apple|banana|cherry
render 3 showing banana
render 4 showing banana
```

Typing `an` now shows `banana`, immediately. The list cannot disagree with the
box, because it is computed from it.

One piece of state instead of two, no effect, no dependency array.

</details>
