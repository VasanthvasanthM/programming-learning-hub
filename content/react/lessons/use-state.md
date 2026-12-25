---
title: useState
description: How state actually works, why a plain variable does nothing, why two updates in a row only count once, and when to pass a function to the setter.
kind: lesson
track: react
block: B · Lists and state
order: 4
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-24
answer: `useState` gives you a value and a setter. Calling the setter tells React to render again with the new value. A plain variable changes nothing, because nothing tells React to look. Inside one event the value does not change, so two increments in a row only count once.
faq:
  - question: Why does changing a normal variable do nothing?
    answer: Because nothing tells React to render again. The variable changes, the screen does not, and the next render resets it anyway.
  - question: Why did my two increments only add one?
    answer: Both read the same value. Inside one event handler the state variable does not change, so `setCount(count + 1)` twice sets the same number twice.
  - question: When should I pass a function to the setter?
    answer: Whenever the new value depends on the old one. `setCount(c => c + 1)` reads the latest value instead of the one captured at render.
  - question: Is the setter asynchronous?
    answer: The value does not change in the current function. React schedules a re-render, and the new value appears in the next one.
  - question: Can I keep an object in state?
    answer: Yes, but replace it rather than editing it. React compares by identity, so an edited object looks unchanged.
---

`useState` gives you two things: a value, and a function that changes it.

On this page you will learn:

- what the two things `useState` returns actually are
- why a plain variable changes nothing on screen
- why two increments in one event only count once
- when to pass a function to the setter instead of a value
- why editing an object in state shows nothing

:::syntax
```javascript
const [count, setCount] = useState(0);
```

A value and a setter, in that order. The argument is the value for the first
render only.
:::

```react-dom counter.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button id="inc" onClick={() => setCount(count + 1)}>
      clicked {count} times
    </button>
  );
}

export const clicks = ['#inc', '#inc', '#inc'];
```

```output
mount: clicked 0 times
click #inc: clicked 1 times
click #inc: clicked 2 times
click #inc: clicked 3 times
```

Three real clicks in a real browser, three renders.

| The piece | What it is |
| --- | --- |
| `useState(0)` | The starting value. Read on the first render, ignored after that |
| `count` | A copy of the value as it was when **this** render started |
| `setCount` | Records a new value, and asks React to render again |

:::note
The name of each half is yours to pick, but `[thing, setThing]` is the
convention every React code base follows. It is worth matching.
:::

## A plain variable does nothing

This is the first thing everyone tries.

```react-dom plain.tsx
export default function Broken() {
  // Not state. Just a variable.
  let count = 0;
  return (
    <button
      id="inc"
      onClick={() => {
        count = count + 1;
        console.log('the variable is now', count);
      }}
    >
      clicked {count} times
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: clicked 0 times
click #inc: clicked 0 times
click #inc: clicked 0 times
--- console ---
the variable is now 1
the variable is now 2
```

Look carefully. The variable **did** change — the console says 1, then 2. The
screen never moved.

Two reasons, and both matter:

1. Nothing told React to render again. Changing a variable is not a signal.
2. Even if something had, `let count = 0` runs on every render, so it would be
   back to 0 immediately.

| Compared on | A plain variable | State |
| --- | --- | --- |
| Survives to the next render | No — the line runs again | Yes, React stores it outside your function |
| Changing it starts a render | No | Yes, that is the setter's second job |
| Where it lives | In the function call | In React's records for this component |

State solves both. React keeps the value between renders, and the setter is the
signal.

## Two updates in a row

Here is the one that catches everybody.

```react-dom twice.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button
      id="inc"
      onClick={() => {
        // Both of these read the same `count`.
        setCount(count + 1);
        setCount(count + 1);
      }}
    >
      clicked {count} times
    </button>
  );
}

export const clicks = ['#inc'];
```

```output
mount: clicked 0 times
click #inc: clicked 1 times
```

One click, two `setCount` calls, and the count is **1**.

`count` is a number captured when this render happened. It is `0`, and it stays
`0` for the whole handler. So both calls say "set it to 1".

:::warning
`count` cannot change in the middle of your handler. It is a `const` belonging
to one render, so `setCount(count + 1)` twice is `setCount(1)` twice.
:::

Pass a function instead and each update receives the latest value:

```react-dom updater.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button
      id="inc"
      onClick={() => {
        setCount((c) => c + 1);
        setCount((c) => c + 1);
      }}
    >
      clicked {count} times
    </button>
  );
}

export const clicks = ['#inc'];
```

```output
mount: clicked 0 times
click #inc: clicked 2 times
```

Same click, same two calls, and now the count is **2**.

The rule: **if the new value depends on the old one, pass a function.**

| Form | What it reads | Use it when |
| --- | --- | --- |
| `setCount(5)` | nothing | The new value is independent of the old |
| `setCount(count + 1)` | `count`, frozen at this render | There is only one update per event |
| `setCount((c) => c + 1)` | The latest value, including earlier updates in this event | The new value depends on the old |

:::tip
When in doubt, use the function form. It is never wrong — it reads the latest
value whether or not anything else has already updated it in this event.
:::

## Objects and arrays

State compares by identity. Editing an object leaves it the same object, so
React sees no change.

:::syntax
```javascript
setUser({ ...user, visits: user.visits + 1 });   // a NEW object
```

Replace it. Never edit the one you were handed.
:::

