---
title: Form actions and the React 19 hooks
description: useActionState, useFormStatus and useOptimistic. How a form action replaces a submit handler, and why an optimistic update must sit inside one.
kind: lesson
track: react
block: D · Data and structure
order: 22
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: A form's `action` prop takes a function that receives the `FormData`. `useActionState` gives you its result and a pending flag, `useFormStatus` lets a child read that pending state, and `useOptimistic` shows the hoped-for result immediately.
faq:
  - question: What does the action prop do?
    answer: It takes a function instead of a URL. React calls it with the form's `FormData`, inside a transition, so pending state works without any wiring.
  - question: What does useActionState return?
    answer: Three things — the last result, a wrapped action to pass to the form, and a pending flag that is true while the action runs.
  - question: Why useFormStatus instead of the pending flag?
    answer: Because a submit button is usually a separate component. `useFormStatus` lets it read the surrounding form's state without the flag being passed down.
  - question: What is an optimistic update?
    answer: Showing the result you expect before the server confirms it, then replacing it with the real answer. `useOptimistic` manages both states.
  - question: Why did React warn about my optimistic update?
    answer: Because it happened outside a transition or action. An optimistic value only has meaning while something is pending, so React requires one.
---

React 19 lets a `<form>` take a **function** as its `action`.

```text
<form action={fn}>   ->   fn(formData) runs on submit, inside a transition
```

That one change is what makes the three hooks on this page work.

:::syntax
```javascript
const [result, submitAction, isPending] = useActionState(handler, initial);

<form action={submitAction}>...</form>
```

The handler receives `(previousResult, formData)` and returns the next result.
:::

On this page you will learn:

- how an action replaces a submit handler
- what `useActionState` gives you
- how a child button reads the pending state
- why an optimistic update must be inside an action

## useActionState

```react-dom action-state.tsx
import { useActionState } from 'react';

export default function SaveForm() {
  const [message, submitAction, isPending] = useActionState(
    async (_previous: string, formData: FormData) => {
      const name = String(formData.get('name') ?? '');
      // Stands in for a request.
      await new Promise((resolve) => setTimeout(resolve, 10));
      return 'saved ' + name;
    },
    'nothing yet',
  );

  return (
    <div>
      <form action={submitAction}>
        <input id="name" name="name" defaultValue="Ada" />
        <button id="save" type="submit">
          save
        </button>
      </form>
      <span>
        {' '}
        result "{message}", pending {String(isPending)}
      </span>
    </div>
  );
}

export const steps = [{ click: '#save' }, { wait: 60 }];
```

```output
mount: save result "nothing yet", pending false
click #save: save result "nothing yet", pending true
after waiting 60ms: save result "saved Ada", pending false
```

Three states in one output: the initial value, `pending true` while the action
runs, and the result when it settles.

No `onSubmit`, no `preventDefault`, no `useState` for loading. The action and
the pending flag come together.

:::note
The handler's first argument is the **previous result**. That is what makes it
a reducer for form submissions: each run receives what the last one returned.
:::

## useFormStatus

A submit button is usually its own component, and passing `isPending` down to
it is exactly the prop drilling that context exists to avoid.

```react-dom form-status.tsx
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';

// A separate component. It takes no props at all.
function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button id="save" type="submit">
      {pending ? 'saving...' : 'save'}
    </button>
  );
}

export default function SaveForm() {
  const [message, submitAction] = useActionState(
    async (_previous: string, formData: FormData) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return 'saved ' + String(formData.get('name') ?? '');
    },
    'nothing yet',
  );

  return (
    <div>
      <form action={submitAction}>
        <input id="name" name="name" defaultValue="Ada" />
        <SubmitButton />
      </form>
      <span> result "{message}"</span>
    </div>
  );
}

export const steps = [{ click: '#save' }, { wait: 60 }];
```

```output
mount: save result "nothing yet"
click #save: saving... result "nothing yet"
after waiting 60ms: save result "saved Ada"
```

The button said `saving...` while the action ran, and it reads no props to do
it.

:::warning
`useFormStatus` is imported from **react-dom**, not react, and it only works in
a component *inside* the form. Call it in the component that renders the
`<form>` and `pending` is always false.
:::

## useOptimistic

Show the expected result straight away, then let the real one replace it.

```react-dom optimistic.tsx
import { useActionState, useOptimistic, useState } from 'react';

export default function Items() {
  const [items, setItems] = useState<string[]>([]);

  // A second view of `items` with the pending item added.
  const [shown, addOptimistic] = useOptimistic(items, (current: string[], next: string) => [
    ...current,
    next + ' (saving)',
  ]);

  const [, submitAction] = useActionState(async (_previous: null, formData: FormData) => {
    const text = String(formData.get('text') ?? '');
    // Shown immediately, inside the action.
    addOptimistic(text);
    await new Promise((resolve) => setTimeout(resolve, 20));
    setItems((current) => [...current, text]);
    return null;
  }, null);

  return (
    <div>
      <form action={submitAction}>
        <input id="text" name="text" defaultValue="milk" />
        <button id="add" type="submit">
          add
        </button>
      </form>
      <span> list: {shown.join(' | ') || '(empty)'}</span>
    </div>
  );
}

export const steps = [{ click: '#add' }, { wait: 10 }, { wait: 80 }];
```

```output
mount: add list: (empty)
click #add: add list: milk (saving)
after waiting 10ms: add list: milk (saving)
after waiting 80ms: add list: milk
```

