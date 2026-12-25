---
title: useReducer
description: When several pieces of state change together, a reducer puts the rules in one place. How to write one, and when it is simpler than useState.
kind: lesson
track: react
block: B · State
order: 11
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: `useReducer` keeps state in one object and changes it through a function that takes the current state and an action. Use it when several values change together, or when the same update happens from several places.
faq:
  - question: When should I use useReducer instead of useState?
    answer: When several pieces of state change together, when the next value depends on rules rather than one input, or when the same transition is triggered from several places.
  - question: What is an action?
    answer: A plain object describing what happened, usually with a `type`. It is not an instruction to set a value; it is a report of an event.
  - question: Does the reducer have to be pure?
    answer: Yes. React may call it twice in development to check. No fetching, no timers, no mutation of the state you were given.
  - question: Can I keep using useState as well?
    answer: Yes, and you usually should. Put related values in the reducer and leave unrelated ones in their own `useState`.
  - question: Is dispatch stable?
    answer: Yes. React keeps the same `dispatch` function across renders, so it is safe in a dependency array and in a memoised child's props.
---

A reducer is a function that takes the current state and an action, and returns
the next state.

:::syntax
```javascript
function reducer(state, action) {
  switch (action.type) {
    case 'increment': return { ...state, count: state.count + 1 };
    default: return state;
  }
}

const [state, dispatch] = useReducer(reducer, { count: 0 });
dispatch({ type: 'increment' });
```

All the rules live in one function, outside the component.
:::

On this page you will learn:

- what a reducer is, and what an action is
- when it beats several `useState` calls
- why `dispatch` is safe to pass to a memoised child
- when `useState` is still the right answer

## The problem it solves

Three pieces of state that must agree, handled with `useState`:

```react-dom many-states.tsx
import { useState } from 'react';

export default function Form() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function start() {
    // Three calls, and every caller must remember all three.
    setLoading(true);
    setData(null);
    setError(null);
  }

  function succeed() {
    setLoading(false);
    setData('result');
    setError(null);
  }

  function fail() {
    setLoading(false);
    setData(null);
    setError('went wrong');
  }

  return (
    <div>
      <span>
        loading {String(loading)}, data {data ?? '-'}, error {error ?? '-'}{' '}
      </span>
      <button id="start" onClick={start}>
        start
      </button>
      <button id="ok" onClick={succeed}>
        ok
      </button>
      <button id="bad" onClick={fail}>
        bad
      </button>
    </div>
  );
}

export const clicks = ['#start', '#ok', '#bad'];
```

```output
mount: loading false, data -, error - startokbad
click #start: loading true, data -, error - startokbad
click #ok: loading false, data result, error - startokbad
click #bad: loading false, data -, error went wrong startokbad
```

It works. The problem is that nothing stops a fourth function from setting
`loading` and forgetting `error`, leaving an impossible combination on screen.

## The same thing with a reducer

```react-dom reducer.tsx
import { useReducer } from 'react';

type State = { loading: boolean; data: string | null; error: string | null };
type Action = { type: 'start' } | { type: 'ok'; data: string } | { type: 'fail'; error: string };

// Outside the component. Pure, and testable on its own.
function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'start':
      return { loading: true, data: null, error: null };
    case 'ok':
      return { loading: false, data: action.data, error: null };
    case 'fail':
      return { loading: false, data: null, error: action.error };
    default:
      return state;
  }
}

export default function Form() {
  const [state, dispatch] = useReducer(reducer, {
    loading: false,
    data: null,
    error: null,
  });

  return (
    <div>
      <span>
        loading {String(state.loading)}, data {state.data ?? '-'}, error{' '}
        {state.error ?? '-'}{' '}
      </span>
      <button id="start" onClick={() => dispatch({ type: 'start' })}>
        start
      </button>
      <button id="ok" onClick={() => dispatch({ type: 'ok', data: 'result' })}>
        ok
      </button>
      <button id="bad" onClick={() => dispatch({ type: 'fail', error: 'went wrong' })}>
        bad
      </button>
    </div>
  );
}

export const clicks = ['#start', '#ok', '#bad'];
```

```output
mount: loading false, data -, error - startokbad
click #start: loading true, data -, error - startokbad
click #ok: loading false, data result, error - startokbad
click #bad: loading false, data -, error went wrong startokbad
```

Identical output. The difference is that every transition is written once, in
one place, and the component only says *what happened*.

:::tip
Name actions after the **event**, not the setter. `{ type: 'ok' }` describes
what occurred; `{ type: 'setLoadingFalse' }` is just a setter with extra
typing.
:::

## dispatch is stable

Unlike a function you write in the body, `dispatch` is the same function on
every render. That makes it free to pass to a memoised child.

```react-dom stable-dispatch.tsx
import { memo, useReducer } from 'react';

const renders = { child: 0 };

function reducer(count: number, action: { type: 'inc' }): number {
  return action.type === 'inc' ? count + 1 : count;
}

const Controls = memo(function Controls({
  dispatch,
}: {
  dispatch: (action: { type: 'inc' }) => void;
}) {
  renders.child += 1;
  console.log('controls render', renders.child);
  return (
    <button id="inc" onClick={() => dispatch({ type: 'inc' })}>
      add
    </button>
  );
});

export default function Counter() {
  const [count, dispatch] = useReducer(reducer, 0);
  return (
    <div>
      <span>count {count} </span>
      <Controls dispatch={dispatch} />
    </div>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0 add
click #inc: count 1 add
click #inc: count 2 add
--- console ---
controls render 1
controls render 2
```

