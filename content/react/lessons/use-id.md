---
title: useId
description: How to generate ids that match between a label and its input, why you must never use one as a key, and why the value looks like nonsense.
kind: lesson
track: react
block: C · Hooks in depth
order: 17
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: `useId` returns a unique string for one component instance, stable across renders. Use it to connect a label to an input when the component may appear more than once. Never use it as a list key, and never as a CSS selector.
faq:
  - question: What is useId for?
    answer: Connecting related elements by id — a label to an input, an input to its error message — in a component that may be rendered more than once on a page.
  - question: Why not just hard-code an id?
    answer: Because two copies of the component would then share it. Duplicate ids break `htmlFor`, `aria-describedby` and every assistive technology that follows them.
  - question: Can I use it as a list key?
    answer: No. A key must come from your data. A generated id changes nothing about identity and defeats the whole point of keys.
  - question: Why does the value look so strange?
    answer: It encodes the component's position in the tree so that the server and the browser agree. The shape is deliberately not something to depend on.
  - question: Can I build several ids from one call?
    answer: Yes, and you should. Call it once and append suffixes, rather than calling it per field.
---

`useId` gives one component instance a unique string, the same on every render.

Use it when two elements must refer to each other by id, and the component may
appear more than once.

:::syntax
```javascript
const id = useId();

<label htmlFor={id}>Email</label>
<input id={id} />
```

One call, used in two places, so the two always agree.
:::

On this page you will learn:

- the problem a hard-coded id causes
- how a label and an input stay connected
- why it must never be a key
- how to make several ids from one call

## The problem with a fixed id

```react duplicate.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Field({ label }: { label: string }) {
  // Hard-coded. Fine once, broken twice.
  return (
    <p>
      <label htmlFor="email">{label}</label>
      <input id="email" />
    </p>
  );
}

console.log(
  renderToStaticMarkup(
    <form>
      <Field label="Work email" />
      <Field label="Home email" />
    </form>,
  ),
);
```

```output
<form><p><label for="email">Work email</label><input id="email"/></p><p><label for="email">Home email</label><input id="email"/></p></form>
```

Two inputs with `id="email"`. Clicking either label focuses the first input,
because that is what the browser does with a duplicate id.

## With useId

```react unique.tsx
import { useId } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

function Field({ label }: { label: string }) {
  const id = useId();
  return (
    <p>
      <label htmlFor={id}>{label}</label>
      <input id={id} />
    </p>
  );
}

const html = renderToStaticMarkup(
  <form>
    <Field label="Work email" />
    <Field label="Home email" />
  </form>,
);

// The generated values are deliberately not asserted here — see below.
const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
const fors = [...html.matchAll(/for="([^"]+)"/g)].map((m) => m[1]);

console.log('two inputs:', ids.length);
console.log('ids are different:', ids[0] !== ids[1]);
console.log('each label points at its own input:', JSON.stringify(ids) === JSON.stringify(fors));
```

```output
two inputs: 2
ids are different: true
each label points at its own input: true
```

Three facts asserted, and not one of them is the id's text.

:::warning
The value itself is **not** something to depend on. It encodes the component's
position in the tree so that server-rendered markup and the browser agree, and
that shape can change between React versions. Assert that the ids *match*,
never what they contain.
:::

That is also why this page checks the relationship rather than printing the
id. A page that printed `:r0:` would be stating a fact about one React release.

## Several ids from one call

Call it once per component, not once per element.

```react suffixes.tsx
import { useId } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

function Field({ label, hint }: { label: string; hint: string }) {
  // One call, two ids built from it.
  const id = useId();
  const hintId = id + '-hint';

  return (
    <p>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hintId} />
      <span id={hintId}>{hint}</span>
    </p>
  );
}

const html = renderToStaticMarkup(<Field label="Email" hint="we never share it" />);

const inputId = /id="([^"]+)" aria-describedby/.exec(html)?.[1] ?? '';
const describedBy = /aria-describedby="([^"]+)"/.exec(html)?.[1] ?? '';

console.log('hint id is derived from the input id:', describedBy === inputId + '-hint');
console.log('the span carries that id:', html.includes('<span id="' + describedBy + '"'));
```

