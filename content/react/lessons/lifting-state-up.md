---
title: Lifting state up
description: When two components need the same value, move it to their closest shared parent. How to do it, what it costs, and when to push state back down instead.
kind: lesson
track: react
block: B · State
order: 8
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: If two components need the same value, that value belongs in their closest common parent. The parent holds the state and passes the value down with a callback to change it. Siblings cannot share state directly.
faq:
  - question: Why can two siblings not share state?
    answer: Each component's state is private to it. There is no sideways path between siblings, so a shared value has to live above both of them.
  - question: Where exactly should the state go?
    answer: The closest component that contains every component needing it. Higher than that and you re-render more of the tree than necessary.
  - question: What do I pass down?
    answer: The value, and a function to change it. The child reports what happened; the parent decides what that means.
  - question: Does lifting state cause extra re-renders?
    answer: Yes — the parent and all its children re-render. That is the cost, and why you lift to the closest parent rather than the top.
  - question: When should I push state back down?
    answer: When only one component still uses it. State that has stopped being shared should move back, which removes re-renders for free.
---

Two components need the same value. State is private to one component, so the
value has to live **above** both of them.

:::syntax
```javascript
function Parent() {
  const [value, setValue] = useState('');       // state lives here
  return (
    <>
      <Child value={value} onChange={setValue} />
      <Other value={value} />
    </>
  );
}
```

The value goes down as a prop. The way to change it goes down as a function.
:::

On this page you will learn:

- why siblings cannot see each other's state
- how to lift a value to the right place
- what the extra re-renders cost
- when to move state back down

## The problem

Two inputs that should stay in step, each with its own state.

```react-dom separate.tsx
import { useState } from 'react';

function Field({ id }: { id: string }) {
  // Private to this component.
  const [text, setText] = useState('');
  return <input id={id} value={text} onChange={(e) => setText(e.target.value)} />;
}

export default function App() {
  return (
    <div>
      <Field id="a" />
      <Field id="b" />
      <span> they cannot see each other</span>
    </div>
  );
}

export const steps = [{ type: ['#a', 'hello'] }];
```

```output
mount: they cannot see each other
type "hello" into #a: they cannot see each other
```

Typing into `a` does nothing to `b`. There is no path between them.

## Lifting it

Move the state to the parent and pass it back down.

```react-dom lifted.tsx
import { useState } from 'react';

function Field({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
}) {
  // No state of its own. It reports, the parent decides.
  return <input id={id} value={value} onChange={(e) => onChange(e.target.value)} />;
}

export default function App() {
  const [text, setText] = useState('');
  return (
    <div>
      <Field id="a" value={text} onChange={setText} />
      <Field id="b" value={text} onChange={setText} />
      <span> both say {text || '(empty)'}</span>
    </div>
  );
}

export const steps = [{ type: ['#a', 'hello'] }, { type: ['#b', 'goodbye'] }];
```

```output
mount: both say (empty)
type "hello" into #a: both say hello
type "goodbye" into #b: both say goodbye
```

Typing into either one updates both, because there is only one value.

The child became **controlled**: it has no state, takes a value, and reports
changes. That is the same pattern as an `<input>` itself.

## Choosing where to lift to

Not the top. The closest parent that contains everything needing the value.

```react-dom closest.tsx
import { useState } from 'react';

const renders = { far: 0, near: 0 };

function FarAway() {
  renders.far += 1;
  console.log('unrelated component render', renders.far);
  return <span>unrelated </span>;
}

function Pair() {
  // Lifted only as far as the two components that need it.
  const [on, setOn] = useState(false);
  renders.near += 1;
  console.log('pair render', renders.near);
  return (
    <span>
      <button id="toggle" onClick={() => setOn(!on)}>
        {on ? 'on' : 'off'}
      </button>
      <span> mirror says {on ? 'on' : 'off'}</span>
    </span>
  );
}

export default function App() {
  return (
    <div>
      <FarAway />
      <Pair />
    </div>
  );
}

export const clicks = ['#toggle', '#toggle'];
```

