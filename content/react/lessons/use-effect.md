---
title: useEffect and the dependency array
description: What an effect is for, what the dependency array actually does, why cleanup matters, and why your effect runs twice in development.
kind: lesson
track: react
block: C · Hooks in depth
order: 12
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-24
answer: An effect runs after React has updated the screen. The dependency array says when to run it again: React compares each value with the previous render and re-runs if any changed. The cleanup function runs before the next effect and when the component goes away.
faq:
  - question: When does an effect run?
    answer: After React has updated the DOM, not during the render. The screen is already correct by the time your effect runs.
  - question: What does an empty dependency array mean?
    answer: Run once after the first render, and never again. The cleanup then runs when the component is removed.
  - question: Why does my effect run twice?
    answer: In development React mounts, unmounts and remounts every component once, to prove your cleanup works. It does not happen in production.
  - question: Do I need a cleanup function?
    answer: Whenever the effect starts something that outlives it — a timer, a subscription, a listener, a request. Otherwise the second effect runs alongside the first.
  - question: Why does my effect loop forever?
    answer: It sets state that is also in its dependencies, so the update triggers the effect, which updates again. Remove the dependency or stop setting it.
---

An effect is code that runs **after** React has updated the screen.

Use it to reach outside React: a timer, a subscription, a network request,
something in the browser. Not to work out what to render — that belongs in the
render itself.

On this page you will learn:

- when an effect runs, relative to the screen being updated
- what the dependency array compares, and what each shape means
- why cleanup exists, and what breaks without it
- why your effect runs twice in development, and why that is deliberate

:::syntax
```javascript
useEffect(() => {
  // run after the screen is updated
  return () => {
    // tidy up before the next run, and on removal
  };
}, [dep]);
```

A function, an optional cleanup it returns, and the list React compares.
:::

```react-dom basic.tsx
import { useEffect, useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    console.log('effect ran, count is', count);
  });

  return (
    <button id="inc" onClick={() => setCount(count + 1)}>
      count is {count}
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count is 0
click #inc: count is 1
click #inc: count is 2
--- console ---
effect ran, count is 0
effect ran, count is 0
effect ran, count is 1
effect ran, count is 2
```

With no dependency array at all, the effect runs after **every** render.

