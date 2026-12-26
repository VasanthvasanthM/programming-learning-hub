---
title: useState vs useReducer
description: Both store state and re-render. When several values have to change together, a reducer puts those rules in one testable function instead of in every handler.
kind: concept
track: react
slug: usestate-vs-usereducer
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: They do the same job. `useState` keeps the rules for changing a value in whichever handler changes it; `useReducer` collects them into one function that takes the old state and an action and returns the new state. Reach for a reducer when several values must change together.
related:
  - use-reducer
  - use-state
  - why-state-looks-one-render-behind
faq:
  - question: Is useReducer faster?
    answer: No. It is the same mechanism underneath, and useState is implemented on top of it. The difference is where the update rules live.
  - question: When should I switch?
    answer: When one event has to change two or three pieces of state together, or when the same change is triggered from several places.
  - question: Does dispatch change between renders?
    answer: No. Both dispatch and a useState setter are stable, so neither needs to be in a dependency array.
  - question: Can I test a reducer?
    answer: Yes, and that is one of its main advantages. It is a plain function of state and action, so it can be called directly with no React involved.
  - question: Do I need Redux for this?
    answer: No. useReducer is built into React and is local to one component. Redux adds a single global store, middleware and devtools on top of the same idea.
---

They are the same feature with the update rules in a different place.

```react-dom same-job.tsx
import { useReducer, useState } from 'react';

function WithState() {
  const [count, setCount] = useState(0);
  return (
    <button id="a" onClick={() => setCount(count + 1)}>
      state {count}
    </button>
  );
}

function WithReducer() {
  const [count, dispatch] = useReducer((n: number) => n + 1, 0);
  return (
    <button id="b" onClick={() => dispatch()}>
      reducer {count}
    </button>
  );
}

export default function App() {
  return (
    <div>
      <WithState />
      <span> </span>
      <WithReducer />
    </div>
  );
}

export const clicks = ['#a', '#b', '#b'];
```

```output
mount: state 0 reducer 0
click #a: state 1 reducer 0
click #b: state 1 reducer 1
click #b: state 1 reducer 2
```

Identical behaviour, which is the point: for a single number there is no
advantage either way. Use `useState`.

**The short version**

| | `useState` | `useReducer` |
| --- | --- | --- |
| Update rules live in | Each handler | One reducer function |
| A handler says | **What the new value is** | **What happened** |
| Good for | One value, simple changes | Several values changing together |
| Testable without React | No | **Yes** |
| Stable identity | The setter | `dispatch` |

:::tip
A setter call says *what to store*. A dispatch says *what happened*. That
difference is the whole reason to prefer one over the other.
:::

## Where a reducer earns its place

Three values that must move together: loading, error and data. With
`useState` the rules are spread across every handler, and any handler that
forgets one leaves the component in a state that should not exist — loading
and an error at the same time.

```react-dom together.tsx
import { useReducer } from 'react';

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; data: string }
  | { status: 'failed'; error: string };

type Action =
  | { type: 'started' }
  | { type: 'succeeded'; data: string }
  | { type: 'failed'; error: string };

// Every legal transition, in one place.
function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'started':
      return { status: 'loading' };
    case 'succeeded':
      return { status: 'done', data: action.data };
    case 'failed':
      return { status: 'failed', error: action.error };
    default:
      return state;
  }
}

export default function Loader() {
  const [state, dispatch] = useReducer(reducer, { status: 'idle' });

  function load() {
    dispatch({ type: 'started' });
    setTimeout(() => dispatch({ type: 'succeeded', data: 'the answer' }), 10);
  }

  return (
    <div>
      <button id="go" onClick={load}>
        load
      </button>
      <span> status: {state.status}</span>
      {state.status === 'done' && <span> data: {state.data}</span>}
    </div>
  );
}

export const steps = [{ click: '#go' }, { wait: 150 }];
```

```output
mount: load status: idle
click #go: load status: loading
after waiting 150ms: load status: done data: the answer
```

