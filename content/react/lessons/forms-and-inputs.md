---
title: Forms and controlled inputs
description: What a controlled input is, why typing stops working when you forget onChange, and how to handle several fields without writing a handler for each.
kind: lesson
track: react
block: B · Lists and state
order: 5
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: A controlled input gets its value from state and reports changes back with `onChange`. Give it a `value` and no `onChange` and typing does nothing, because React keeps putting the old value back. Keep one piece of state per form, not per field.
faq:
  - question: What is a controlled input?
    answer: One whose `value` comes from state. React decides what is in the box, and `onChange` is how the box tells you the user wants it changed.
  - question: Why can I not type in my input?
    answer: You passed `value` without `onChange`. Every keystroke re-renders with the old value, so the box never changes.
  - question: What is an uncontrolled input?
    answer: One with no `value` prop. The DOM keeps the text and you read it when you need it, usually with a ref. Simpler, but the value is not in state.
  - question: Do I need a handler for every field?
    answer: No. Keep one object in state and use the input's `name` to decide which key to update.
  - question: Why is my number input giving me a string?
    answer: Input values are always strings. Convert when you read it, and remember an empty box is an empty string, not zero.
---

A controlled input takes its value from state. Two props do the work:

- `value` — what React puts in the box
- `onChange` — how the box tells you the user typed

:::syntax
```javascript
const [name, setName] = useState('');

<input value={name} onChange={(e) => setName(e.target.value)} />
```

State decides what is shown. The handler is the only way it changes.
:::

On this page you will learn:

- how a controlled input actually works
- why forgetting `onChange` freezes the box
- how to handle many fields with one handler
- when an uncontrolled input is the better choice

## A controlled input

```react-dom controlled.tsx
import { useState } from 'react';

export default function NameForm() {
  const [name, setName] = useState('');
  return (
    <div>
      <input id="name" value={name} onChange={(event) => setName(event.target.value)} />
      <span> hello {name || '(nobody)'}</span>
    </div>
  );
}

export const steps = [{ type: ['#name', 'Ada'] }, { type: ['#name', 'Grace'] }];
```

```output
mount: hello (nobody)
type "Ada" into #name: hello Ada
type "Grace" into #name: hello Grace
```

Each keystroke calls `onChange`, which sets state, which re-renders, which puts
the new value in the box. The state and the box can never disagree.

## The frozen input

Leave out `onChange` and typing stops working.

```react-dom frozen.tsx
import { useState } from 'react';

export default function Frozen() {
  const [name] = useState('start');
  return (
    <div>
      {/* value, but nothing to change it. */}
      <input id="name" value={name} readOnly />
      <span> state says {name}</span>
    </div>
  );
}

export const steps = [{ type: ['#name', 'Ada'] }];
```

```output
mount: state says start
type "Ada" into #name: state says start
```

The typing had no effect at all. React re-rendered with `value="start"` and put
it straight back.

:::warning
Without `readOnly`, React also logs a warning about providing `value` with no
`onChange`. Both the warning and the frozen box point at the same mistake: a
`value` prop is a promise that state is in charge.
:::

Here is that warning, with the `readOnly` removed:

```react-dom warned.tsx
import { useState } from 'react';

export default function Warned() {
  const [name] = useState('start');
  return <input id="name" value={name} />;
}
```

```output
mount:
--- console ---
error: You provided a `value` prop to a form field without an `onChange` handler. This will render a read-only field. If the field should be mutable use `defaultValue`. Otherwise, set either `onChange` or `readOnly`.
```

## Many fields, one handler

Do not write a `useState` per field. Keep one object, and use the input's
`name`.

```react-dom many.tsx
import { useState } from 'react';

export default function SignUp() {
  const [form, setForm] = useState({ name: '', email: '' });

  function update(event: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    // A new object, so React sees the change.
    setForm((current) => ({ ...current, [name]: value }));
  }

  return (
    <div>
      <input id="name" name="name" value={form.name} onChange={update} />
      <input id="email" name="email" value={form.email} onChange={update} />
      <span>
        {' '}
        {form.name || '(no name)'} / {form.email || '(no email)'}
      </span>
    </div>
  );
}

export const steps = [
  { type: ['#name', 'Ada'] },
  { type: ['#email', 'ada@example.com'] },
];
```

```output
mount: (no name) / (no email)
type "Ada" into #name: Ada / (no email)
type "ada@example.com" into #email: Ada / ada@example.com
```

One handler, two fields. Adding a third costs one more `<input>` and nothing
else.

:::warning
`setForm({ ...current, [name]: value })` must build a **new** object. Writing
`current[name] = value` then `setForm(current)` changes nothing on screen,
because it is the same object — the identity rule from the state lesson.
:::

## Values are always strings

Even from a number input.

```react-dom numbers.tsx
import { useState } from 'react';

export default function Quantity() {
  const [raw, setRaw] = useState('1');
  const parsed = Number(raw);

  return (
    <div>
      <input id="qty" type="number" value={raw} onChange={(e) => setRaw(e.target.value)} />
      <span>
        {' '}
        typeof {typeof raw} / number {Number.isNaN(parsed) ? 'NaN' : parsed} / total{' '}
        {Number.isFinite(parsed) ? parsed * 10 : 0}
      </span>
    </div>
  );
}

export const steps = [{ type: ['#qty', '3'] }, { type: ['#qty', ''] }];
```

