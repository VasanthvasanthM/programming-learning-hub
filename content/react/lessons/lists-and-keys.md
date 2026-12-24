---
title: Lists and keys
description: How to render a list, what a key is actually for, and the bug a wrong key causes. The index-as-key problem shown with real state in a real browser.
kind: lesson
track: react
block: B · Lists and state
order: 3
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-24
answer: Render a list with `.map`, and give each item a `key` that identifies it. React uses the key to match items between renders. Using the array index works until the list reorders, and then state follows the position instead of the item.
faq:
  - question: What is a key for?
    answer: It tells React which item is which between renders. Without it React matches by position, so it cannot tell a moved item from a changed one.
  - question: Can I use the array index as a key?
    answer: Only if the list never reorders, never has items removed from the middle, and never gets items inserted. Otherwise state attaches to the wrong row.
  - question: Where does the key go?
    answer: On the outermost element returned by the map callback. Putting it on a child inside does nothing.
  - question: Does a key have to be unique across the page?
    answer: No, only among siblings. Two different lists can both use the key "1".
  - question: Why does React warn instead of just working?
    answer: Because without keys it can only guess, and guessing wrongly is silent. The warning is cheap; a row that keeps another row's state is not.
---

A list is just `.map` returning an array of elements.

```react basic.tsx
import { renderToStaticMarkup } from 'react-dom/server';

const fruit = ['apple', 'banana', 'cherry'];

const list = (
  <ul>
    {fruit.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

console.log(renderToStaticMarkup(list));
```

```output
<ul><li>apple</li><li>banana</li><li>cherry</li></ul>
```

No loop syntax, no template directive. It is an array of elements, and React
renders arrays.

## What happens without a key

React still renders it. It also complains.

```react-dom nokey.tsx
export default function List() {
  const items = ['a', 'b'];
  return (
    <ul>
      {items.map((item) => (
        <li>{item}</li>
      ))}
    </ul>
  );
}
```

```output
mount: ab
--- console ---
error: Each child in a list should have a unique "key" prop.

Check the render method of `List`. See https://react.dev/link/warning-keys for more information.
```

The markup came out fine. The warning is the point.

## Why React wants one

React re-renders by comparing the new list with the old one. Without keys it
can only match by **position**: first with first, second with second.

That is fine while the list never changes shape. The moment something is
inserted, removed or reordered, position is the wrong thing to match on.

Keys give React an identity to match on instead.

## The bug

This is the part worth seeing properly. Here is a list where each row holds its
own state, keyed by index, with a button that removes the first row.

```react-dom index-key.tsx
import { useState } from 'react';

function Row({ label }: { label: string }) {
  // Each row owns a counter. This is the state that gets misplaced.
  const [count, setCount] = useState(0);
  return (
    <li>
      {label} clicked {count}
      <button id={`bump-${label}`} onClick={() => setCount(count + 1)}>
        bump
      </button>
    </li>
  );
}

export default function App() {
  const [rows, setRows] = useState(['alpha', 'beta', 'gamma']);
  return (
    <div>
      <button id="drop" onClick={() => setRows(rows.slice(1))}>
        drop first
      </button>
      <ul>
        {rows.map((label, index) => (
          // The index as a key. This is the bug.
          <Row key={index} label={label} />
        ))}
      </ul>
    </div>
  );
}

// Bump beta twice, then remove alpha.
export const clicks = ['#bump-beta', '#bump-beta', '#drop'];
```

```output
mount: drop firstalpha clicked 0bumpbeta clicked 0bumpgamma clicked 0bump
click #bump-beta: drop firstalpha clicked 0bumpbeta clicked 1bumpgamma clicked 0bump
click #bump-beta: drop firstalpha clicked 0bumpbeta clicked 2bumpgamma clicked 0bump
click #drop: drop firstbeta clicked 0bumpgamma clicked 2bump
```

Read the last line. `beta` was bumped twice. Then `alpha` was removed. And the
count of 2 is now on **gamma**.

The counter stayed with slot 1. `beta` moved out of slot 1, and `gamma` moved
into it, so `gamma` inherited a count it never earned.

