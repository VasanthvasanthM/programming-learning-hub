---
title: Fragments
description: How to return several elements without adding a wrapper div, why a stray div can break your layout, and when a fragment needs a key.
kind: lesson
track: react
block: A · Rendering
order: 4
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: A fragment groups elements without producing any markup. Write it as `<>...</>`, or as `<Fragment key={id}>` when you need a key. Use one whenever a wrapper div would be in the way.
faq:
  - question: Why can a component not return two elements?
    answer: It returns one value. Two siblings are two values, so they need grouping — either a real element or a fragment.
  - question: What does a fragment render as?
    answer: Nothing. Its children appear in the output with no wrapper around them.
  - question: When do I need the long form?
    answer: When the fragment needs a key, which happens when you map over a list and each item produces several elements. Shorthand cannot take a key.
  - question: Does a fragment affect CSS?
    answer: No, and that is the point. A wrapper div becomes a flex or grid item; a fragment does not exist, so the children are the items.
  - question: Is there any cost to a fragment?
    answer: Nothing in the output. It is a grouping instruction to React and produces no DOM node.
---

A component returns one value. To return several elements, group them.

A fragment groups without adding anything to the output.

:::syntax
```javascript
<>                       // shorthand
  <td>a</td>
  <td>b</td>
</>

<Fragment key={id}>      // long form, when you need a key
  <dt>{term}</dt>
  <dd>{value}</dd>
</Fragment>
```
:::

On this page you will learn:

- what a fragment renders as
- when a wrapper div breaks something
- why a list of pairs needs the long form
- the one thing shorthand cannot do

## A fragment renders nothing

```react nothing.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function WithDiv() {
  return (
    <div>
      <span>a</span>
      <span>b</span>
    </div>
  );
}

function WithFragment() {
  return (
    <>
      <span>a</span>
      <span>b</span>
    </>
  );
}

console.log('div:     ', renderToStaticMarkup(<WithDiv />));
console.log('fragment:', renderToStaticMarkup(<WithFragment />));
```

```output
div:      <div><span>a</span><span>b</span></div>
fragment: <span>a</span><span>b</span>
```

The fragment left no trace. The two spans are simply there.

## When the wrapper is a problem

Some elements only accept particular children. A `<tr>` wants `<td>`, not a
div.

```react table.tsx
import { renderToStaticMarkup } from 'react-dom/server';

// Returns two cells, grouped by a fragment.
function Cells() {
  return (
    <>
      <td>name</td>
      <td>Ada</td>
    </>
  );
}

// The same thing with a div, which is not valid inside a row.
function BadCells() {
  return (
    <div>
      <td>name</td>
      <td>Ada</td>
    </div>
  );
}

console.log(
  'fragment:',
  renderToStaticMarkup(
    <table>
      <tbody>
        <tr>
          <Cells />
        </tr>
      </tbody>
    </table>,
  ),
);

console.log(
  'div:     ',
  renderToStaticMarkup(
    <table>
      <tbody>
        <tr>
          <BadCells />
        </tr>
      </tbody>
    </table>,
  ),
);
```

```output
fragment: <table><tbody><tr><td>name</td><td>Ada</td></tr></tbody></table>
div:      <table><tbody><tr><div><td>name</td><td>Ada</td></div></tr></tbody></table>
```

The fragment version produces a valid row. The div version puts a `<div>`
inside a `<tr>`, which no browser will lay out as a row.

:::warning
The same applies to flexbox and grid. A wrapper div becomes the flex item, so
the children you wanted to lay out are one box instead of several. A fragment
leaves them as direct children.
:::

## Lists of pairs need a key

Map over a list where each item produces two elements, and the group needs a
key. Shorthand cannot take one.

```react keyed.tsx
import { Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const entries = [
  { term: 'name', value: 'Ada' },
  { term: 'role', value: 'engineer' },
];

function Details() {
  return (
    <dl>
      {entries.map((entry) => (
        // Long form, because this needs a key and <> cannot have one.
        <Fragment key={entry.term}>
          <dt>{entry.term}</dt>
          <dd>{entry.value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

console.log(renderToStaticMarkup(<Details />));
```