:::note
The first two lines of that console output are the same. That is React running
the effect twice on purpose in development — the
[double run](#why-it-runs-twice) has a section of its own further down.
:::

## The dependency array

The second argument says when to run again. React compares each value with the
last render and re-runs the effect only if something changed.

```react-dom deps.tsx
import { useEffect, useState } from 'react';

export default function Pair() {
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);

  // Only watches `a`.
  useEffect(() => {
    console.log('a-effect, a is', a);
  }, [a]);

  // Watches nothing, so it runs once.
  useEffect(() => {
    console.log('once-effect');
  }, []);

  return (
    <div>
      <span>
        a={a} b={b}
      </span>
      <button id="bump-a" onClick={() => setA(a + 1)}>
        a
      </button>
      <button id="bump-b" onClick={() => setB(b + 1)}>
        b
      </button>
    </div>
  );
}

export const clicks = ['#bump-b', '#bump-a'];
```

```output
mount: a=0 b=0ab
click #bump-b: a=0 b=1ab
click #bump-a: a=1 b=1ab
--- console ---
a-effect, a is 0
once-effect
a-effect, a is 0
once-effect
a-effect, a is 1
```

Clicking `b` re-rendered the component, and the `a` effect did not run. Only
changing `a` ran it.

So there are three shapes:

```text
useEffect(fn)            after every render
useEffect(fn, [a, b])    when a or b changed
useEffect(fn, [])        once, after the first render
```

Set out in full, including what each shape does to the cleanup:

| Second argument | The effect runs | The cleanup runs |
| --- | --- | --- |
| omitted | After every render | Before each re-run, and on removal |
| `[a, b]` | After the first render, then whenever `a` or `b` changed | Before each re-run, and on removal |
| `[]` | Once, after the first render | Only when the component is removed |

What you put in the list matters as much as how long it is, because React
compares every entry with `===`.

| In the array | Compared by | So the effect re-runs |
| --- | --- | --- |
| A number, string or boolean | its value | when the value differs |
| An object or array written in the body | its identity | every render — it is a new one each time |
| A function written in the body | its identity | every render, for the same reason |
| A setter such as `setCount` | its identity, which React keeps stable | never |
| A ref from `useRef` | its identity, which is also stable | never |

:::tip
An object or a function in the dependency list is the usual reason an effect
"runs every time for no reason". Move it inside the effect, or memoise it.
:::

## Cleanup

Return a function and React calls it before running the effect again, and when
the component is removed.

:::syntax
```javascript
useEffect(() => {
  const timer = setInterval(tick, 1000);
  return () => clearInterval(timer);   // undo exactly what was set up
}, []);
```

Whatever the effect starts, the cleanup must stop.
:::

```react-dom cleanup.tsx
import { useEffect, useState } from 'react';

export default function Watcher() {
  const [id, setId] = useState(1);

  useEffect(() => {
    console.log('subscribe to', id);
    return () => console.log('unsubscribe from', id);
  }, [id]);

  return (
    <button id="next" onClick={() => setId(id + 1)}>
      watching {id}
    </button>
  );
}

export const clicks = ['#next', '#next'];
```

```output
mount: watching 1
click #next: watching 2
click #next: watching 3
--- console ---
subscribe to 1
unsubscribe from 1
subscribe to 1
unsubscribe from 1
subscribe to 2
unsubscribe from 2
subscribe to 3
```

Read the order. Before subscribing to 2, React unsubscribed from 1. The
cleanup closes over the `id` it was created with, so it always tidies up the
right thing.

Without that cleanup you would have three subscriptions open and only the last
one wanted.

| Started by the effect | Stopped by the cleanup |
| --- | --- |
| `setInterval` or `setTimeout` | `clearInterval` / `clearTimeout` |
| `addEventListener` | `removeEventListener` |
| A subscription | Its unsubscribe function |
| A fetch whose result sets state | An `AbortController`, or an ignore flag |
| An observer, socket or animation frame | Its own disconnect or cancel call |

:::warning
A request with no cleanup is the subtle one. A slow response from an old render
can land after a newer one and overwrite it, so the screen shows the result of
a search the user has already moved on from.
:::

## Why it runs twice

That output has something odd at the start. Here it is on its own.

```react-dom strict.tsx
import { useEffect } from 'react';

export default function Once() {
  useEffect(() => {
    console.log('effect');
    return () => console.log('cleanup');
  }, []);

  return <span>mounted</span>;
}
```

```output
mount: mounted
--- console ---
effect
cleanup
effect
```

An empty dependency array, and the effect ran, cleaned up, then ran again.

This is React deliberately mounting your component, unmounting it, and mounting
it again — **in development only**. It is a test of your cleanup.

If the effect sets up something and the cleanup undoes it properly, running the
pair twice looks exactly like running it once. If it does not, you see the
problem now instead of after a user navigates away and back.

:::warning
Do not try to defeat it with a flag. The double run is the diagnostic; a flag
just hides the bug it found, and the bug ships.
:::

:::note
It does not happen in production, and it does not happen at all without the
development-mode strictness that triggers it. If an effect looks wrong only
because it ran twice, the effect is missing a cleanup.
:::

## Why it works

React splits the work into two phases.

**Render** works out what the screen should look like. It must be pure, and
React may run it twice or throw the result away.

**Commit** updates the real DOM. Once that is finished, React runs your
effects.

| Phase | What happens | May it touch the DOM? |
| --- | --- | --- |
| Render | Your component runs and returns a description | No — it must stay pure |
| Commit | React applies the differences to the real DOM | That is its whole job |
| After commit | Your effects run | Yes — the screen already matches the state |

That ordering is the whole reason effects exist. By the time one runs, the
screen already matches your state, so the effect can safely measure a real
element, start a request, or talk to something outside React.

The dependency array is a plain `===` comparison, value by value, against the
previous render. That is why an object or a function in the list re-runs the
effect every time: a fresh one is created on each render, so it is never equal
to the last.

Cleanup exists because an effect can start something that outlives the render
that started it. React guarantees cleanup runs before the next effect, so at
most one is ever active. That guarantee is exactly what the double-invoke in
development is checking.

### Effect, or event handler?

Most code people put in an effect belongs in neither an effect nor the render.
The question is what causes it to happen.

| The code should run | Put it in |
| --- | --- |
| Because the user did something | The event handler |
| To send a form, on submit | The event handler |
| Because the component is now on screen | An effect |
| To stay in step with something outside React | An effect, with cleanup |
| To work out what to display | Neither — compute it during render |

An effect that only ever runs because of a click is an event handler that took
a detour through a render.

:::warning
Setting state an effect also depends on is an infinite loop: the effect updates,
the update re-renders, the dependency changed, the effect runs again. Remove the
dependency, or stop setting it.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Leaving a dependency out | The effect uses a stale value from an older render | List everything it reads, and obey the lint rule |
| An object or function in the array | A new one each render, so the effect runs every render | Move it inside the effect, or memoise it |
| Setting state the effect depends on | An infinite loop | Remove the dependency, or stop setting it |
| Using an effect to derive data | An extra render, and two copies of one fact | Compute it during render |
| Fighting the double run with a flag | The missing cleanup it found ships anyway | Fix the cleanup |
| No cleanup on a request | A slow old response lands after a newer one and overwrites it | Abort it, or ignore the result on cleanup |
| An effect that only ever follows a click | Extra renders, and logic far from its cause | Do it in the event handler |

## Practice

<details><summary>An effect registers a handler once. Clicking it sticks at 1. Why?</summary>

```react-dom stale.tsx
import { useEffect, useState } from 'react';

// Somewhere outside React, standing in for a subscription or an event bus.
let registered: (() => void) | null = null;

export default function Counter() {
  const [n, setN] = useState(0);

  useEffect(() => {
    // Registered once. It captures `n` from the first render and keeps it.
    registered = () => setN(n + 1);
  }, []);

  return (
    <div>
      <span>n is {n}</span>
      <button id="go" onClick={() => registered?.()}>
        go
      </button>
    </div>
  );
}

export const clicks = ['#go', '#go', '#go'];
```

```output
mount: n is 0go
click #go: n is 1go
click #go: n is 1go
click #go: n is 1go
```

Three clicks, and it sticks at 1.

The empty dependency array means the effect ran once. The function it
registered captured `n` as `0`, and that never changes. So every click sets the
value to `0 + 1`.

This is the **stale closure**: something outside React is holding a value from
an old render.

The fix is the function form of the setter, which reads the latest value
instead of a captured one:

```react-dom stale-fixed.tsx
import { useEffect, useState } from 'react';

let registered: (() => void) | null = null;

export default function Counter() {
  const [n, setN] = useState(0);

  useEffect(() => {
    // Nothing is captured, so nothing can go stale.
    registered = () => setN((c) => c + 1);
  }, []);

  return (
    <div>
      <span>n is {n}</span>
      <button id="go" onClick={() => registered?.()}>
        go
      </button>
    </div>
  );
}

export const clicks = ['#go', '#go', '#go'];
```

```output
mount: n is 0go
click #go: n is 1go
click #go: n is 2go
click #go: n is 3go
```

Same three clicks, and now it counts properly.

The other fix is to add `n` to the dependencies, so the effect re-registers
with a fresh value each time. That works, but it tears down and rebuilds the
registration on every single change. Prefer the function form when the update
only needs the previous value.

</details>

:::keypoints
- An effect runs after the screen has been updated, never during the render.
- The dependency array is a plain `===` comparison against the previous render.
- No array means every render; `[]` means once; a list means when those values change.
- An object or a function in the list is new every render, so the effect is too.
- Whatever an effect starts, its cleanup must stop — timers, listeners, subscriptions, requests.
- The double run in development is a test of your cleanup, not a bug to work around.
:::