```react-dom mutate.tsx
import { useState } from 'react';

export default function Profile() {
  const [user, setUser] = useState({ name: 'Ada', visits: 0 });
  return (
    <div>
      <span>
        {user.name} has {user.visits} visits
      </span>
      <button
        id="bad"
        onClick={() => {
          // Editing in place. Same object, so React sees nothing.
          user.visits = user.visits + 1;
          setUser(user);
        }}
      >
        bad
      </button>
      <button
        id="good"
        onClick={() => setUser({ ...user, visits: user.visits + 1 })}
      >
        good
      </button>
    </div>
  );
}

export const clicks = ['#bad', '#bad', '#good'];
```

```output
mount: Ada has 0 visitsbadgood
click #bad: Ada has 0 visitsbadgood
click #bad: Ada has 0 visitsbadgood
click #good: Ada has 3 visitsbadgood
```

Two clicks of `bad` changed nothing on screen. One click of `good` jumped
straight to 3 — because the edits really did happen, React just never
re-rendered to show them.

That is the worst kind of bug: the data is right and the screen is stale, so
the next unrelated render suddenly reveals changes from minutes ago.

Every update to an object or array in state follows the same shape: build a new
one.

| To | Instead of | Write |
| --- | --- | --- |
| Add to an array | `items.push(x)` | `setItems([...items, x])` |
| Remove by index | `items.splice(i, 1)` | `setItems(items.filter((_, n) => n !== i))` |
| Sort or reverse | `items.sort()` | `setItems([...items].sort())` |
| Change one field | `user.name = 'Ada'` | `setUser({ ...user, name: 'Ada' })` |
| Change a nested field | `user.address.city = 'Rome'` | `setUser({ ...user, address: { ...user.address, city: 'Rome' } })` |

:::warning
`push`, `pop`, `sort`, `reverse` and `splice` all change the array in place and
hand back something useless for this purpose. Spread first, then call them on
the copy.
:::

## Why it works

React stores your state outside the function, in its own records for that
component.

When it renders, it hands you the current value. Your function runs, returns a
description, and finishes. The local variable `count` is gone. On the next
render React hands you the value again — the new one, if it changed.

So `count` is not a live reference to anything. It is **a copy of what the value
was when this render started.** That single sentence explains the two-updates
bug entirely: inside one handler there is only one render, so only one value.

| At this moment | `count` is |
| --- | --- |
| During this render | the value React handed you |
| On the line after `setCount` | still exactly that value |
| Inside an updater function | the latest, with earlier updates applied |
| In the next render | the new value |

The setter does two jobs. It records the new value, and it marks the component
as needing another render. A plain variable does neither.

The identity rule is the same story from the other side. To decide whether
anything changed, React compares the new value with the old one with `===`. Two
references to one edited object are equal, so nothing changed, so nothing
renders.

### State or a plain value?

Not everything belongs in state.

| The value | Where it belongs |
| --- | --- |
| Changes, and the screen must follow | State |
| Can be worked out from other state or props | Computed during render |
| Changes, but the screen does not care | A ref, not state |
| Never changes | A constant outside the component |

Derived data in state is the commonest of these mistakes: it gives you two
copies of one fact, and a bug the day they disagree.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading the value right after setting it | You get the old value — it belongs to this render | Work out the new value yourself, or read it in the updater |
| `setCount(count + 1)` twice in one event | Both read the same number, so it goes up by one | `setCount((c) => c + 1)` |
| Editing an object or array in state | The identity is unchanged, so nothing re-renders | Build a new object or array |
| Keeping derived data in state | Two copies of one fact, and a bug when they disagree | Compute it during render |
| Calling a hook inside a condition or a loop | React matches hooks by call order, and the order shifts | Call every hook unconditionally, at the top |
| Passing a function as the initial value | React calls it as a lazy initialiser, not as state | `useState(() => fn)` when you really want to store `fn` |

## Practice

<details><summary>A click handler sets state, then reads it on the next line. What does it log?</summary>

```react-dom read-after.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button
      id="inc"
      onClick={() => {
        setCount(count + 1);
        console.log('right after setCount, count is', count);
        setCount((c) => {
          console.log('inside the updater, c is', c);
          return c + 1;
        });
      }}
    >
      count is {count}
    </button>
  );
}

export const clicks = ['#inc'];
```

```output
mount: count is 0
click #inc: count is 2
--- console ---
right after setCount, count is 0
inside the updater, c is 1
inside the updater, c is 1
```

It logs `0`.

`count` is a const from this render. Nothing in the handler can change it — not
the setter, not time passing. The next render gets a new `count`; this one
never does.

The updater function sees `1`, because by then the first update has been
applied. That is exactly why the function form exists.

Note the final count is **2**: one from `setCount(count + 1)` and one from the
updater. Had both been the plain form, it would be 1.

One more thing in that output: `inside the updater, c is 1` appears **twice**,
and the count still only went up by one. React called your updater twice on
purpose. It does that in development to catch updaters that are not pure — if
yours logs, fetches, or changes something outside itself, you will see it
happen twice and know. Only one result is kept.

If you need the new value in the handler, work it out yourself:

```react-dom computed.tsx
import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button
      id="inc"
      onClick={() => {
        const next = count + 1;
        setCount(next);
        console.log('next is', next);
      }}
    >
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
next is 1
next is 2
```

</details>

:::keypoints
- `useState` returns a value and a setter; the argument is only the first render's value.
- The value is a copy belonging to this render — nothing in your handler can change it.
- The setter does two jobs: it records the new value and it asks for a render.
- If the new value depends on the old one, pass a function to the setter.
- React compares with `===`, so an edited object looks unchanged. Replace it.
- A plain variable does neither job, which is why it changes nothing on screen.
:::
