---
title: "A component is changing a controlled input to be uncontrolled"
description: An input's value became undefined. The three ways that happens, and why the warning appears long after the mistake that caused it.
kind: error
track: react
slug: controlled-to-uncontrolled
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: An input had a real `value` and then got `undefined`. React treats a `value` of `undefined` as "not controlled", so the input changes category mid-life. Give it `??  ''` or initialise the state properly.
related:
  - each-child-needs-a-unique-key
faq:
  - question: What makes an input controlled?
    answer: Having a `value` prop that is not undefined. React then owns what is in the box. With `undefined`, the DOM owns it instead.
  - question: Why does this warning appear?
    answer: Because the input switched category while mounted. React cannot take over or hand back mid-life without losing track of the value, so it warns.
  - question: What are the usual causes?
    answer: State initialised as undefined, a key missing from a spread object, or an API response that has not arrived yet.
  - question: Is `value={x ?? ''}` the fix?
    answer: It silences the warning and is usually right. Better still is initialising the state to `''` so the value is never undefined in the first place.
  - question: Why did the warning point at the wrong place?
    answer: It fires when the value becomes undefined, which can be several renders after the code that failed to set it.
---

An input's `value` became `undefined`. React reads that as "this input is no
longer controlled".

:::keypoints
- `value={undefined}` means uncontrolled. `value=""` means controlled and empty.
- State initialised as `undefined` is the usual cause.
- So is a missing key after a spread.
- `value={x ?? ''}` silences it; better state silences it properly.
:::

## Cause 1: state starting as undefined

```react-dom undefined-state.tsx
import { useState } from 'react';

export default function Form() {
  // No initial value, so `name` starts as undefined.
  const [name, setName] = useState<string>();

  return (
    <div>
      <input id="name" value={name} onChange={(e) => setName(e.target.value)} />
      <span> name is {JSON.stringify(name)}</span>
    </div>
  );
}

export const steps = [{ type: ['#name', 'Ada'] }];
```

```output
mount: name is
type "Ada" into #name: name is "Ada"
--- console ---
error: A component is changing an uncontrolled input to be controlled. This is likely caused by the value changing from undefined to a defined value, which should not happen. Decide between using a controlled or uncontrolled input element for the lifetime of the component. More info: https://react.dev/link/controlled-components
```

The input started uncontrolled and became controlled the moment anything was
typed. Initialise it and the problem never arises:

```react-dom initialised.tsx
import { useState } from 'react';

export default function Form() {
  // An empty string is a value. The input is controlled from the start.
  const [name, setName] = useState('');

  return (
    <div>
      <input id="name" value={name} onChange={(e) => setName(e.target.value)} />
      <span> name is {JSON.stringify(name)}</span>
    </div>
  );
}

export const steps = [{ type: ['#name', 'Ada'] }];
```

```output
mount: name is ""
type "Ada" into #name: name is "Ada"
```

## Cause 2: a key lost in a spread

This is the version that reaches production, because the first render is fine.

```react-dom lost-key.tsx
import { useState } from 'react';

export default function SignUp() {
  const [form, setForm] = useState({ name: '', email: '' });

  function update(event: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    // No spread, so the other key disappears.
    setForm({ [name]: value } as { name: string; email: string });
  }

  return (
    <div>
      <input id="name" name="name" value={form.name} onChange={update} />
      <input id="email" name="email" value={form.email} onChange={update} />
      <span>
        {' '}
        {JSON.stringify(form)}
      </span>
    </div>
  );
}

export const steps = [{ type: ['#name', 'Ada'] }, { type: ['#email', 'a@b.c'] }];
```

```output
mount: {"name":"","email":""}
type "Ada" into #name: {"name":"Ada"}
type "a@b.c" into #email: {"email":"a@b.c"}
--- console ---
error: A component is changing a controlled input to be uncontrolled. This is likely caused by the value changing from a defined to undefined, which should not happen. Decide between using a controlled or uncontrolled input element for the lifetime of the component. More info: https://react.dev/link/controlled-components
error: A component is changing an uncontrolled input to be controlled. This is likely caused by the value changing from undefined to a defined value, which should not happen. Decide between using a controlled or uncontrolled input element for the lifetime of the component. More info: https://react.dev/link/controlled-components
```

Typing the email replaced the whole object, so `name` became `undefined` and
that input changed category. Note the warning appears on the **second** field's
keystroke, not where the bug is.

```react-dom spread-kept.tsx
import { useState } from 'react';

export default function SignUp() {
  const [form, setForm] = useState({ name: '', email: '' });

  function update(event: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    // Spread first, then override one key.
    setForm((current) => ({ ...current, [name]: value }));
  }

  return (
    <div>
      <input id="name" name="name" value={form.name} onChange={update} />
      <input id="email" name="email" value={form.email} onChange={update} />
      <span>
        {' '}
        {JSON.stringify(form)}
      </span>
    </div>
  );
}

export const steps = [{ type: ['#name', 'Ada'] }, { type: ['#email', 'a@b.c'] }];
```

```output
mount: {"name":"","email":""}
type "Ada" into #name: {"name":"Ada","email":""}
type "a@b.c" into #email: {"name":"Ada","email":"a@b.c"}
```

## The three causes

| Cause | Looks like | Fix |
| --- | --- | --- |
| State with no initial value | `useState<string>()` | `useState('')` |
| A key lost in a spread | `setForm({ [k]: v })` | `{ ...current, [k]: v }` |
| Data not arrived yet | `value={user?.name}` | `value={user?.name ?? ''}` |

:::warning
`value={undefined}` and `value=""` are completely different to React. The
first hands control to the DOM; the second keeps control and shows an empty
box. There is no "no value" option for a controlled input.
:::

## How to fix it

1. Find every `value=` in the component named in the warning.
2. Ask whether that expression can ever be `undefined` — an optional property,
   an unset state, an index lookup.
3. Initialise the state to `''` if you can. Add `?? ''` if you cannot.
4. Check any `setState` that builds a new object for a missing spread.

:::tip
TypeScript catches the first cause if you let it. `useState<string>()` is
`string | undefined`; `useState('')` is `string`. Write the second and the type
makes the bug impossible.
:::