There is no way to reach "loading **and** failed" here, because the reducer
returns a whole new state rather than patching one field. The impossible
combinations stop existing.

## A reducer is a plain function

This is the part that is easy to miss. A reducer needs no component, no
render and no browser, so it can be called directly.

```react reducer-alone.tsx
type State = { count: number; history: number[] };
type Action = { type: 'add'; by: number } | { type: 'undo' };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'add':
      return { count: state.count + action.by, history: [...state.history, state.count] };
    case 'undo': {
      const previous = state.history.at(-1);
      if (previous === undefined) return state;
      return { count: previous, history: state.history.slice(0, -1) };
    }
    default:
      return state;
  }
}

// No React. Just a function being called with values.
let state: State = { count: 0, history: [] };
state = reducer(state, { type: 'add', by: 5 });
state = reducer(state, { type: 'add', by: 3 });
console.log('after two adds:', state);

state = reducer(state, { type: 'undo' });
console.log('after undo:     ', state);

console.log('undo on empty is a no-op:', reducer({ count: 0, history: [] }, { type: 'undo' }));
```

```output
after two adds: { count: 8, history: [ 0, 5 ] }
after undo:      { count: 5, history: [ 0 ] }
undo on empty is a no-op: { count: 0, history: [] }
```

That is a unit test with no test runner, no rendering library and nothing
mocked. Undo is three lines and provably correct, which is not an argument
`useState` can make.

:::note
Notice the reducer never mutates. It returns new objects and new arrays every
time, which is what lets React compare the old state with the new one and
decide whether to re-render.
:::

## Both setters are stable

Neither `dispatch` nor a `useState` setter changes between renders, so
neither belongs in a dependency array. An ordinary function defined in the
component body is the opposite, and is included below to prove the check is
capable of saying no.

```react-dom stable.tsx
import { useEffect, useReducer, useRef, useState } from 'react';

export default function App() {
  const [renders, force] = useState(0);
  const [, setCount] = useState(0);
  const [, dispatch] = useReducer((n: number) => n + 1, 0);

  // A fresh function on every render, as a control: if the comparison below
  // could not tell the difference, this one would say true as well.
  const inline = () => {};

  // Whatever the FIRST render produced, kept across all the later ones.
  const first = useRef({ setCount, dispatch, inline });

  useEffect(() => {
    if (renders === 0) return;
    console.log('render', renders, 'setter unchanged:  ', first.current.setCount === setCount);
    console.log('render', renders, 'dispatch unchanged:', first.current.dispatch === dispatch);
    console.log('render', renders, 'inline unchanged:  ', first.current.inline === inline);
  });

  return (
    <button id="go" onClick={() => force((n) => n + 1)}>
      re-render
    </button>
  );
}

export const clicks = ['#go', '#go'];
```

```output
mount: re-render
click #go: re-render
click #go: re-render
--- console ---
render 1 setter unchanged:   true
render 1 dispatch unchanged: true
render 1 inline unchanged:   false
render 2 setter unchanged:   true
render 2 dispatch unchanged: true
render 2 inline unchanged:   false
```

The same comparison, run three times: twice it says the function is the one
from the first render, and once it says no. React guarantees the first two.

## Choosing

| Your situation | Use |
| --- | --- |
| One value, changed in one or two places | `useState` |
| A boolean, a string, a number | `useState` |
| Several values that must change together | `useReducer` |
| The same change triggered from many handlers | `useReducer` |
| States that must not combine (loading **and** error) | `useReducer` |
| Update logic you want to test on its own | `useReducer` |
| State shared across distant components | Either, plus context |

The honest default is `useState` until a handler starts setting three things
at once, or until you write the same sequence of setter calls twice. Those
are the two signals.

:::keypoints
- Both store state and re-render; the difference is where the rules live.
- A setter says what the new value is; a dispatch says what happened.
- A reducer returns whole new state, so impossible combinations stop existing.
- A reducer is a plain function, so it can be tested without React.
- `dispatch` and `useState` setters are both stable across renders.
:::
