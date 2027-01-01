---
title: "Objects are not valid as a React child"
description: You rendered an object where React expected text. The four values that cause it, how to find which one, and why an array of elements is fine.
kind: error
track: react
slug: objects-are-not-valid-as-a-react-child
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-26
answer: Something in your JSX is a plain object, not text or an element. Usually `{user}` where you meant `{user.name}`, a `Date`, or a promise from an async component. Render a string, a number, or an element.
related:
  - too-many-re-renders
  - functions-are-not-valid-as-a-react-child
faq:
  - question: What can React render?
    answer: Strings, numbers, elements, arrays of those, and the values it skips — null, undefined, false. Not plain objects, Maps, Sets, Dates or promises.
  - question: Why is an array fine but an object not?
    answer: An array is a list of children to render in order. An object has no order and no meaning as markup, so React cannot guess what you wanted.
  - question: How do I render a date?
    answer: Convert it yourself — `date.toISOString()` or a formatter. React will not pick a format for you, because there is no right one.
  - question: Why does the message mention keys?
    answer: When the object looks like it came from a list, React adds a hint about keys. The cause is still the object itself.
  - question: What about a promise?
    answer: Rendering a promise is the same mistake. Await it in an action or an effect, or use a framework that supports async components.
---

Something in your JSX is a plain object. React can render text, numbers and
elements — not objects.

:::keypoints
- Look for `{something}` where `something` is an object.
- `{user}` instead of `{user.name}` is the usual cause.
- A `Date`, a `Map`, a `Set` and a promise all fail the same way.
- Arrays are fine. Objects are not.
:::

## The usual cause

```react-dom object-child.tsx
type User = { name: string; email: string };

const user: User = { name: 'Ada', email: 'ada@example.com' };

export default function Profile() {
  // Meant user.name.
  return <p>hello {user as unknown as string}</p>;
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
warn: An error occurred in the <p> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

Nothing rendered. The fix is to say which property:

```react-dom object-child-fixed.tsx
type User = { name: string; email: string };

const user: User = { name: 'Ada', email: 'ada@example.com' };

export default function Profile() {
  return <p>hello {user.name}</p>;
}

export const clicks: string[] = [];
```

```output
mount: hello Ada
```

## What React can and cannot render

```react renderable.tsx
import { renderToStaticMarkup } from 'react-dom/server';

const values: Array<[string, unknown]> = [
  ['string', 'text'],
  ['number', 42],
  ['null', null],
  ['undefined', undefined],
  ['false', false],
  ['array of strings', ['a', 'b']],
  ['element', <em>em</em>],
];

for (const [label, value] of values) {
  try {
    const html = renderToStaticMarkup(<p>{value as never}</p>);
    console.log(label.padEnd(18), '->', JSON.stringify(html));
  } catch (error) {
    console.log(label.padEnd(18), '-> threw');
  }
}
```

```output
string             -> "<p>text</p>"
number             -> "<p>42</p>"
null               -> "<p></p>"
undefined          -> "<p></p>"
false              -> "<p></p>"
array of strings   -> "<p>ab</p>"
element            -> "<p><em>em</em></p>"
```

Now the ones that fail:

```react not-renderable.tsx
import { renderToStaticMarkup } from 'react-dom/server';

const values: Array<[string, unknown]> = [
  ['plain object', { a: 1 }],
  ['Date', new Date('2020-01-01T00:00:00Z')],
  ['Map', new Map([['a', 1]])],
  ['Set', new Set([1, 2])],
  ['promise', Promise.resolve('x')],
];

for (const [label, value] of values) {
  try {
    renderToStaticMarkup(<p>{value as never}</p>);
    console.log(label.padEnd(14), '-> rendered');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.log(label.padEnd(14), '-> ' + message.split('.')[0]);
  }
}
```

```output
plain object   -> Objects are not valid as a React child (found: object with keys {a})
Date           -> Objects are not valid as a React child (found: [object Date])
Map            -> rendered
Set            -> rendered
promise        -> A component suspended while responding to synchronous input
Using Maps as children is not supported. Use an array of keyed ReactElements instead.
```

| Value | Renders | Fix |
| --- | --- | --- |
| `'text'`, `42` | Yes | — |
| `null`, `undefined`, `false` | As nothing | — |
| An element, or an array of them | Yes | — |
| `{ a: 1 }` | **No** | Pick a property |
| `new Date()` | **No** | `.toISOString()` or a formatter |
| `new Map()` / `new Set()` | **No** | Spread to an array and map it |
| A promise | **No** | Await it first |

:::warning
A `Date` is the one that catches experienced people. It has a sensible
`toString`, so it looks renderable — and it is not.
:::

## Finding which one

The message names the keys of the offending object, which is usually enough to
identify it.

```react-dom named-keys.tsx
const order = { id: 7, total: 20, currency: 'GBP' };

export default function Receipt() {
  return <p>your order: {order as unknown as string}</p>;
}

export const clicks: string[] = [];
```

```output
mount:
--- console ---
warn: An error occurred in the <p> component.

Consider adding an error boundary to your tree to customize error handling behavior.
Visit https://react.dev/link/error-boundaries to learn more about error boundaries.
```

Read the key list in the message and search your component for an object with
those properties.

## How to fix it

1. Find every `{...}` in the JSX of the failing component.
2. For each, ask what type it is. Anything that is not a string, number or
   element is the cause.
3. For an object, choose a property. For a `Date`, format it. For a collection,
   turn it into an array of elements.
4. If it is a promise, the work belongs in an action, an effect, or a
   framework that supports async components.

:::tip
In TypeScript this error is usually impossible — the checker refuses an object
as a child. Every example here needed an `as unknown as string` to compile at
all, which is a fair indication of how much the types prevent.
:::
