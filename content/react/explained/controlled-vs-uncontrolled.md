---
title: Controlled vs uncontrolled inputs
description: Either React owns the input value or the DOM does. How each one reads a form, why the value prop needs onChange, and which to pick for a real form.
kind: concept
track: react
slug: controlled-vs-uncontrolled
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: A controlled input gets its value from state, so React owns it and every keystroke re-renders. An uncontrolled input keeps its own value in the DOM, and you read it when you need it. Controlled when something must react to each keystroke, uncontrolled otherwise.
related:
  - forms-and-inputs
  - controlled-to-uncontrolled
  - ref-vs-state
faq:
  - question: Which is the default?
    answer: Uncontrolled. A plain input with no value prop keeps its own value, exactly as it does without React.
  - question: Why must value come with onChange?
    answer: Because value fixes what the input displays. With no handler, nothing changes the state, so the field appears frozen and React warns about it.
  - question: What is defaultValue for?
    answer: The starting value of an uncontrolled input. Unlike value, it is read once and the DOM takes over afterwards.
  - question: Is controlled slower?
    answer: It re-renders on every keystroke, which is usually nothing. On a large form with heavy children it is measurable, and uncontrolled avoids it entirely.
  - question: Which do React 19 form actions use?
    answer: Uncontrolled. A form action receives FormData, which the browser collects from the DOM, so no state is needed to read the fields.
---

Every input has a value. The only question is who owns it.

```react-dom controlled.tsx
import { useState } from 'react';

export default function Controlled() {
  // React owns the value.
  const [text, setText] = useState('');

  return (
    <div>
      <input id="field" value={text} onChange={(e) => setText(e.target.value)} />
      <span> state says: {text || '(empty)'}</span>
    </div>
  );
}

export const steps = [{ type: ['#field', 'Ada'] }];
export const reads = ['#field'];
```

```output
mount: state says: (empty) | #field=""
type "Ada" into #field: state says: Ada | #field="Ada"
```

The state and the input agree because the state **is** the input. Now the same
field with no `value` prop:

```react-dom uncontrolled.tsx
import { useRef, useState } from 'react';

export default function Uncontrolled() {
  // The DOM owns the value. React does not know what it is.
  const field = useRef<HTMLInputElement>(null);
  const [seen, setSeen] = useState('nothing yet');

  return (
    <div>
      <input id="field" ref={field} defaultValue="" />
      <button id="read" onClick={() => setSeen(field.current?.value ?? '')}>
        read it
      </button>
      <span> React has seen: {seen}</span>
    </div>
  );
}

export const steps = [{ type: ['#field', 'Ada'] }, { click: '#read' }];
export const reads = ['#field'];
```

```output
mount: read it React has seen: nothing yet | #field=""
type "Ada" into #field: read it React has seen: nothing yet | #field="Ada"
click #read: read it React has seen: Ada | #field="Ada"
```

The typing worked identically. The difference is that React knew nothing about
it until something asked.

**The short version**

| | Controlled | Uncontrolled |
| --- | --- | --- |
| Value lives in | **React state** | **The DOM node** |
| Written as | `value` + `onChange` | `defaultValue`, optionally a `ref` |
| Re-renders per keystroke | One | **None** |
| Reading the value | It is already in state | Ask the node, or use `FormData` |
| Validating as you type | Easy | Needs a handler anyway |

:::tip
`value` means React owns it. `defaultValue` means the DOM owns it. Picking one
of those two words is the whole decision.
:::

## value without onChange freezes the field

```react-dom frozen.tsx
export default function Frozen() {
  // value with no handler: the DOM is told the value on every render, and
  // nothing ever changes it.
  return <input id="field" value="fixed" readOnly />;
}

export const steps = [{ type: ['#field', 'Ada'] }];
export const reads = ['#field'];
```

```output
mount:  | #field="fixed"
type "Ada" into #field:  | #field="fixed"
```

Three characters typed and the field still says `fixed`. React re-applies the
value after every keystroke, because `value` is a description of what the input
must show.

Without `readOnly`, React also warns:

```react-dom no-handler.tsx
import { useState } from 'react';

export default function App() {
  const [, force] = useState(0);

  return (
    <div>
      <input id="field" value="fixed" />
      <button id="go" onClick={() => force((n) => n + 1)}>
        re-render
      </button>
    </div>
  );
}

export const clicks = ['#go'];
export const reads = ['#field'];
```

