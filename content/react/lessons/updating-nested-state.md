---
title: Updating nested state
description: Why editing a nested object changes nothing on screen, how to copy only the path you are changing, and the array methods that mutate without telling you.
kind: lesson
track: react
block: B · State
order: 8
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: React compares state by identity, so you must replace the objects on the path you are changing, not edit them. Spread each level down to the value, and use array methods that return a new array rather than changing the old one.
faq:
  - question: Why does editing a nested value not re-render?
    answer: The top-level object is still the same object, so `===` says nothing changed. React compares the reference, not the contents.
  - question: Do I have to copy the whole tree?
    answer: No. Only the objects on the path from the root to the value you are changing. Everything else can be shared.
  - question: Which array methods mutate?
    answer: push, pop, shift, unshift, splice, sort and reverse. Each changes the array in place and returns nothing useful for state.
  - question: What should I use instead?
    answer: Spread for adding, filter for removing, map for changing one item, and toSorted or a copy before sort for ordering.
  - question: Is there an easier way for deep state?
    answer: Yes — flatten the shape, or use a library such as Immer. Deeply nested state is usually a sign the shape is wrong.
---

React decides whether state changed by comparing the **reference**, not the
contents.

So editing something inside an object leaves the object the same, and nothing
re-renders.

:::syntax
```javascript
// Wrong: same object
state.user.name = 'Ada';
setState(state);

// Right: new objects down the path
setState({ ...state, user: { ...state.user, name: 'Ada' } });
```
:::

On this page you will learn:

- why a nested edit is invisible to React
- how to copy only the path you are changing
- which array methods mutate
- when the shape itself is the problem

## The invisible edit

```react-dom mutate.tsx
import { useState } from 'react';

export default function Profile() {
  const [user, setUser] = useState({ name: 'Ada', address: { city: 'London' } });

  return (
    <div>
      <span>
        {user.name} in {user.address.city}{' '}
      </span>
      <button
        id="bad"
        onClick={() => {
          // Edits the nested object and hands back the same top-level one.
          user.address.city = 'Paris';
          setUser(user);
          console.log('the data now says', user.address.city);
        }}
      >
        bad
      </button>
    </div>
  );
}

export const clicks = ['#bad', '#bad'];
```

```output
mount: Ada in London bad
click #bad: Ada in London bad
click #bad: Ada in London bad
--- console ---
the data now says Paris
the data now says Paris
```

The console proves the data changed to Paris. The screen still says London.

## Copying the path

You only need new objects from the root down to what you are changing.

```react-dom spread.tsx
import { useState } from 'react';

export default function Profile() {
  const [user, setUser] = useState({
    name: 'Ada',
    address: { city: 'London', postcode: 'E1' },
  });

  return (
    <div>
      <span>
        {user.name} in {user.address.city} {user.address.postcode}{' '}
      </span>
      <button
        id="move"
        onClick={() =>
          setUser({
            // New top-level object...
            ...user,
            // ...and a new address, with one field changed.
            address: { ...user.address, city: 'Paris' },
          })
        }
      >
        move
      </button>
    </div>
  );
}

export const clicks = ['#move'];
```

```output
mount: Ada in London E1 move
click #move: Ada in Paris E1 move
```

Two spreads, because the value is two levels deep. `name` and `postcode` were
not copied field by field — the spread carried them.

## Arrays

Several array methods change the array in place. Those are all unusable for
state.

```react array-methods.tsx
const original = [3, 1, 2];

// push and sort DO mutate, so they are used on a copy. This is the safe way
// to use them: spread first, then change the copy.
const copyA = [...original];
copyA.push(4);
const copyB = [...original];
copyB.sort();

// Non-mutating: they return something new and leave the original alone.
const added = [...original, 4];
const removed = original.filter((n) => n !== 1);
const changed = original.map((n) => (n === 1 ? 99 : n));
const sorted = original.toSorted();

console.log('original still:', JSON.stringify(original));
console.log('added:  ', JSON.stringify(added));
console.log('removed:', JSON.stringify(removed));
console.log('changed:', JSON.stringify(changed));
console.log('sorted: ', JSON.stringify(sorted));
```

```output
original still: [3,1,2]
added:   [3,1,2,4]
removed: [3,2]
changed: [3,99,2]
sorted:  [1,2,3]
```

`original` is untouched, because every line above either copied it first or
used a method that returns something new.

| Want to | Do not use | Use |
| --- | --- | --- |
| Add to the end | `push` | `[...items, item]` |
| Add to the front | `unshift` | `[item, ...items]` |
| Remove one | `splice` | `filter` |
| Change one | `items[i] = x` | `map` |
| Sort | `sort` | `toSorted`, or `[...items].sort()` |
| Reverse | `reverse` | `toReversed` |

:::warning
`sort` and `reverse` are the sneaky ones, because they also *return* the array.
`setItems(items.sort())` looks like it returns a new array and does not — it
sorts the old one and hands it back.
:::

Here is that trap:

```react-dom sort-trap.tsx
import { useState } from 'react';

export default function List() {
  const [items, setItems] = useState([3, 1, 2]);

  return (
    <div>
      <span>{items.join(',')} </span>
      <button
        id="bad"
        onClick={() => {
          // sort() mutates and returns the SAME array.
          setItems(items.sort());
          console.log('after sort, data is', items.join(','));
        }}
      >
        bad sort
      </button>
      <button id="good" onClick={() => setItems(items.toSorted())}>
        good sort
      </button>
    </div>
  );
}

export const clicks = ['#bad', '#good'];
```

```output
mount: 3,1,2 bad sortgood sort
click #bad: 3,1,2 bad sortgood sort
click #good: 1,2,3 bad sortgood sort
--- console ---
after sort, data is 1,2,3
```

The bad sort changed the data and not the screen. The good sort did both.

## Updating one item in a list

```react-dom one-item.tsx
import { useState } from 'react';

type Todo = { id: number; text: string; done: boolean };

export default function Todos() {
  const [todos, setTodos] = useState<Todo[]>([
    { id: 1, text: 'write', done: false },
    { id: 2, text: 'review', done: false },
  ]);

  function toggle(id: number) {
    setTodos((current) =>
      // map makes a new array; the spread makes a new object for the one item.
      current.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)),
    );
  }

  return (
    <div>
      <span>{todos.map((t) => `${t.text}:${t.done}`).join(' ')} </span>
      <button id="first" onClick={() => toggle(1)}>
        toggle first
      </button>
    </div>
  );
}

export const clicks = ['#first'];
```

```output
mount: write:false review:false toggle first
click #first: write:true review:false toggle first
```

Note that the untouched item is returned as-is. Only the item being changed
gets a new object, which is the whole idea: copy the path, share the rest.

## Why it works

React stores your state and, on the next render, compares the new value with
the old one using `===`.

For a primitive that is a value comparison. For an object it is an identity
comparison: are these the same object in memory. Two objects with identical
contents are not the same object, and one object you edited **is** the same
object.

So an edit is undetectable by design. React is not being lazy — a deep
comparison of every piece of state on every update would cost more than the
rendering it saves, and would be wrong for anything holding a large array.

Copying only the path works because sharing the untouched parts is safe. If
`user.settings` was not changed, the new `user` object can point at the very
same `settings` object. React compares the top, sees a new reference, and
re-renders; any memoised child reading `settings` compares it, sees the same
reference, and skips. Both answers are correct.

That is also the argument for a flat shape. Every level of nesting is another
spread to write and another chance to forget one.

## Common mistakes

- **Editing then setting the same object.** Nothing re-renders.
- **`setItems(items.sort())`.** Mutates and returns the same array.
- **A shallow copy where the change is deep.** `{...user}` is not enough if you
  are changing `user.address.city`.
- **Copying the whole tree defensively.** Only the path needs copying.
- **Deeply nested state.** Three levels of spread is a sign the shape should be
  flatter, or keyed by id.

:::keypoints
- React compares state by reference.
- Replace every object on the path to the value; share the rest.
- `push`, `splice`, `sort` and `reverse` mutate. `map`, `filter`, spread and
  `toSorted` do not.
- If the spreads are getting deep, fix the shape.
:::

## Practice

<details><summary>This toggles the right item and every other item loses its text. Why?</summary>

```react-dom clobber.tsx
import { useState } from 'react';

type Todo = { id: number; text: string; done: boolean };

export default function Todos() {
  const [todos, setTodos] = useState<Todo[]>([
    { id: 1, text: 'write', done: false },
    { id: 2, text: 'review', done: false },
  ]);

  function toggle(id: number) {
    setTodos((current) =>
      current.map((todo) =>
        // The spread is missing, so the replacement has only two fields.
        todo.id === id ? ({ id: todo.id, done: !todo.done } as Todo) : todo,
      ),
    );
  }

  return (
    <div>
      <span>{todos.map((t) => `${t.text ?? '(gone)'}:${t.done}`).join(' ')} </span>
      <button id="first" onClick={() => toggle(1)}>
        toggle first
      </button>
    </div>
  );
}

export const clicks = ['#first'];
```

```output
mount: write:false review:false toggle first
click #first: (gone):true review:false toggle first
```

Item 1 lost its `text`. The replacement object was built from scratch with only
`id` and `done`, so every other field became `undefined`.

The `as Todo` is what let it compile. Without the assertion the checker would
have refused the object for missing `text`.

```react-dom clobber-fixed.tsx
import { useState } from 'react';

type Todo = { id: number; text: string; done: boolean };

export default function Todos() {
  const [todos, setTodos] = useState<Todo[]>([
    { id: 1, text: 'write', done: false },
    { id: 2, text: 'review', done: false },
  ]);

  function toggle(id: number) {
    setTodos((current) =>
      // Spread first, then override the one field.
      current.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)),
    );
  }

  return (
    <div>
      <span>{todos.map((t) => `${t.text}:${t.done}`).join(' ')} </span>
      <button id="first" onClick={() => toggle(1)}>
        toggle first
      </button>
    </div>
  );
}

export const clicks = ['#first'];
```

```output
mount: write:false review:false toggle first
click #first: write:true review:false toggle first
```

Spread, then override. In that order, adding a field to `Todo` later needs no
change here at all.

</details>
