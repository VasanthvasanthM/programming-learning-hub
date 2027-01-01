---
title: "Each child in a list should have a unique key"
description: React is warning that it cannot tell your list items apart. What a key is for, why the index is usually wrong, and the bug a bad key actually causes.
kind: error
track: react
slug: each-child-needs-a-unique-key
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: A list rendered with `map` needs a `key` on each item so React can match items between renders. Use a stable id from your data. The array index works until the list reorders, and then state attaches to the wrong row.
related:
  - too-many-re-renders
  - controlled-to-uncontrolled
faq:
  - question: What is a key actually for?
    answer: Matching. Between renders React pairs old items with new ones by key, so it can move a row rather than rebuild it, and keep its state with it.
  - question: Is the index really that bad?
    answer: It is fine for a list that never reorders, never has insertions and never has deletions. Otherwise it attaches state to a position rather than to an item.
  - question: Can I use Math.random for a key?
    answer: No. A new key every render makes React discard and rebuild every row, every time, losing all their state.
  - question: Where does the key go?
    answer: On the outermost element returned by the map callback, not inside the component. A component cannot read its own key.
  - question: Does the warning affect anything if I ignore it?
    answer: The list still renders. What breaks is state, focus and animation on reorder — which is why the symptom usually appears far from the warning.
---

React cannot tell your list items apart. It needs a `key` on each one.

:::keypoints
- The key goes on the element returned by `map`.
- Use a stable id from the data.
- The index is wrong as soon as the list can reorder.
- A random key is always wrong.
:::

## The warning

```react-dom no-key.tsx
const items = ['alpha', 'beta'];

export default function List() {
  return (
    <ul>
      {items.map((item) => (
        <li>{item}</li>
      ))}
    </ul>
  );
}

export const clicks: string[] = [];
```

```output
mount: alphabeta
--- console ---
error: Each child in a list should have a unique "key" prop.

Check the render method of `List`. See https://react.dev/link/warning-keys for more information.
```

The list rendered. The warning is about what will happen when it changes.

```react-dom with-key.tsx
const items = ['alpha', 'beta'];

export default function List() {
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export const clicks: string[] = [];
```

```output
mount: alphabeta
```

## What a bad key actually breaks

The warning is easy to silence with the index. Here is why that is not a fix.

Each row keeps its own state, so the state is visible as text and you can
watch where it ends up.

```react-dom index-key.tsx
import { useState } from 'react';

type Row = { id: number; label: string };

// State lives INSIDE the row, which is what makes the bug visible.
function Row({ label }: { label: string }) {
  const [count, setCount] = useState(0);
  return (
    <button id={'row-' + label} onClick={() => setCount((n) => n + 1)}>
      {label}={count}{' '}
    </button>
  );
}

export default function List() {
  const [rows, setRows] = useState<Row[]>([
    { id: 1, label: 'first' },
    { id: 2, label: 'second' },
  ]);

  return (
    <div>
      {rows.map((row, index) => (
        // The key is the POSITION, not the row.
        <Row key={index} label={row.label} />
      ))}
      <button
        id="prepend"
        onClick={() => setRows((current) => [{ id: 3, label: 'new' }, ...current])}
      >
        add to front
      </button>
    </div>
  );
}

export const steps = [{ click: '#row-first' }, { click: '#prepend' }];
```

```output
mount: first=0 second=0 add to front
click #row-first: first=1 second=0 add to front
click #prepend: new=1 first=0 second=0 add to front
```

Read the last line. The count of 1 belonged to `first`, and after inserting a
row at the front it is sitting on **new**. The state stayed at position 0 while
the row that owned it moved down.

With a key from the data, the state travels with the row:

```react-dom id-key.tsx
import { useState } from 'react';

type Row = { id: number; label: string };

function Row({ label }: { label: string }) {
  const [count, setCount] = useState(0);
  return (
    <button id={'row-' + label} onClick={() => setCount((n) => n + 1)}>
      {label}={count}{' '}
    </button>
  );
}

export default function List() {
  const [rows, setRows] = useState<Row[]>([
    { id: 1, label: 'first' },
    { id: 2, label: 'second' },
  ]);

  return (
    <div>
      {rows.map((row) => (
        // The key is the ROW.
        <Row key={row.id} label={row.label} />
      ))}
      <button
        id="prepend"
        onClick={() => setRows((current) => [{ id: 3, label: 'new' }, ...current])}
      >
        add to front
      </button>
    </div>
  );
}

export const steps = [{ click: '#row-first' }, { click: '#prepend' }];
```

```output
mount: first=0 second=0 add to front
click #row-first: first=1 second=0 add to front
click #prepend: new=0 first=1 second=0 add to front
```

Same clicks, and now the 1 is still on `first` where it belongs.

:::warning
Both lists render the same labels in the same order. The only difference is
which row owns the state — which is why this ships: the markup looks right and
the symptom is "the wrong row is selected".
:::

## Choosing a key

| Key | Safe |
| --- | --- |
| A database id | Yes |
| A slug, SKU or any stable unique field | Yes |
| The item itself, if values are unique | Yes |
| The array index | Only if the list never reorders or changes length |
| `Math.random()` | **Never** — a new key each render rebuilds everything |
| `Date.now()` | **Never**, for the same reason |

## How to fix it

1. Find the `map` in the component named in the warning.
2. Put `key` on the outermost element the callback returns.
3. Use a field that identifies the **item**, not its position.
4. If the data has no id, create one when the item is created — not during
   render.

:::tip
A key only has to be unique among its siblings, not across the whole page. Two
different lists may both use `key={1}` without any conflict.
:::
