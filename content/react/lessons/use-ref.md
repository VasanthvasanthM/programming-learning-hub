---
title: useRef
description: A ref is a box whose contents survive renders and never cause one. The two things it is for, and the bug you get when you use it instead of state.
kind: lesson
track: react
block: B · State
order: 12
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: `useRef` gives you an object with a `.current` property that survives re-renders. Changing it does **not** re-render. Use it for a DOM element, or for a value you need to remember but never display.
faq:
  - question: What is the difference between a ref and state?
    answer: Both survive renders. Changing state re-renders; changing a ref does not. If the value appears on screen, it is state.
  - question: Why is my ref not updating the screen?
    answer: Because it is a ref. Writing to `.current` changes nothing React watches. That is the whole point, and the wrong tool if you wanted a render.
  - question: What is a ref used for?
    answer: Two things — reaching a DOM element, and remembering a value between renders that the user never sees, such as a timer id or a previous value.
  - question: Why is ref.current null on the first render?
    answer: Because the DOM does not exist until after the render. Read a DOM ref in an effect or an event handler, never during render.
  - question: Can I use a ref to avoid re-renders?
    answer: Only for values nothing displays. If the screen must change, you need state; a ref will leave it stale.
---

A ref is a box. It has one property, `.current`, and it survives re-renders.

The important half: **changing it never re-renders anything.**

:::syntax
```javascript
const box = useRef(0);        // { current: 0 }
box.current = 5;              // no render
const input = useRef(null);   // <input ref={input} />
```

Same hook, two uses: a plain value, or a DOM element.
:::

On this page you will learn:

- why a ref does not re-render, with the proof
- how to reach a DOM element
- the two things refs are actually for
- what goes wrong when you use one instead of state

## A ref does not re-render

```react-dom no-render.tsx
import { useRef, useState } from 'react';

export default function Counter() {
  const refCount = useRef(0);
  const [stateCount, setStateCount] = useState(0);

  return (
    <div>
      <span>
        ref {refCount.current} / state {stateCount}{' '}
      </span>
      <button
        id="ref"
        onClick={() => {
          refCount.current += 1;
          console.log('ref is now', refCount.current);
        }}
      >
        bump ref
      </button>
      <button id="state" onClick={() => setStateCount((n) => n + 1)}>
        bump state
      </button>
    </div>
  );
}

export const clicks = ['#ref', '#ref', '#state'];
```

```output
mount: ref 0 / state 0 bump refbump state
click #ref: ref 0 / state 0 bump refbump state
click #ref: ref 0 / state 0 bump refbump state
click #state: ref 2 / state 1 bump refbump state
--- console ---
ref is now 1
ref is now 2
```

Read that carefully. Two clicks on `bump ref` changed nothing on screen, while
the console shows the value really went to 1 then 2.

Then one click on `bump state` re-rendered — and the ref's `2` appeared,
because it had been right all along. The screen was simply never told.

:::warning
That is exactly the stale-screen bug from the state lesson. A ref is the right
tool only when nothing on screen depends on the value.
:::

## Reaching a DOM element

The second use. Put a ref on an element and React sets `.current` to the real
node.

```react-dom dom.tsx
import { useRef, useState } from 'react';

export default function Form() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState('nothing yet');

  return (
    <div>
      <input id="field" ref={inputRef} defaultValue="hello" />
      <button
        id="read"
        onClick={() => {
          // The real DOM node.
          const node = inputRef.current;
          setReport(node ? `tag ${node.tagName}, value "${node.value}"` : 'no node');
        }}
      >
        read
      </button>
      <span> {report}</span>
    </div>
  );
}

export const clicks = ['#read'];
```

```output
mount: read nothing yet
click #read: read tag INPUT, value "hello"
```

`inputRef.current` is the actual `<input>`, so you can read its value, focus
it, or measure it.

### It is null during render

```react-dom null-first.tsx
import { useEffect, useRef, useState } from 'react';

export default function Measure() {
  const boxRef = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState('');

  // During render the DOM does not exist yet.
  console.log('during render, ref is', boxRef.current === null ? 'null' : 'a node');

  useEffect(() => {
    // After the commit it does.
    console.log('in the effect, ref is', boxRef.current === null ? 'null' : 'a node');
    setReport(boxRef.current ? boxRef.current.tagName : 'none');
  }, []);

  return (
    <div>
      <div ref={boxRef}>box</div>
      <span>found {report || '(nothing)'}</span>
    </div>
  );
}

export const steps = [{ wait: 20 }];
```

```output
mount: boxfound (nothing)
after waiting 20ms: boxfound DIV
--- console ---
during render, ref is null
during render, ref is null
in the effect, ref is a node
in the effect, ref is a node
during render, ref is a node
during render, ref is a node
```

Read the console from the top. On the **first** render the ref is `null` —
the `<div>` has not been created yet. By the time the effect runs it is a real
node.

