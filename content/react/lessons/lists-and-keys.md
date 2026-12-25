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

On this page you will learn:

- how to render a list, and where the `key` goes
- what React does when there is no key
- which values make a good key, and which only look like one
- the bug an index key causes, shown with real state in a real browser

:::syntax
```javascript
<ul>
  {items.map((item) => (
    <li key={item.id}>{item.name}</li>    // key on the OUTERMOST element
  ))}
</ul>
```

The key identifies the row. It is read by React and never reaches the component.
:::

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

:::note
`key` is not a prop. React reads it to match rows between renders and then
removes it, so the component never sees it. If the row itself needs the value,
pass it a second time under another name.
:::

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

The markup came out fine. The warning is the point: React is telling you it had
to guess, not that it failed.

## Why React wants one

React re-renders by comparing the new list with the old one. Without keys it
can only match by **position**: first with first, second with second.

That is fine while the list never changes shape. The moment something is
inserted, removed or reordered, position is the wrong thing to match on.

Keys give React an identity to match on instead.

### What makes a good key

| Key | Safe? | Why |
| --- | --- | --- |
| A database id | Yes | It identifies the row and never changes |
| A unique field, such as a slug | Yes | As long as it really is unique |
| An id generated when the row was created | Yes | Created once, not on every render |
| The array index | Only in a list that never changes | It names a position, not a row |
| `Math.random()` or `Date.now()` | No | A new key every render rebuilds every row |
| Nothing | No | React falls back to position, and warns |

:::note
A key only has to be unique **among its siblings**, not across the page. Two
separate lists can both use the key `1` without any trouble.
:::

### When an index key is safe

| The list | An index key is |
| --- | --- |
| Fixed, and never changes | Fine |
| Only ever appended to at the end | Fine |
| Sorted or filtered | Broken |
| Open to insertion or removal in the middle | Broken |
| Made of rows holding state, input text or focus | Broken, and silently |

:::warning
The last row is the dangerous one. A wrong key does not throw and does not warn
— it quietly hands one row's state to another row. The next section is that
happening.
:::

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

| After dropping `alpha` | Slot 0 | Slot 1 |
| --- | --- | --- |
| The row React draws | `beta` | `gamma` |
| The count that slot kept | 0 | 2 |
| The count the row earned | 2 | 0 |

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

| `key={index}` | `key={label}` |
| --- | --- |
| "Slot 1 holds the same row as last time" | "This is the row for beta" |
| False as soon as the list reorders | True wherever beta moves to |

## Why it works

React needs to answer one question on every re-render: **is this element the
same one as before, or a different one?**

The answer decides everything. Same element means update it in place and keep
its state. Different element means throw the old one away, including its state,
and build a new one.

| React decides | So it | And the row's state |
| --- | --- | --- |
| Same element as before | Updates it in place | survives |
| A different element | Discards the old one and builds a new one | is gone |

Without a key, React answers by position. With a key, it answers by key.

So an index key says: "the item in slot 1 is the same item as whatever was in
slot 1 last time." When the list reorders, that statement is false, and React
keeps the state of a row that is no longer there.

A key from the data says: "this is the row for beta." That stays true wherever
beta moves to.

This is also why the key goes on the outermost element from the map. React
compares siblings, and the key has to be on the thing being compared.

:::tip
If your data has no id, add one when the row is **created** — not when it is
rendered. An id made during render is new on every render, which is the
`Math.random()` mistake wearing a different hat.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| An index key on a list that can change | State, input text and focus stay with the slot, not the row | Key by something that identifies the row |
| `key={Math.random()}` | Every row is destroyed and rebuilt on every render | Generate the id when the row is created |
| The key on a child inside the map | React still matches by position, and still warns | Put it on the element the map returns |
| Expecting `key` to arrive as a prop | It is `undefined` inside the component | Pass the value again under another name |
| Ignoring the key warning | Nothing breaks today; a reorder breaks it silently later | Fix it — the warning only appears when React had to guess |
| Keys unique across the whole page | Needless work | They only have to be unique among siblings |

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

:::keypoints
- A list is `.map` returning an array of elements — there is no loop syntax.
- The key answers one question: is this the same row as last time?
- Key by something that identifies the row, not by where it currently sits.
- An index key is fine for a fixed list and wrong the moment anything moves.
- Same key means the state survives; a changed key throws it away.
- `key` is read by React and never reaches your component as a prop.
:::
