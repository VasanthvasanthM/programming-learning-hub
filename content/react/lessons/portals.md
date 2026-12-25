---
title: Portals
description: How to render a modal outside its parent's DOM node while keeping it inside the React tree, and why events still bubble to the component that owns it.
kind: lesson
track: react
block: D · Data and structure
order: 23
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: `createPortal(children, container)` renders into a different DOM node while leaving the component where it is in the React tree. Context still reaches it and events still bubble to its React parent, not its DOM parent.
faq:
  - question: What is a portal for?
    answer: Escaping a parent's `overflow: hidden`, `z-index` or `transform`. A modal or tooltip inside a clipped container cannot be seen; a portal moves the DOM node out.
  - question: Does a portal leave the React tree?
    answer: No. Only its DOM position changes. It is still a child in the React tree, so context, state and effects all work normally.
  - question: Where do events go?
    answer: Up the React tree, not the DOM tree. A click inside a portal reaches the handler on the component that rendered it, even though the node is elsewhere.
  - question: Do I need a portal for every modal?
    answer: No. If no ancestor clips or stacks, a modal renders fine where it is. Use the native `<dialog>` element where you can.
  - question: What container should I use?
    answer: Usually a node appended to `document.body`. Create it before rendering, and in a real app create it once rather than per modal.
---

A portal renders children into a **different DOM node**, while leaving the
component exactly where it is in the React tree.

:::syntax
```javascript
import { createPortal } from 'react-dom';

createPortal(<Modal />, document.body)
```

Two arguments: what to render, and where to put it.
:::

On this page you will learn:

- the layout problem portals solve
- why the React tree is unchanged
- where a click inside a portal actually goes
- when you do not need one

## The problem

A parent with `overflow: hidden` clips everything inside it, including a modal
that was meant to cover the page.

```react-dom clipped.tsx
import { useState } from 'react';

export default function App() {
  const [open, setOpen] = useState(false);

  return (
    <div id="frame" style={{ overflow: 'hidden', height: '40px' }}>
      <button id="open" onClick={() => setOpen(true)}>
        open
      </button>
      {open && <span id="modal"> modal, trapped inside the frame</span>}
    </div>
  );
}

export const clicks = ['#open'];
```

```output
mount: open
click #open: open modal, trapped inside the frame
```

The modal is in the DOM. It is inside a 40px box with `overflow: hidden`, so
most of it cannot be seen — and no amount of `z-index` fixes that.

## With a portal

```react-dom portal.tsx
import { useState } from 'react';
import { createPortal } from 'react-dom';

export default function App() {
  const [open, setOpen] = useState(false);

  return (
    <div id="frame" style={{ overflow: 'hidden', height: '40px' }}>
      <button id="open" onClick={() => setOpen(true)}>
        open
      </button>
      {open &&
        // Rendered into body, outside the clipping frame.
        createPortal(<span id="modal">modal, outside the frame</span>, document.body)}
    </div>
  );
}

export const clicks = ['#open'];
```

```output
mount: open
click #open: open
```

Compare that with the previous output. The modal text has **gone** from what
the harness reports, because the harness reads the container it mounted into
and the node is now a child of `document.body` instead. That disappearance is
the portal working.

## The React tree is unchanged

This is the part worth understanding. Only the DOM moved.

```react-dom still-a-child.tsx
import { createContext, useContext, useState } from 'react';
import { createPortal } from 'react-dom';

const ThemeContext = createContext('light');

function Modal() {
  // Reads context from its REACT parent, which is still above it.
  const theme = useContext(ThemeContext);
  // Logged as well as rendered: the rendered node lands on document.body,
  // outside the container the harness reads, so the console is where the
  // result is visible here.
  console.log('modal read theme:', theme);
  return <span id="modal">modal sees theme: {theme}</span>;
}

export default function App() {
  const [open, setOpen] = useState(false);

  return (
    <ThemeContext value="dark">
      <button id="open" onClick={() => setOpen(true)}>
        open
      </button>
      {open && createPortal(<Modal />, document.body)}
    </ThemeContext>
  );
}

export const clicks = ['#open'];
```

```output
mount: open
click #open: open
--- console ---
modal read theme: dark
modal read theme: dark
```

The console is the thing to read: `modal read theme: dark`.

That node is a DOM child of `body`, far outside the provider element. It still
got `dark`, because context lookup follows the **React** tree, where `Modal` is
still a child of the provider.

## Events bubble through the React tree

```react-dom bubbling.tsx
import { useState } from 'react';
import { createPortal } from 'react-dom';

export default function App() {
  const [log, setLog] = useState<string[]>([]);
  const add = (what: string) => setLog((current) => [...current, what]);

  return (
    <div onClick={() => add('wrapper saw it')}>
      <span>log: {log.join(',') || '(nothing)'} </span>
      <button id="open" onClick={() => add('opened')}>
        open
      </button>
      {log.includes('opened') &&
        createPortal(
          <button id="inside" onClick={() => add('inside clicked')}>
            inside the portal
          </button>,
          document.body,
        )}
    </div>
  );
}

export const clicks = ['#open', '#inside'];
```

