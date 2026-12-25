---
title: Handling events
description: How onClick differs from addEventListener, what the event object gives you, when to call preventDefault, and how bubbling works in a React tree.
kind: lesson
track: react
block: A · Rendering
order: 5
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: Pass a function to a prop such as `onClick`. React attaches one real listener at the root and calls yours with an event object. Call `preventDefault` to stop the browser's default action and `stopPropagation` to stop the event reaching parents.
faq:
  - question: Why onClick and not addEventListener?
    answer: You describe the handler as part of the markup and React manages the real listener. It also cleans up when the element goes away, which addEventListener would not.
  - question: Why is my handler running immediately?
    answer: You called it instead of passing it. `onClick={handle()}` runs during render; `onClick={handle}` passes the function.
  - question: What does preventDefault do?
    answer: Stops the browser's built-in response — submitting a form, following a link, typing into a field.
  - question: What is the difference between preventDefault and stopPropagation?
    answer: preventDefault stops the browser's action. stopPropagation stops the event travelling up to parent handlers. They are unrelated.
  - question: Do React events bubble?
    answer: Yes, through your component tree, matching the DOM nesting. A click on a child reaches the parent's handler unless you stop it.
---

You handle an event by passing a function to a prop.

:::syntax
```javascript
<button onClick={handleClick}>press</button>      // pass it
<button onClick={() => save(id)}>press</button>   // or wrap it
<button onClick={handleClick()}>press</button>    // WRONG: calls it now
```

The prop takes a function. It does not take the result of calling one.
:::

On this page you will learn:

- the difference between passing and calling a handler
- what is on the event object
- when `preventDefault` is needed
- how an event travels up through your components

## Passing versus calling

```react-dom passing.tsx
import { useState } from 'react';

export default function Counter() {
  const [log, setLog] = useState<string[]>([]);

  function record(what: string) {
    setLog((current) => [...current, what]);
  }

  return (
    <div>
      <span>{log.join(',') || '(nothing)'} </span>
      {/* Passing a function. */}
      <button id="good" onClick={() => record('good')}>
        good
      </button>
      {/* Also passing a function, because record needs no argument here. */}
      <button id="plain" onClick={() => record('plain')}>
        plain
      </button>
    </div>
  );
}

export const clicks = ['#good', '#plain'];
```

```output
mount: (nothing) goodplain
click #good: good goodplain
click #plain: good,plain goodplain
```

Calling it instead runs during render, which React stops:

```react-dom calling.tsx
import { useState } from 'react';

export default function Broken() {
  const [count, setCount] = useState(0);

  // CALLED, not passed. This runs setCount during the render, which asks for
  // another render, which calls it again.
  return (
    <button id="inc" onClick={setCount(count + 1) as unknown as () => void}>
      count {count}
    </button>
  );
}

// No clicks: the component never renders, so there is nothing to click.
export const clicks: string[] = [];
```

```output
mount:
--- console ---
warn: An error occurred in the <Broken> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

The component never rendered at all. `mount:` is empty, and React reports that
an error occurred in `<Broken>` and suggests an error boundary.

The thrown error is *Too many re-renders*, which has
[its own page](/react/errors/too-many-re-renders/). What matters here is the
shape of the mistake: `onClick={setCount(...)}` runs the setter **during** the
render, which asks for another render, which runs it again.

:::warning
`onClick={handle()}` is the single most common React typo. It runs on every
render and passes `undefined` as the handler. If it sets state, you get an
infinite loop.
:::

## The event object

Your handler receives an event. It is React's own object, with the same
properties you know from the DOM.

```react-dom event-object.tsx
import { useState } from 'react';

export default function Inspect() {
  const [info, setInfo] = useState('click it');

  function handle(event: React.MouseEvent<HTMLButtonElement>) {
    setInfo(
      [
        `type ${event.type}`,
        `target ${(event.target as HTMLElement).tagName}`,
        `button id ${(event.currentTarget as HTMLElement).id}`,
      ].join(', '),
    );
  }

  return (
    <div>
      <button id="probe" onClick={handle}>
        probe
      </button>
      <span> {info}</span>
    </div>
  );
}

export const clicks = ['#probe'];
```

```output
mount: probe click it
click #probe: probe type click, target BUTTON, button id probe
```

| Property | Means |
| --- | --- |
| `type` | Which event it is |
| `target` | The element the event started on |
| `currentTarget` | The element whose handler is running |
| `preventDefault()` | Stop the browser's default action |
| `stopPropagation()` | Stop it reaching parent handlers |

:::tip
`target` and `currentTarget` differ when the event bubbled. Click an icon
inside a button and `target` is the icon while `currentTarget` is the button.
:::

## preventDefault

Some elements do something on their own. A form submits, a link navigates.

```react-dom prevent.tsx
import { useState } from 'react';