```output
mount: unrelated off mirror says off
click #toggle: unrelated on mirror says on
click #toggle: unrelated off mirror says off
--- console ---
unrelated component render 1
unrelated component render 2
pair render 1
pair render 2
pair render 3
pair render 4
pair render 5
pair render 6
```

`FarAway` rendered twice — once per StrictMode pass at mount — and never
again. The state is below `App`, so toggling does not touch it.

:::warning
Lifting to the top of the app re-renders the whole tree on every change. Lift
to the closest common parent, not the root.
:::

## Pushing state back down

The reverse move matters just as much. If only one component still uses a
value, move it back.

| Situation | Move |
| --- | --- |
| Two components read it | Lift to their closest shared parent |
| Only one reads it now | Push it back into that component |
| Every component reads it | Context, not props |
| The parent only passes it through | Try `children` instead |

## Why it works

State belongs to one component instance. React stores it in that component's
own records, and there is no API for reaching another component's records.

So "sharing" state is always the same move: put it somewhere that is an
ancestor of everyone who needs it, and send it downwards. Data flows one way,
which is why a child gets a *function* rather than write access — the child
says what happened, the parent decides what the new value is.

That one-way flow is what makes a React app traceable. When a value is wrong,
there is exactly one place it is set, and the path to every component reading
it is visible in the tree.

The cost is mechanical: changing state re-renders that component and everything
below it. Lifting a value raises the number of components inside that subtree,
which is why the advice is "the closest common parent" rather than "somewhere
near the top". Pushing state back down when it stops being shared is the same
calculation in reverse.

## Common mistakes

- **Trying to read a sibling's state.** There is no path. Lift it.
- **Lifting to the root by default.** Every change then re-renders everything.
- **Keeping a copy in the child too.** Two sources of truth, which will
  disagree. The child should have none.
- **Passing a setter when the child should not decide.** Pass a named callback
  such as `onSelect`, so the parent owns the meaning.
- **Never pushing state back down.** It accumulates at the top and the app
  slows for no reason.

:::keypoints
- State is private; siblings share through a parent.
- Value down as a prop, change up as a function.
- Lift to the closest common parent, never the root.
- Push it back down when it stops being shared.
:::

## Practice

<details><summary>A child keeps its own copy of a lifted value. What goes wrong?</summary>

```react-dom copy.tsx
import { useState } from 'react';

function Field({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  // A second source of truth, seeded from the prop.
  const [local, setLocal] = useState(value);

  return (
    <input
      id="field"
      value={local}
      onChange={(e) => {
        setLocal(e.target.value);
        onChange(e.target.value);
      }}
    />
  );
}

export default function App() {
  const [text, setText] = useState('start');
  return (
    <div>
      <Field value={text} onChange={setText} />
      <span> parent says {text} </span>
      <button id="reset" onClick={() => setText('start')}>
        reset
      </button>
    </div>
  );
}

export const steps = [{ type: ['#field', 'typed'] }, { click: '#reset' }];
```

```output
mount: parent says start reset
type "typed" into #field: parent says typed reset
click #reset: parent says start reset
```

Look at the last line. The parent says `start` and the box still says `typed`.
They disagree.

`useState(value)` uses the prop only as an **initial** value. Later changes to
the prop are ignored, so resetting the parent does not reach the input.

The fix is to have no local copy at all:

```react-dom copy-fixed.tsx
import { useState } from 'react';

function Field({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  // No state. One source of truth, owned by the parent.
  return <input id="field" value={value} onChange={(e) => onChange(e.target.value)} />;
}

export default function App() {
  const [text, setText] = useState('start');
  return (
    <div>
      <Field value={text} onChange={setText} />
      <span> parent says {text} </span>
      <button id="reset" onClick={() => setText('start')}>
        reset
      </button>
    </div>
  );
}

export const steps = [{ type: ['#field', 'typed'] }, { click: '#reset' }];
```

```output
mount: parent says start reset
type "typed" into #field: parent says typed reset
click #reset: parent says start reset
```

Reset now works, because there is only one value and the input is a view of it.

This is the general rule: **a prop copied into state stops tracking the prop.**
If you need it to follow, do not copy it.

</details>