The child rendered once and stopped, with no `useCallback` anywhere. `dispatch`
never changes, so the memoised child's props never change.

## The reducer must be pure

React calls it twice in development to check.

```react-dom impure.tsx
import { useReducer } from 'react';

let sideEffects = 0;

function reducer(count: number, action: { type: 'inc' }): number {
  // Wrong: a reducer must not do this.
  sideEffects += 1;
  console.log('reducer ran, side effects so far:', sideEffects);
  return action.type === 'inc' ? count + 1 : count;
}

export default function Counter() {
  const [count, dispatch] = useReducer(reducer, 0);
  return (
    <button id="inc" onClick={() => dispatch({ type: 'inc' })}>
      count {count}
    </button>
  );
}

export const clicks = ['#inc'];
```

```output
mount: count 0
click #inc: count 1
--- console ---
reducer ran, side effects so far: 1
reducer ran, side effects so far: 2
```

One click, and the reducer ran more than once. The count is still correct —
React keeps one result — but the side effect happened twice. That doubling is
React telling you the function is not pure.

## Which to use

| Situation | Use |
| --- | --- |
| One independent value | `useState` |
| A form with unrelated fields | `useState` each, or one object |
| Several values that change together | `useReducer` |
| The same transition from several places | `useReducer` |
| Rules you want to unit test | `useReducer` |
| State a memoised child needs to update | `useReducer`, for the stable dispatch |

## Why it works

`useReducer` is `useState` with the update rules moved out of the component.

Internally they are the same machinery: React stores a value, and a call marks
the component for re-render. `useState`'s setter takes the new value directly;
`dispatch` takes a description and asks your function for the new value.

That is why the reducer must be pure. React may call it twice in development,
and may call it again when replaying an update, so it has to be a plain
calculation from `(state, action)` to the next state. A reducer that fetches or
mutates gives a different answer the second time.

`dispatch` is stable for the same reason a `useState` setter is: it does not
close over the current state. It only hands your action to React, which then
calls the reducer with whatever the state is at that moment. Nothing about it
changes between renders, so there is nothing to keep in sync.

## Common mistakes

- **Mutating the state you were given.** `state.count += 1` leaves the same
  object, so nothing re-renders. Return a new one.
- **Side effects in the reducer.** Fetching or logging belongs in a handler or
  an effect.
- **Actions named after setters.** Describe the event, not the assignment.
- **One giant reducer for unrelated state.** Group by what changes together.
- **Reaching for it too early.** Two independent values do not need one.

:::keypoints
- A reducer maps `(state, action)` to the next state.
- Use it when values change together or transitions repeat.
- It must be pure; development calls it twice to check.
- `dispatch` is stable, so memoised children stay memoised.
:::

## Practice

<details><summary>This reducer looks right and the screen never updates. Why?</summary>

```react-dom mutating.tsx
import { useReducer } from 'react';

type State = { items: string[] };

function reducer(state: State, action: { type: 'add'; item: string }): State {
  if (action.type === 'add') {
    // Edits the array and returns the same object.
    state.items.push(action.item);
    return state;
  }
  return state;
}

export default function List() {
  const [state, dispatch] = useReducer(reducer, { items: [] });
  return (
    <div>
      <span>{state.items.length} items </span>
      <button id="add" onClick={() => dispatch({ type: 'add', item: 'x' })}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#add', '#add'];
```

```output
mount: 0 items add
click #add: 0 items add
click #add: 0 items add
```

The count stays at 0 on screen.

`return state` returns the object React already has. React compares the new
state with the old using `===`, sees the same object, and concludes nothing
changed — so there is no re-render.

The items really were added. The screen was never told, exactly like the ref
and the mutated-object cases elsewhere in this track.

Return a new object:

```react-dom mutating-fixed.tsx
import { useReducer } from 'react';

type State = { items: string[] };

function reducer(state: State, action: { type: 'add'; item: string }): State {
  if (action.type === 'add') {
    // A new object, with a new array.
    return { items: [...state.items, action.item] };
  }
  return state;
}

export default function List() {
  const [state, dispatch] = useReducer(reducer, { items: [] });
  return (
    <div>
      <span>{state.items.length} items </span>
      <button id="add" onClick={() => dispatch({ type: 'add', item: 'x' })}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#add', '#add'];
```

```output
mount: 0 items add
click #add: 1 items add
click #add: 2 items add
```

There is a second problem with the broken version, and the `impure` example
above is the evidence for it. That reducer mutates, so it is not pure — and a
non-pure reducer is called twice in development, as the side-effect counter
there shows. Whatever it changes, it changes twice.

So the mutating reducer is wrong twice over: the screen never updates, and the
array grows faster than the clicks. Returning a new object fixes both.

</details>