```output
hint id is derived from the input id: true
the span carries that id: true
```

## Never as a key

```react-dom as-key.tsx
import { useId, useState } from 'react';

function Row({ text }: { text: string }) {
  // A generated id is per-instance, not per-item.
  const id = useId();
  return (
    <span>
      {text}:{id.length > 0 ? 'has-id' : 'none'}{' '}
    </span>
  );
}

export default function List() {
  const [items, setItems] = useState(['a', 'b']);
  return (
    <div>
      {items.map((item) => (
        // The key comes from the DATA, which is what identity means.
        <Row key={item} text={item} />
      ))}
      <button id="add" onClick={() => setItems((c) => [...c, 'c'])}>
        add
      </button>
    </div>
  );
}

export const clicks = ['#add'];
```

```output
mount: a:has-id b:has-id add
click #add: a:has-id b:has-id c:has-id add
```

The key is the item. `useId` is used *inside* the row for its own markup, which
is the only correct relationship between the two.

| Need | Use |
| --- | --- |
| Connect a label to an input | `useId` |
| Connect `aria-describedby` to a hint | `useId` plus a suffix |
| Identify a list item | A field from your data |
| A CSS selector | A class, never an id from `useId` |
| A value sent to a server | Something meaningful, not a render-time id |

## Why it works

The id has to satisfy two requirements at once: unique on the page, and
**identical between the server's HTML and the browser's first render**.

A counter cannot do that. The server and the browser would render in different
orders, produce different numbers, and hydration would find a label pointing at
nothing.

So React derives the value from the component's **position in the tree**, which
both sides compute the same way. That is why the string looks like punctuation
rather than a number, and why it is explicitly not an API: the encoding is free
to change, because nothing is supposed to read it.

It also explains the key rule. The value identifies a *position*, and a key
must identify a *thing*. Move an item in a list and its data-derived key moves
with it, while a position-derived id stays where it was — which is precisely
the bug keys exist to prevent.

## Common mistakes

- **A hard-coded id in a reusable component.** Two copies break every label.
- **`useId` as a list key.** It identifies the position, not the item.
- **Calling it per field.** One call plus suffixes is cheaper and reads better.
- **Using it in a selector or a test query.** The value is not stable across
  versions. Use a role or a label.
- **Asserting the literal value.** It is an implementation detail, including in
  your own tests.

:::keypoints
- One unique string per component instance, stable across renders.
- For connecting elements by id, nothing else.
- One call, many ids, via suffixes.
- Never a key, never a selector, never asserted literally.
:::

## Practice

<details><summary>Two copies of a form field. Which attributes must match, and which must differ?</summary>

```react pairs.tsx
import { useId } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

function Field({ label }: { label: string }) {
  const id = useId();
  return (
    <p>
      <label htmlFor={id}>{label}</label>
      <input id={id} />
    </p>
  );
}

const html = renderToStaticMarkup(
  <form>
    <Field label="one" />
    <Field label="two" />
  </form>,
);

const pairs = [...html.matchAll(/for="([^"]+)">[^<]*<\/label><input id="([^"]+)"/g)].map(
  (m) => [m[1], m[2]] as const,
);

console.log('number of fields:', pairs.length);
for (const [labelFor, inputId] of pairs) {
  console.log('this pair agrees:', labelFor === inputId);
}
console.log('the two fields differ:', pairs[0][1] !== pairs[1][1]);
```

```output
number of fields: 2
this pair agrees: true
this pair agrees: true
the two fields differ: true
```

Two rules, and they pull in opposite directions.

**Within** a field, `htmlFor` and `id` must be the same string, or the label is
not connected to anything.

**Between** fields, the strings must be different, or the browser resolves both
labels to the first input.

`useId` satisfies both without you choosing any value at all — which is the
entire reason it exists. Note that the test above never looks at what the ids
contain, only at how they relate.

</details>