Read the middle lines. `milk (saving)` appeared immediately, then was replaced
by the real `milk` once the action finished.

### It must be inside an action

Call it outside one and React says so.

```react-dom optimistic-outside.tsx
import { useOptimistic, useState } from 'react';

export default function Items() {
  const [items, setItems] = useState<string[]>([]);
  const [shown, addOptimistic] = useOptimistic(items, (current: string[], next: string) => [
    ...current,
    next + ' (saving)',
  ]);

  return (
    <div>
      <button
        id="add"
        onClick={() => {
          // A plain handler, not an action and not a transition.
          addOptimistic('milk');
          setItems((current) => [...current, 'milk']);
        }}
      >
        add
      </button>
      <span> list: {shown.join(' | ') || '(empty)'}</span>
    </div>
  );
}

export const steps = [{ click: '#add' }, { wait: 60 }];
```

```output
mount: add list: (empty)
click #add: add list: milk | milk (saving)
after waiting 60ms: add list: milk
--- console ---
error: An optimistic state update occurred outside a transition or action. To fix, move the update to an action, or wrap with startTransition.
```

Two things happened, and the first is visible on screen: the list shows
`milk | milk (saving)` — **both** the real item and the optimistic one, at the
same time.

Outside an action there is no pending window for the optimistic value to cover,
so React has no moment at which to discard it. It sits alongside the real value
instead of standing in for it.

React also says so directly: *An optimistic state update occurred outside a
transition or action.* Move it into the action, and the duplicate disappears
because the optimistic view is thrown away the instant the real one lands.

## The four pieces

| Hook | From | Gives you |
| --- | --- | --- |
| `action={fn}` | JSX | A submit handler that receives `FormData` |
| `useActionState` | react | The last result, a wrapped action, a pending flag |
| `useFormStatus` | **react-dom** | The surrounding form's pending state |
| `useOptimistic` | react | A value showing the expected result while pending |

:::tip
Start with `action` and `useActionState`. Add `useFormStatus` only when the
button is a separate component, and `useOptimistic` only when the wait is long
enough for a user to notice.
:::

## Why it works

A form action is an ordinary function that React calls inside a **transition**.

That single fact is what the rest is built on. Because the work happens in a
transition, React already knows when it starts and when it finishes — so a
pending flag needs no `useState`, and `useFormStatus` can read that state from
anywhere inside the form.

`useActionState` is a reducer whose action is a form submission. The handler
receives the previous result and the new `FormData`, and returns the next
result, which is why validation errors are easy: return them, and the next
render has them.

`useOptimistic` only has meaning inside that window. It gives you a second view
of a value, with your update applied, and React keeps that view until the
pending work ends — then throws it away and shows the real value. Outside a
transition there is no window, nothing to discard, and nothing to be optimistic
about. Hence the warning.

## Common mistakes

- **`useFormStatus` in the form's own component.** It reads the form *above*
  it, so there must be one.
- **Importing it from react.** It comes from `react-dom`.
- **An optimistic update in a plain handler.** React warns; move it into the
  action.
- **Reaching for `onSubmit` out of habit.** `action` gives you the pending
  state for free.
- **Forgetting `name` on the inputs.** `FormData` is keyed by it.

:::keypoints
- `action={fn}` runs your function with the FormData, in a transition.
- `useActionState` returns result, action, pending.
- `useFormStatus` is from react-dom and must be inside the form.
- `useOptimistic` only works inside an action or transition.
:::

## Practice

<details><summary>A validation error needs to survive the submit. Where does it go?</summary>

```react-dom validate.tsx
import { useActionState } from 'react';

type Result = { ok: boolean; message: string };

export default function SignUp() {
  const [result, submitAction, isPending] = useActionState(
    async (_previous: Result, formData: FormData): Promise<Result> => {
      const email = String(formData.get('email') ?? '');
      await new Promise((resolve) => setTimeout(resolve, 10));

      // The error is a RETURN VALUE, not state you have to manage.
      if (!email.includes('@')) {
        return { ok: false, message: 'that is not an email address' };
      }
      return { ok: true, message: 'welcome ' + email };
    },
    { ok: true, message: 'fill it in' },
  );

  return (
    <div>
      <form action={submitAction}>
        <input id="email" name="email" defaultValue="not-an-email" />
        <button id="go" type="submit">
          sign up
        </button>
      </form>
      <span>
        {' '}
        {result.ok ? 'ok' : 'error'}: {result.message}, pending{' '}
        {String(isPending)}
      </span>
    </div>
  );
}

export const steps = [
  { click: '#go' },
  { wait: 60 },
  { type: ['#email', 'ada@example.com'] },
  { click: '#go' },
  { wait: 60 },
];
```

```output
mount: sign up ok: fill it in, pending false
click #go: sign up ok: fill it in, pending true
after waiting 60ms: sign up error: that is not an email address, pending false
type "ada@example.com" into #email: sign up error: that is not an email address, pending false
click #go: sign up error: that is not an email address, pending true
after waiting 60ms: sign up ok: welcome ada@example.com, pending false
```

The error is the action's **return value**. No `useState` for it, no effect to
clear it, and it cannot get out of step with the submission that produced it.

Follow the output: the bad address returns an error, then a valid one returns
success, and the message is replaced rather than accumulated.

That is the real advantage of `useActionState` over a hand-rolled `onSubmit`.
With separate state for `error`, `success` and `loading`, every submission has
to remember to clear the other two — the exact problem the reducer lesson is
about, arriving in a form.

</details>