```output
mount: log: (nothing) open
click #open: log: opened,wrapper saw it open
click #inside: log: opened,wrapper saw it,inside clicked,wrapper saw it open
```

Read the last line. Clicking the button inside the portal ran its own handler
**and** the wrapper div's — even though in the DOM that button is not inside
the wrapper at all.

:::warning
That surprises people in both directions. A click inside a modal will close a
dropdown whose "click outside" handler is on a React ancestor, because as far
as React is concerned the click *was* inside.
:::

## When you need one

| Situation | Portal needed |
| --- | --- |
| An ancestor has `overflow: hidden` | Yes |
| An ancestor has a `transform` or `filter` | Yes — it creates a containing block |
| Stacking contexts fight your `z-index` | Yes |
| A modal with no clipping ancestors | No |
| A native `<dialog>` | No — the top layer already escapes |
| A tooltip inside a scrolling list | Usually yes |

:::tip
Reach for the native `<dialog>` element first. It renders in the browser's top
layer, which escapes clipping and stacking without a portal at all.
:::

## Why it works

React keeps two separate things: the tree of components it rendered, and the
DOM nodes that tree produced.

Almost always those line up. A portal is the one case where they deliberately
do not: the component keeps its position among its React siblings, and only
the DOM insertion point changes.

Everything that follows the React tree therefore keeps working. Context lookup
walks up React parents, so a provider still reaches it. State and effects
belong to the component, which has not moved. Unmounting the parent unmounts
the portal, because the parent-child relationship is intact.

Event bubbling is the one that catches people, and it is the same rule. React
attaches its listeners at the root and then walks **its own tree** to decide
which handlers to call. So a click inside a portal travels up through React
parents regardless of where the node physically sits, which is almost always
what you want and occasionally exactly what you do not.

## Common mistakes

- **Expecting a portal to escape its React parent.** Only the DOM changes.
- **Being surprised by bubbling.** A click inside the modal reaches React
  ancestors; a "click outside" check must test the DOM, not rely on bubbling.
- **Creating the container during render.** Render must be pure. Create it
  before rendering, or in an effect.
- **One container per modal.** They accumulate on `body`. Reuse one.
- **Reaching for a portal when nothing is clipping.** It adds indirection for
  no benefit.

:::keypoints
- A portal changes the DOM position, not the React position.
- Context, state and effects are unaffected.
- Events bubble up the React tree, not the DOM tree.
- Try `<dialog>` before reaching for one.
:::

## Practice

<details><summary>A dropdown closes when you click inside its portalled menu. Why, and how do you fix it?</summary>

```react-dom closes.tsx
import { useState } from 'react';
import { createPortal } from 'react-dom';

export default function Dropdown() {
  const [open, setOpen] = useState(true);
  const [log, setLog] = useState<string[]>([]);
  const add = (what: string) => setLog((c) => [...c, what]);

  return (
    <div
      onClick={() => {
        // "Click anywhere in here closes the menu."
        add('closing');
        setOpen(false);
      }}
    >
      <span>
        open {String(open)} log {log.join(',') || '(none)'}{' '}
      </span>
      {open &&
        createPortal(
          <button
            id="item"
            onClick={() => add('item chosen')}
          >
            choose
          </button>,
          document.body,
        )}
    </div>
  );
}

export const clicks = ['#item'];
```

```output
mount: open true log (none)
click #item: open false log item chosen,closing
```

Choosing an item closed the menu. The click ran `item chosen`, then bubbled up
the React tree to the wrapper and ran `closing`.

The DOM would not have done this — the button is a child of `body`. React's
tree is what the event followed.

Stop it at the item:

```react-dom closes-fixed.tsx
import { useState } from 'react';
import { createPortal } from 'react-dom';

export default function Dropdown() {
  const [open, setOpen] = useState(true);
  const [log, setLog] = useState<string[]>([]);
  const add = (what: string) => setLog((c) => [...c, what]);

  return (
    <div
      onClick={() => {
        add('closing');
        setOpen(false);
      }}
    >
      <span>
        open {String(open)} log {log.join(',') || '(none)'}{' '}
      </span>
      {open &&
        createPortal(
          <button
            id="item"
            onClick={(event) => {
              // Choosing is not a kind of closing.
              event.stopPropagation();
              add('item chosen');
            }}
          >
            choose
          </button>,
          document.body,
        )}
    </div>
  );
}

export const clicks = ['#item'];
```

```output
mount: open true log (none)
click #item: open true log item chosen
```

The menu stays open and only `item chosen` is logged.

In a real dropdown the better fix is usually to put the close handler on a
backdrop element rather than on the wrapper, so "outside" is a real element
rather than an absence.

</details>