export default function Search() {
  const [log, setLog] = useState('nothing yet');

  function handle(event: React.MouseEvent<HTMLAnchorElement>) {
    // Without this the browser would try to follow the link.
    event.preventDefault();
    setLog('handled, and the browser did not navigate');
  }

  return (
    <div>
      <a id="link" href="/somewhere" onClick={handle}>
        link
      </a>
      <span> {log}</span>
    </div>
  );
}

export const clicks = ['#link'];
```

```output
mount: link nothing yet
click #link: link handled, and the browser did not navigate
```

The page is still here, so the default was prevented.

## Bubbling

An event travels up through the components that contain it.

```react-dom bubbling.tsx
import { useState } from 'react';

export default function Nested() {
  const [log, setLog] = useState<string[]>([]);
  const add = (what: string) => setLog((current) => [...current, what]);

  return (
    <div>
      <span>{log.join(' then ') || '(nothing)'} </span>
      <div onClick={() => add('outer')}>
        <button id="inner" onClick={() => add('inner')}>
          inner
        </button>
      </div>
      <div onClick={() => add('outer2')}>
        <button
          id="stopped"
          onClick={(event) => {
            event.stopPropagation();
            add('inner2');
          }}
        >
          stopped
        </button>
      </div>
    </div>
  );
}

export const clicks = ['#inner', '#stopped'];
```

```output
mount: (nothing) innerstopped
click #inner: inner then outer innerstopped
click #stopped: inner then outer then inner2 innerstopped
```

The first click ran the button's handler **and** the surrounding div's. The
second ran only the button's, because `stopPropagation` stopped it there.

## Why it works

React does not attach a listener to each element. It attaches a small number
at the root of your app and works out which handlers to call when something
happens.

That is why `onClick` is a prop rather than a side effect. You are describing
which function belongs to which element, and React keeps the real listeners in
step as elements appear and disappear. There is no cleanup to write, because
removing the element removes the handler.

The event you receive is React's own object wrapping the browser's. It exposes
the same properties, which is why `preventDefault` and `stopPropagation` work
exactly as you expect, and why `target` and `currentTarget` mean what they do.

Bubbling follows your **component tree**, which matches the DOM nesting. So a
handler on a wrapper sees clicks from everything inside it, and that is usually
what you want — one handler on a list instead of one per row.

## Common mistakes

- **`onClick={handle()}`.** Calls it during render. Pass the function, or wrap
  it in an arrow.
- **Forgetting `preventDefault` on a form.** The page reloads and the state is
  gone.
- **Using `stopPropagation` to fix a layout problem.** It hides the event from
  parents that may legitimately need it; prefer checking `target`.
- **Confusing `target` with `currentTarget`.** The first is where it started.
- **Reading `event` asynchronously.** Capture the value you need before an
  `await`, not the event itself.

:::keypoints
- Pass a function; never call it in the prop.
- The event object has `target`, `currentTarget`, `preventDefault`,
  `stopPropagation`.
- `preventDefault` stops the browser. `stopPropagation` stops the parents.
- Events bubble up your component tree.
:::

## Practice

<details><summary>A row has a delete button inside it. Clicking delete also opens the row. Fix it.</summary>

```react-dom row-bad.tsx
import { useState } from 'react';

export default function List() {
  const [log, setLog] = useState<string[]>([]);
  const add = (what: string) => setLog((current) => [...current, what]);

  return (
    <div>
      <span>{log.join(',') || '(nothing)'} </span>
      <div id="row" onClick={() => add('opened')}>
        row
        <button id="del" onClick={() => add('deleted')}>
          delete
        </button>
      </div>
    </div>
  );
}

export const clicks = ['#del'];
```

```output
mount: (nothing) rowdelete
click #del: deleted,opened rowdelete
```

One click, two actions. The button's handler ran, then the event bubbled to the
row and opened it too.

```react-dom row-fixed.tsx
import { useState } from 'react';

export default function List() {
  const [log, setLog] = useState<string[]>([]);
  const add = (what: string) => setLog((current) => [...current, what]);

  return (
    <div>
      <span>{log.join(',') || '(nothing)'} </span>
      <div id="row" onClick={() => add('opened')}>
        row
        <button
          id="del"
          onClick={(event) => {
            // Delete is a different action, not a kind of opening.
            event.stopPropagation();
            add('deleted');
          }}
        >
          delete
        </button>
      </div>
    </div>
  );
}

export const clicks = ['#del'];
```

```output
mount: (nothing) rowdelete
click #del: deleted rowdelete
```

Only `deleted`. This is the one case where `stopPropagation` is clearly right:
the inner control is not a more specific version of the outer action, it is a
different action entirely.

</details>