Then look at the last two lines. On the render *after* that, the ref is already
a node, because the element now exists. So "a DOM ref is null during render" is
only true of the first render, and that is exactly what makes it dangerous:
code that reads it during render appears to work on every render but the one
that matters.

Read a DOM ref in an effect or a handler, never during render.

## Which to use

| The value | Use |
| --- | --- |
| Appears on screen | State |
| A timer or interval id | Ref |
| The previous value of a prop | Ref |
| A DOM element | Ref |
| Whether a request should be ignored | Ref, or a local variable in the effect |
| Anything a user sees change | State |

```react-dom timer-id.tsx
import { useRef, useState } from 'react';

export default function Ticker() {
  const timerRef = useRef<number | null>(null);
  const [running, setRunning] = useState(false);

  function start() {
    if (timerRef.current !== null) return;
    // The id is remembered, and nobody needs to see it.
    timerRef.current = window.setInterval(() => undefined, 1000);
    setRunning(true);
  }

  function stop() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRunning(false);
  }

  return (
    <div>
      <span>{running ? 'running' : 'stopped'} </span>
      <button id="start" onClick={start}>
        start
      </button>
      <button id="stop" onClick={stop}>
        stop
      </button>
    </div>
  );
}

export const clicks = ['#start', '#stop'];
```

```output
mount: stopped startstop
click #start: running startstop
click #stop: stopped startstop
```

Two values, two tools: `running` is state because it is on screen, and the
timer id is a ref because it is not.

## Why it works

React stores a ref in its records for the component, exactly like state, which
is why the value survives re-renders.

The difference is what happens on write. A state setter records the new value
**and** marks the component for re-render. Writing to `ref.current` is a plain
property assignment on an ordinary object — React is not involved and has no
way to know it happened.

That is also why `useRef` returns the same object every render rather than a
new one. If it returned a fresh box each time, the previous value would be
lost; because it is the same box, `.current` is a place to keep something
across renders without telling React about it.

For DOM refs, React sets `.current` during the commit, after your function has
returned and after the DOM has been updated. So during render there is nothing
there yet — the element you are asking about has not been created. By the time
effects run, it has.

## Common mistakes

- **Using a ref for something displayed.** The screen goes stale until some
  unrelated render fixes it.
- **Reading a DOM ref during render.** It is `null`. Read it in an effect or a
  handler.
- **Writing to a ref during render.** Render must be pure; do it in an effect
  or a handler.
- **Reaching for a ref to avoid re-renders.** If the value is on screen, the
  re-render is the point.
- **Forgetting `.current`.** `inputRef.focus()` is undefined;
  `inputRef.current.focus()` is the node.

:::keypoints
- A ref survives renders and never causes one.
- On screen means state. Behind the scenes means ref.
- A DOM ref is `null` during render and set by the time effects run.
- It is always `.current`.
:::

## Practice

<details><summary>This "previous value" display is always one behind in a way the author did not intend. Where does the ref help and where does it not?</summary>

```react-dom previous.tsx
import { useEffect, useRef, useState } from 'react';

export default function Tracker() {
  const [value, setValue] = useState(0);
  const previousRef = useRef<number | null>(null);

  // Remember the value AFTER each render, so during a render the ref still
  // holds the one before.
  useEffect(() => {
    previousRef.current = value;
  }, [value]);

  return (
    <div>
      <span>
        now {value}, before {previousRef.current ?? '(none)'}{' '}
      </span>
      <button id="inc" onClick={() => setValue((n) => n + 1)}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#inc', '#inc', '#inc'];
```

```output
mount: now 0, before (none) add
click #inc: now 1, before 0 add
click #inc: now 2, before 1 add
click #inc: now 3, before 2 add
```

This one is correct, and worth reading slowly.

The ref is updated in an effect, which runs *after* the render. So while
rendering, `previousRef.current` still holds the value from last time — which
is exactly what "previous" means.

A ref is the right tool here for two reasons. The previous value must survive
renders, and writing it must **not** cause one — if it did, every render would
schedule another and never stop.

Now the same idea with state instead:

```react-dom previous-broken.tsx
import { useEffect, useState } from 'react';

const renders = { count: 0 };

export default function Tracker() {
  const [value, setValue] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);

  renders.count += 1;
  console.log('render', renders.count);

  useEffect(() => {
    setPrevious(value);
  }, [value]);

  return (
    <div>
      <span>
        now {value}, before {previous ?? '(none)'}{' '}
      </span>
      <button id="inc" onClick={() => setValue((n) => n + 1)}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#inc'];
```

```output
mount: now 0, before (none) add
click #inc: now 1, before 0 add
--- console ---
render 1
render 2
render 3
render 4
```

It works, and it costs an extra render for every change — the effect sets
state, which renders again. Count the renders for one click.

The rule the two versions illustrate: **if a value is only ever read, not
displayed as the reason for a render, a ref is both simpler and cheaper.**

</details>