```output
mount: typeof string / number 1 / total 10
type "3" into #qty: typeof string / number 3 / total 30
type "" into #qty: typeof string / number 0 / total 0
```

Typing `3` gives the string `"3"`. Clearing the box gives `""`, and `Number('')`
is `0` — not `NaN`, which catches people out.

| In the box | `e.target.value` | `Number(...)` |
| --- | --- | --- |
| `3` | `"3"` | `3` |
| empty | `""` | `0` |
| `abc` in a `type="number"` | `""` | `0` |
| `1.5` | `"1.5"` | `1.5` |

:::tip
Keep the raw string in state and convert when you use it. Storing the number
means you cannot represent a half-typed value such as `"1."` or an empty box.
:::

## Controlled or uncontrolled

| | Controlled | Uncontrolled |
| --- | --- | --- |
| Where the value lives | React state | The DOM |
| Needs `value` + `onChange` | Yes | No |
| Can validate as you type | Yes | Not easily |
| Can reset or prefill from code | Yes | Awkwardly |
| Re-renders per keystroke | Yes | No |
| Good for | Most forms | A big form you only read on submit |

## Why it works

An `<input>` already has its own state: the DOM keeps whatever the user typed.
React cannot see that.

Passing `value` tells React "I am in charge of this box now". On every render
React sets the element's value to the prop. So if a keystroke does not change
the prop, the next render puts the old text back — which is exactly the frozen
input above.

`onChange` closes the loop. The user types, the handler sets state, the state
changes the prop, the prop changes the box. The DOM is never the source of
truth; it is a copy of state that React keeps in step.

That is also why a half-updated object fails. React compares the new state with
the old by identity, so an edited object looks unchanged, no render happens, and
the box shows the previous value.

## Common mistakes

- **`value` with no `onChange`.** The box freezes and React warns.
- **Editing the form object in place.** Same object, no render, stale box.
- **A `useState` per field.** Fine for two, unmanageable at ten.
- **Storing a number instead of the raw string.** You lose `"1."` and the empty
  box.
- **Forgetting `name` on the input.** The shared handler has nothing to key on.
- **Expecting `onChange` to fire on blur.** In React it fires on every
  keystroke, unlike the DOM event of the same name.

:::keypoints
- `value` puts React in charge; `onChange` is how the box answers back.
- No `onChange` means a frozen input and a warning.
- One object in state plus `name` beats one hook per field.
- Input values are strings, and an empty box converts to `0`.
:::

## Practice

<details><summary>This form updates one field and silently clears the other. Why?</summary>

```react-dom clobber.tsx
import { useState } from 'react';

export default function SignUp() {
  const [form, setForm] = useState({ name: '', email: '' });

  function update(event: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    // The spread is missing.
    setForm({ [name]: value } as { name: string; email: string });
  }

  return (
    <div>
      <input id="name" name="name" value={form.name} onChange={update} />
      <input id="email" name="email" value={form.email} onChange={update} />
      <span>
        {' '}
        name={form.name || '(empty)'} email={form.email || '(empty)'}
      </span>
    </div>
  );
}

export const steps = [
  { type: ['#name', 'Ada'] },
  { type: ['#email', 'ada@example.com'] },
];
```

```output
mount: name=(empty) email=(empty)
type "Ada" into #name: name=Ada email=(empty)
type "ada@example.com" into #email: name=(empty) email=ada@example.com
--- console ---
error: A component is changing a controlled input to be uncontrolled. This is likely caused by the value changing from a defined to undefined, which should not happen. Decide between using a controlled or uncontrolled input element for the lifetime of the component. More info: https://react.dev/link/controlled-components
error: A component is changing an uncontrolled input to be controlled. This is likely caused by the value changing from undefined to a defined value, which should not happen. Decide between using a controlled or uncontrolled input element for the lifetime of the component. More info: https://react.dev/link/controlled-components
```

Typing the email wiped the name.

`setForm({ [name]: value })` replaces the whole object with one that has a
single key. The other field becomes `undefined`, renders as empty, and the data
is gone.

The `as` is doing real damage here: it told the checker the object has both
keys when it has one. Without it, this would not compile.

React noticed too. Look at the two console errors: *changing a controlled
input to be uncontrolled*, then back again. That is React describing exactly
what happened — `form.name` became `undefined`, so the input lost its `value`
prop and stopped being controlled. Those warnings name the bug precisely, and
they are easy to scroll past.

Spread the current state first:

```react-dom clobber-fixed.tsx
import { useState } from 'react';

export default function SignUp() {
  const [form, setForm] = useState({ name: '', email: '' });

  function update(event: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  return (
    <div>
      <input id="name" name="name" value={form.name} onChange={update} />
      <input id="email" name="email" value={form.email} onChange={update} />
      <span>
        {' '}
        name={form.name || '(empty)'} email={form.email || '(empty)'}
      </span>
    </div>
  );
}

export const steps = [
  { type: ['#name', 'Ada'] },
  { type: ['#email', 'ada@example.com'] },
];
```

```output
mount: name=(empty) email=(empty)
type "Ada" into #name: name=Ada email=(empty)
type "ada@example.com" into #email: name=Ada email=ada@example.com
```

Both fields survive. Note the function form of the setter — with two fields
changing in quick succession, reading `form` directly would risk working from a
stale copy.

</details>