```output
<dl><dt>name</dt><dd>Ada</dd><dt>role</dt><dd>engineer</dd></dl>
```

Each pair is keyed, and the output has no wrapper between `<dl>` and its
children — which is what a definition list requires.

Without a key, React complains:

```react-dom unkeyed.tsx
const entries = [
  { term: 'name', value: 'Ada' },
  { term: 'role', value: 'engineer' },
];

export default function Details() {
  return (
    <dl>
      {entries.map((entry) => (
        <>
          <dt>{entry.term}</dt>
          <dd>{entry.value}</dd>
        </>
      ))}
    </dl>
  );
}
```

```output
mount: nameAdaroleengineer
--- console ---
error: Each child in a list should have a unique "key" prop.

Check the render method of `Details`. See https://react.dev/link/warning-keys for more information.
```

## Which form

| Situation | Use |
| --- | --- |
| Grouping, no key needed | `<>...</>` |
| Grouping inside a `map` | `<Fragment key={...}>` |
| The wrapper is meaningful | A real element, such as `<section>` |
| You need a class or a ref | A real element — a fragment takes neither |

## Why it works

A component returns a single value, because JSX is an expression and an
expression has one result. Two sibling elements are two results.

A fragment is React's way of saying "these belong together, and that is all".
It produces an element whose type is a marker React understands, and when the
tree is turned into markup the marker contributes nothing — its children are
spliced in where it was.

That is why it fixes layout problems. The DOM has rules about which elements
may contain which, and CSS layout applies to direct children. Any real wrapper
participates in both; a fragment is not in the DOM at all, so it participates
in neither.

The key requirement follows from the list rules. When React reconciles a list
it matches items by key, and the thing being matched is whatever the `map`
returned — here, the fragment. Shorthand has no attributes at all, so a keyed
fragment has to be written out in full.

## Common mistakes

- **Wrapping in a div out of habit.** It becomes a flex or grid item and
  changes the layout.
- **A div inside a table row.** Invalid markup. Use a fragment.
- **Trying to key a shorthand fragment.** `<key={id}>` is not syntax. Import
  `Fragment`.
- **Putting a class on a fragment.** It takes no props but `key`. If you need
  styling, you need an element.
- **Fragments everywhere.** If the wrapper has meaning, use `<section>`,
  `<ul>`, `<article>`. A fragment is for when there is nothing to say.

:::keypoints
- A fragment groups elements and renders nothing.
- `<>...</>` for most cases.
- `<Fragment key={...}>` inside a `map`.
- It cannot take a class, a ref, or any prop but `key`.
:::

## Practice

<details><summary>A two-column grid shows one column. The markup looks right. Why?</summary>

```react grid.tsx
import { renderToStaticMarkup } from 'react-dom/server';

// Returns its two cells inside a div.
function Row() {
  return (
    <div>
      <span>label</span>
      <span>value</span>
    </div>
  );
}

// The same two cells, grouped by a fragment.
function RowFragment() {
  return (
    <>
      <span>label</span>
      <span>value</span>
    </>
  );
}

console.log('with div:     ', renderToStaticMarkup(<div className="grid"><Row /></div>));
console.log('with fragment:', renderToStaticMarkup(<div className="grid"><RowFragment /></div>));
```

```output
with div:      <div class="grid"><div><span>label</span><span>value</span></div></div>
with fragment: <div class="grid"><span>label</span><span>value</span></div>
```

Compare the two. With the div, `.grid` has exactly **one** child — the wrapper.
Its two spans are inside that child, so the grid lays out one item.

With the fragment, `.grid` has **two** children, which is what
`grid-template-columns: 1fr 1fr` was written for.

The markup "looks right" because the spans are present in both. What changed is
the parent-child relationship the CSS depends on, and that is invisible until
you read the output.

</details>