Now the same component with a key that identifies the item:

```react-dom stable-key.tsx
import { useState } from 'react';

function Row({ label }: { label: string }) {
  const [count, setCount] = useState(0);
  return (
    <li>
      {label} clicked {count}
      <button id={`bump-${label}`} onClick={() => setCount(count + 1)}>
        bump
      </button>
    </li>
  );
}

export default function App() {
  const [rows, setRows] = useState(['alpha', 'beta', 'gamma']);
  return (
    <div>
      <button id="drop" onClick={() => setRows(rows.slice(1))}>
        drop first
      </button>
      <ul>
        {rows.map((label) => (
          // The label identifies the row, so state follows the row.
          <Row key={label} label={label} />
        ))}
      </ul>
    </div>
  );
}

export const clicks = ['#bump-beta', '#bump-beta', '#drop'];
```

```output
mount: drop firstalpha clicked 0bumpbeta clicked 0bumpgamma clicked 0bump
click #bump-beta: drop firstalpha clicked 0bumpbeta clicked 1bumpgamma clicked 0bump
click #bump-beta: drop firstalpha clicked 0bumpbeta clicked 2bumpgamma clicked 0bump
click #drop: drop firstbeta clicked 2bumpgamma clicked 0bump
```

Same clicks, same data, different result. `beta` keeps its count of 2 because
React matched it by name rather than by position.

Compare the two final lines. That difference is the whole lesson.

## Why it works

React needs to answer one question on every re-render: **is this element the
same one as before, or a different one?**

The answer decides everything. Same element means update it in place and keep
its state. Different element means throw the old one away, including its state,
and build a new one.

Without a key, React answers by position. With a key, it answers by key.

So an index key says: "the item in slot 1 is the same item as whatever was in
slot 1 last time." When the list reorders, that statement is false, and React
keeps the state of a row that is no longer there.

A key from the data says: "this is the row for beta." That stays true wherever
beta moves to.

This is also why the key goes on the outermost element from the map. React
compares siblings, and the key has to be on the thing being compared.

## Common mistakes

- **Using the index when the list can change.** Fine for a static list.
  Wrong the moment anything is inserted, removed or sorted.
- **Using `Math.random()` as a key.** A new key every render means React throws
  away and rebuilds every row, every time. State never survives.
- **Putting the key on a child.** It belongs on the element the map returns.
- **Expecting the key to arrive as a prop.** It does not. React consumes it. If
  the component needs the value, pass it again under another name.
- **Ignoring the warning.** It only ever appears when React had to guess.

## Practice

<details><summary>A list of text inputs keyed by index. The user types in the second box, then deletes the first row. What happens?</summary>

The typed text moves to the row above.

It is the same bug as the counter, with one difference that makes it worse:
input text lives in the DOM node, not in React state, so it is not even visible
in your component's code.

```react-dom inputs.tsx
import { useState } from 'react';

export default function App() {
  const [rows, setRows] = useState(['first', 'second', 'third']);
  return (
    <div>
      <button id="drop" onClick={() => setRows(rows.slice(1))}>
        drop first
      </button>
      <ul>
        {rows.map((label, index) => (
          <li key={index}>
            <input id={`in-${label}`} defaultValue={label} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export const clicks = ['#drop'];
// Report the input VALUES too: they live in the DOM node, not in the text.
export const reads = ['#in-first', '#in-second', '#in-third'];
```

```output
mount: drop first | #in-first="first" #in-second="second" #in-third="third"
click #drop: drop first | #in-first=gone #in-second="first" #in-third="second"
```

Look at the second line. The input now labelled `second` contains the text
**"first"**.

React kept the DOM nodes for positions 0 and 1 and deleted the one at the end.
The labels shifted up. The typed text stayed where it was.

That is worse than the counter bug for one reason: input text lives in the DOM
node, not in any state you declared. Nothing in your component's code mentions
it, so there is nothing to inspect when it goes wrong.

The fix is the same: key by something that identifies the row. If your data has
no id, add one when you create the row — not when you render it.

</details>
