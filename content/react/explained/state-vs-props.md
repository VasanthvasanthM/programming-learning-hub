---
title: state vs props in React
description: Props arrive from the parent and cannot be changed. State is owned by the component and changing it re-renders. How to tell which one a value should be.
kind: concept
track: react
slug: state-vs-props
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: Props are passed in by the parent, and the component cannot change them — React freezes them in development. State is created inside the component and changing it re-renders. If the value comes from outside, it is a prop. If the component owns it and it changes over time, it is state.
related:
  - use-state
  - lifting-state-up
  - ref-vs-state
faq:
  - question: Can a component change its own props?
    answer: No. React freezes the props object in development, so assigning to it throws. It has to ask the parent instead, through a callback prop.
  - question: Can a prop become state?
    answer: It can be used as an initial value, and then the two drift apart — later changes to the prop are ignored. That is usually a bug, so name it initialSomething.
  - question: Which should hold a form's value?
    answer: State, in whichever component needs to read it. If two components need the same value, it belongs in their closest shared parent.
  - question: Why does my child re-render when I did not change its props?
    answer: Because its parent re-rendered. React re-renders the whole subtree by default; props are not what triggers it.
  - question: Should a value I can calculate be state?
    answer: No. Calculate it during render. State that mirrors other state goes stale the moment one of them changes without the other.
---

A component reads two kinds of value, and they behave completely differently.

```react-dom both.tsx
import { useState } from 'react';

function Counter({ label }: { label: string }) {
  // State: created here, owned here, and it can change.
  const [count, setCount] = useState(0);

  return (
    <button id="inc" onClick={() => setCount(count + 1)}>
      {label}: {count}
    </button>
  );
}

export default function App() {
  // A prop: passed down. Counter cannot change it.
  return <Counter label="clicks" />;
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: clicks: 0
click #inc: clicks: 1
click #inc: clicks: 2
```

One value moved and one did not, in the same component, on the same clicks.

**The short version**

| | Props | State |
| --- | --- | --- |
| Comes from | The **parent** | `useState` inside the component |
| Who can change it | Only the parent | Only this component |
| Changing it re-renders | The parent and this | This and everything below |
| Survives a re-render | It is passed again | Yes, React keeps it |
| Think of it as | A function argument | A variable React remembers |

:::tip
A prop is an argument. State is a variable React remembers between calls.
That single sentence settles most of the confusion.
:::

## Props really are read-only

```react read-only.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Label(props: { text: string }) {
  try {
    props.text = 'changed';
    return <span>assignment worked</span>;
  } catch (error) {
    console.log('assigning to a prop:', (error as Error).message);
    return <span>{props.text}</span>;
  }
}

console.log('rendered:', renderToStaticMarkup(<Label text="original" />));
```

```output
assigning to a prop: Cannot assign to read only property 'text' of object '#<Object>'
rendered: <span>original</span>
```

React freezes the props object in development, so this is not a convention you
can quietly ignore. It throws.

:::note
The freeze is a development-only check, so in a production build the
assignment silently succeeds and is still wrong — the parent will pass the old
value again on the next render and overwrite it.
:::

## To change a prop, ask the parent

The component that **owns** the state is the one that can change it. A child
gets a function to ask with.

```react-dom ask-the-parent.tsx
import { useState } from 'react';

function Child({ name, onRename }: { name: string; onRename: (next: string) => void }) {
  return (
    <div>
      <span>name: {name} </span>
      <button id="rename" onClick={() => onRename('Grace')}>
        rename
      </button>
    </div>
  );
}

export default function Parent() {
  // The state lives here, so the change happens here.
  const [name, setName] = useState('Ada');

  return <Child name={name} onRename={setName} />;
}

export const clicks = ['#rename'];
```

```output
mount: name: Ada rename
click #rename: name: Grace rename
```

Data goes down as a prop, events go up as a callback. The child never changed
`name` — it asked, and the parent's state change sent a new `name` down.

## A prop is usually the parent's state

The two are not opposites. Most props are some ancestor's state, one or more
levels up.

```text
Parent       state: name  ->  <Child name={name} />
Child        prop:  name  ->  <Grandchild name={name} />
Grandchild   prop:  name
```

Which is why "is it state or a prop" has no answer on its own. It is state in
exactly one component and a prop everywhere below.

## Using a prop as initial state

This compiles, runs, and is nearly always a bug.

```react-dom initial-only.tsx
import { useState } from 'react';

function Editor({ draft }: { draft: string }) {
  // Read ONCE, on the first render. Later drafts never arrive.
  const [text] = useState(draft);

  return <span> prop: {draft} | state: {text}</span>;
}

export default function App() {
  const [draft, setDraft] = useState('first');

  return (
    <div>
      <button id="change" onClick={() => setDraft('second')}>
        change the prop
      </button>
      <Editor draft={draft} />
    </div>
  );
}

export const clicks = ['#change'];
```

```output
mount: change the prop prop: first | state: first
click #change: change the prop prop: second | state: first
```

The prop changed and the state did not. `useState(draft)` is an initial value,
not a link.

:::warning
If you genuinely want "the initial value, then the component takes over", name
the prop `initialDraft`. The name is the documentation, and without it the
next reader will assume the two stay in step.
:::

## Not everything needs to be state

```react derived.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Cart({ items }: { items: { price: number }[] }) {
  // Calculated during render. It cannot go stale, because it is worked out
  // again every time.
  const total = items.reduce((sum, item) => sum + item.price, 0);

  return (
    <span>
      {items.length} items, {total} total
    </span>
  );
}

console.log(renderToStaticMarkup(<Cart items={[{ price: 3 }, { price: 4 }]} />));
```

```output
<span>2 items, 7 total</span>
```

A `useState` holding the total would need updating everywhere `items` changes,
and would be wrong the first time someone forgot.

## Choosing

| The value | Make it |
| --- | --- |
| Passed in by whoever renders this | A prop |
| Changes while the user is here, and only this component cares | State |
| Changes, and two siblings care | State in their closest shared parent |
| Can be calculated from props or other state | Neither — calculate it |
| Changes but nothing needs re-rendering | A ref |
| Never changes at all | A constant outside the component |

The last two rows catch a lot of unnecessary state. A timer id or a previous
scroll position changes constantly and never needs to be on screen, so making
it state causes re-renders for nothing.

:::keypoints
- Props come from the parent; state is created inside the component.
- A component cannot change its own props — React freezes them in development.
- Data goes down as props, change requests go up as callbacks.
- `useState(someProp)` reads the prop once and then ignores it.
- A value you can calculate should not be state.
:::