```output
mount: re-render | #field="fixed"
click #go: re-render | #field="fixed"
--- console ---
error: You provided a `value` prop to a form field without an `onChange` handler. This will render a read-only field. If the field should be mutable use `defaultValue`. Otherwise, set either `onChange` or `readOnly`.
```

## Reading a whole form without any state

This is where uncontrolled inputs stop being a compromise. The browser already
collects every field for you.

```react-dom form-data.tsx
export default function Signup() {
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    // Every named field, with no state and no refs.
    console.log('name: ', data.get('name'));
    console.log('email:', data.get('email'));
  }

  return (
    <form id="form" onSubmit={handleSubmit}>
      <input id="name" name="name" defaultValue="" />
      <input id="email" name="email" defaultValue="" />
      <button id="send" type="submit">
        send
      </button>
    </form>
  );
}

export const steps = [
  { type: ['#name', 'Ada'] },
  { type: ['#email', 'ada@example.com'] },
  { click: '#send' },
];
```

```output
mount: send
type "Ada" into #name: send
type "ada@example.com" into #email: send
click #send: send
--- console ---
name:  Ada
email: ada@example.com
```

Two fields, no `useState`, no `useRef`. The `name` attribute is what makes this
work, and it is the attribute people forget when they have only ever written
controlled inputs.

:::note
React 19's form `action` prop is built on exactly this. It hands your function
the same `FormData`, which is why the new form features are uncontrolled by
design.
:::

## Where controlled earns its keep

When something must happen **as** the user types.

```react-dom as-you-type.tsx
import { useState } from 'react';

const names = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper'];

export default function Filter() {
  const [query, setQuery] = useState('');

  // Recalculated on every keystroke, because every keystroke re-renders.
  const matches = names.filter((name) => name.toLowerCase().includes(query.toLowerCase()));

  return (
    <div>
      <input id="q" value={query} onChange={(e) => setQuery(e.target.value)} />
      <span> {matches.length} of {names.length}: {matches.join(', ')}</span>
    </div>
  );
}

export const steps = [{ type: ['#q', 'a'] }, { type: ['#q', 'gra'] }];
export const reads = ['#q'];
```

```output
mount: 3 of 3: Ada Lovelace, Alan Turing, Grace Hopper | #q=""
type "a" into #q: 3 of 3: Ada Lovelace, Alan Turing, Grace Hopper | #q="a"
type "gra" into #q: 1 of 3: Grace Hopper | #q="gra"
```

`a` matched all three names and `gra` matched one, and the count was
recalculated between the two without anything being submitted. An uncontrolled
input could do this with an `onChange` too — at which point it is holding the
value in state and is controlled after all.

## Forcing the value into a shape

The other case for controlled: the state and the field are allowed to differ.

```react-dom uppercase.tsx
import { useState } from 'react';

export default function Code() {
  const [code, setCode] = useState('');

  return (
    <div>
      <input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
      <span> stored: {code || '(empty)'}</span>
    </div>
  );
}

export const steps = [{ type: ['#code', 'ab12'] }];
export const reads = ['#code'];
```

```output
mount: stored: (empty) | #code=""
type "ab12" into #code: stored: AB12 | #code="AB12"
```

The user typed lower case and the field shows upper case. Only a controlled
input can do that, because only a controlled input is redrawn from state after
every keystroke.

## Choosing

| You need | Use |
| --- | --- |
| To filter, search or validate as the user types | Controlled |
| To enable a button based on what is typed | Controlled |
| To transform the text, or cap its length | Controlled |
| To read the values once, on submit | Uncontrolled |
| A React 19 form `action` | Uncontrolled |
| A file input | Uncontrolled — it has no other option |
| A large form that feels slow | Uncontrolled |

A reasonable rule: uncontrolled until something outside the input needs to know
what is in it before the user has finished.

:::warning
Do not switch between the two on the same input. Starting with
`value={undefined}` and later giving it a string makes React change the input
from uncontrolled to controlled, which it warns about — see
[controlled to uncontrolled](/react/errors/controlled-to-uncontrolled/).
Initialise state to `''`, never `undefined`.
:::

:::keypoints
- `value` means React owns the value; `defaultValue` means the DOM does.
- `value` without `onChange` makes the field unresponsive.
- Uncontrolled inputs cost no re-renders and are read via `FormData` or a ref.
- Controlled is for anything that must react to each keystroke.
- Never let an input move between the two.
:::
