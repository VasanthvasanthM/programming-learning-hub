---
title: Props and composition
description: Props are how you pass data into a component. What children really is, why passing elements beats adding flags, and why you must never edit a prop.
kind: lesson
track: react
block: A · Rendering
order: 2
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-24
answer: Props are the data you pass into a component. React puts them all in one object and calls your function with it. Anything nested between the tags arrives as a prop called `children`. Never change a prop — it does not re-render, and it breaks the caller.
faq:
  - question: Can a component change its own props?
    answer: No. Props belong to whoever passed them. Editing one does not re-render anything, and it changes the caller's data behind its back.
  - question: What exactly is children?
    answer: A normal prop called children. It holds whatever you nested between the tags, so `<Box>hi</Box>` and `<Box children="hi" />` mean the same thing.
  - question: Why pass an element as a prop instead of a flag?
    answer: Because flags keep multiplying. Three on/off props already means eight combinations. A component that takes an element accepts anything, with no new props.
  - question: Do I need to destructure props?
    answer: No. `function Box(props)` and `function Box({ title })` do the same thing. Destructuring is just the common style.
  - question: Why did my component not update when I changed a prop object?
    answer: Editing an object leaves it the same object, so React sees no change. Make a new object instead.
---

Props are how you pass data into a component.

You write them like HTML attributes. React collects them into one object and
calls your function with it.

On this page you will learn:

- how props arrive, and why there is only ever one argument
- what `children` really is
- why passing an element beats adding another flag
- why editing a prop breaks the component and the caller at once

:::syntax
```javascript
function Card({ title, children }) {   // one object, destructured
  return <section>{title}{children}</section>;
}

<Card title="Summary">body</Card>      // { title: "Summary", children: "body" }
```

Every attribute becomes a key on one object. What you nest becomes `children`.
:::

```react props.tsx
import { renderToStaticMarkup } from 'react-dom/server';

// Not destructured, so the single argument is visible.
function Debug(props: { title: string; count: number }) {
  console.log('one argument, an object:', JSON.stringify(props));
  return (
    <p>
      {props.title}: {props.count}
    </p>
  );
}

// The usual style — the same object, destructured in the signature.
function Tidy({ title, count }: { title: string; count: number }) {
  return (
    <p>
      {title}: {count}
    </p>
  );
}

console.log(renderToStaticMarkup(<Debug title="Orders" count={3} />));
console.log(renderToStaticMarkup(<Tidy title="Orders" count={3} />));
```

```output
one argument, an object: {"title":"Orders","count":3}
<p>Orders: 3</p>
<p>Orders: 3</p>
```

So `title="Orders"` sets a string. `count={3}` sets a number. The curly braces
just mean "this is JavaScript".

| You write | The prop is | Note |
| --- | --- | --- |
| `title="Orders"` | the string `Orders` | Quotes are for strings only |
| `count={3}` | the number `3` | Braces mean "JavaScript goes here" |
| `tags={[1, 2]}` | an array | A fresh one on every render |
| `onSave={save}` | a function | Passing behaviour down is normal |
| `danger` | `true` | Shorthand for `danger={true}` |
| nothing at all | `undefined` | So a default in the signature applies |

Props are the component's input. Same props in, same output out.

## children

Anything you put between the tags arrives as a prop called `children`.

:::syntax
```javascript
<Card>                 // everything between the tags
  <p>Two items.</p>    // arrives as props.children
</Card>
```

`children` is an ordinary prop. The tags are just a nicer way to set it.
:::

```react children.tsx
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="card__body">{children}</div>
    </section>
  );
}

// Nested, the normal way.
const nested = (
  <Card title="Summary">
    <p>Two items.</p>
  </Card>
);

// Passed explicitly as a prop. Identical.
const explicit = <Card title="Summary" children={<p>Two items.</p>} />;

console.log(renderToStaticMarkup(nested));
console.log('identical:', renderToStaticMarkup(nested) === renderToStaticMarkup(explicit));
```

```output
<section class="card"><h2>Summary</h2><div class="card__body"><p>Two items.</p></div></section>
identical: true
```

That is all `children` is — a normal prop with a normal name. `ReactNode` is
the type for "anything you can render".

:::note
Because it is an ordinary prop, `children` can be anything a prop can be: a
string, one element, an array of them, or `null`. A component that renders
`{children}` already accepts all of those, without a single change.
:::

There are four ways to get something into a component, and they are not
interchangeable.

| Shape | Looks like | Use it for |
| --- | --- | --- |
| A value prop | `<Card title="Summary" />` | Data — strings, numbers, objects, callbacks |
| `children` | `<Card>body</Card>` | The one main hole, in the middle |
| A named slot | `<Page header={<h1 />} />` | A second, third or optional hole |
| A flag | `<Button danger />` | A genuine two-state choice, and little else |

## Pass elements, not flags

A component with lots of on/off props gets hard to use. Pass an element
instead.

:::tip
Count the boolean props. Three of them is already eight combinations you have
promised to support, and nobody has tested more than two.
:::

```react composition.tsx
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';

// The configuration approach. Every new requirement is a new prop, and the
// body fills with conditionals.
function ConfigButton({
  label,
  showIcon,
  iconName,
  danger,
}: {
  label: string;
  showIcon?: boolean;
  iconName?: string;
  danger?: boolean;
}) {
  return (
    <button className={danger ? 'btn btn--danger' : 'btn'}>
      {showIcon && <span className="icon">{iconName}</span>}
      {label}
    </button>
  );
}

// The composition approach. One prop, and it accepts anything.
function Button({ children, tone }: { children: ReactNode; tone?: 'danger' }) {
  return <button className={tone ? `btn btn--${tone}` : 'btn'}>{children}</button>;
}

console.log(
  renderToStaticMarkup(<ConfigButton label="Delete" showIcon iconName="bin" danger />),
);
console.log(
  renderToStaticMarkup(
    <Button tone="danger">
      <span className="icon">bin</span>
      Delete
    </Button>,
  ),
);
```

```output
<button class="btn btn--danger"><span class="icon">bin</span>Delete</button>
<button class="btn btn--danger"><span class="icon">bin</span>Delete</button>
```

Both print the same markup. The difference shows up later.

| Compared on | Configuration props | Composition |
| --- | --- | --- |
| Adding a spinner | A new prop, and a new branch in the body | Put the spinner inside it |
| Three on/off props | Eight combinations to support | No combinations at all |
| Who decides the markup | The component | The caller |
| Where it stops working | The first unforeseen request | It does not |

Need a spinner in the button? `ConfigButton` needs a new prop and a new
branch. `Button` needs nothing — you just put the spinner inside it.

## Named slots

You can have more than one hole. This is how layouts are built.

:::syntax
```javascript
<Page header={<h1>Orders</h1>} sidebar={<nav />}>
  <p>Three orders.</p>
</Page>
```

A slot is a prop whose value is an element. `children` is the unnamed one.
:::

```react slots.tsx
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';

function Page({
  header,
  sidebar,
  children,
}: {
  header: ReactNode;
  sidebar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="page">
      <header>{header}</header>
      {sidebar ? <aside>{sidebar}</aside> : null}
      <main>{children}</main>
    </div>
  );
}

console.log(
  renderToStaticMarkup(
    <Page header={<h1>Orders</h1>} sidebar={<nav>filters</nav>}>
      <p>Three orders.</p>
    </Page>,
  ),
);

// The optional slot, omitted.
console.log(
  renderToStaticMarkup(
    <Page header={<h1>Orders</h1>}>
      <p>Three orders.</p>
    </Page>,
  ),
);
```

```output
<div class="page"><header><h1>Orders</h1></header><aside><nav>filters</nav></aside><main><p>Three orders.</p></main></div>
<div class="page"><header><h1>Orders</h1></header><main><p>Three orders.</p></main></div>
```

The second render leaves out `sidebar`, so the `<aside>` is gone.

:::tip
Render an optional slot with a ternary, as that example does, rather than with
`&&`. The wrapper then disappears along with the content instead of leaving an
empty element behind — and a ternary cannot print a stray `0`.
:::

## Never change a prop

A component must not edit what it was given.

:::warning
This is the one rule on the page with no exceptions. A prop belongs to whoever
passed it. Editing one re-renders nothing and corrupts the caller's data at the
same time.
:::

```react mutate.tsx
import { renderToStaticMarkup } from 'react-dom/server';

type Order = { id: string; items: string[] };

// Wrong: the component edits data belonging to its caller.
function BadSummary({ order }: { order: Order }) {
  order.items.push('surcharge');
  return <p>{order.items.length} items</p>;
}

const order: Order = { id: 'A-1', items: ['widget'] };

console.log('before:', JSON.stringify(order.items));
console.log('render 1:', renderToStaticMarkup(<BadSummary order={order} />));
console.log('render 2:', renderToStaticMarkup(<BadSummary order={order} />));
console.log('after:', JSON.stringify(order.items));
```

```output
before: ["widget"]
render 1: <p>2 items</p>
render 2: <p>3 items</p>
after: ["widget","surcharge","surcharge"]
```

Look at renders 1 and 2. Same component, same props, **different output**. The
caller's array grew too.

React may call your component at any time, and twice in development. This one
gives a different answer each time.

| Instead of | Write | Because |
| --- | --- | --- |
| `order.items.push(x)` | `[...order.items, x]` | A new array is a visible change |
| `order.total = 0` | `{ ...order, total: 0 }` | A new object is a visible change |
| `items.sort()` | `[...items].sort()` | `sort` rearranges the caller's array |
| `rows.reverse()` | `[...rows].reverse()` | So does `reverse` |

TypeScript can stop it:

```react-errors readonly.tsx
// A readonly array cannot be pushed to, so the mistake is a compile error
// rather than a rendering mystery.
type Order = { readonly id: string; readonly items: readonly string[] };

export function Summary({ order }: { order: Order }) {
  order.items.push('surcharge');
  return <p>{order.items.length} items</p>;
}
```

```output
example.tsx(6,15): error TS2339: Property 'push' does not exist on type 'readonly string[]'.
```

## Why it works

Props are function arguments. That is the whole rule.

React calls your component whenever it likes. It may call it twice. It may
throw the result away. So the function has to give the same answer every time
for the same input.

Editing a prop breaks that. It also does nothing useful: React spots changes by
comparing values, and editing an object leaves it the same object. Nothing
looks different, so nothing re-renders.

Make a new object instead. A new object is a visible change.

### Props or state?

Both feed a render. Only one of them is yours to change.

| Compared on | Props | State |
| --- | --- | --- |
| Who owns the value | The caller | The component itself |
| Can the component change it | Never | Yes, through its setter |
| How it changes | The caller re-renders and passes a new one | You call the setter |

If a value arrives from outside, it is a prop, and it stays read-only.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Editing a prop | Nothing re-renders, and the caller's data is corrupted | Build a new object or array instead |
| Adding another boolean flag | Three flags is eight combinations to support | Pass an element, or `children` |
| `<div {...props} />` | Your own props reach the DOM, and React warns | Spread only what the element understands |
| Expecting `key` to arrive as a prop | It is `undefined` — React consumes it | Pass the value again under another name |
| A new object every render, such as `style={{ margin: 0 }}` | Fine until you memoise, then nothing is ever equal | Hoist it, or memoise it, once that matters |
| Reading `children` as a string | It can be an element, an array or `null` | Render it, do not inspect it |

## Practice

<details><summary>This receipt shows the wrong total after a few renders. Why?</summary>

```react total.tsx
import { renderToStaticMarkup } from 'react-dom/server';

type Line = { sku: string; price: number };

// The bug: the component accumulates into an array it does not own.
const seen: Line[] = [];

function Receipt({ lines }: { lines: Line[] }) {
  seen.push(...lines);
  const total = seen.reduce((sum, line) => sum + line.price, 0);
  return <p>total {total}</p>;
}

const lines: Line[] = [
  { sku: 'A', price: 10 },
  { sku: 'B', price: 5 },
];

console.log('render 1:', renderToStaticMarkup(<Receipt lines={lines} />));
console.log('render 2:', renderToStaticMarkup(<Receipt lines={lines} />));
console.log('render 3:', renderToStaticMarkup(<Receipt lines={lines} />));
```

```output
render 1: <p>total 15</p>
render 2: <p>total 30</p>
render 3: <p>total 45</p>
```

The total grows: 15, then 30, then 45. The data never changed — only the
number of renders.

`seen` lives outside the component, so every render adds to the last one's
work. The component depends on how many times it has run. Callers cannot see
that or control it.

Work it out from the props instead:

```react derived.tsx
import { renderToStaticMarkup } from 'react-dom/server';

type Line = { sku: string; price: number };

function Receipt({ lines }: { lines: Line[] }) {
  // Computed from the props alone, every time.
  const total = lines.reduce((sum, line) => sum + line.price, 0);
  return <p>total {total}</p>;
}

const lines: Line[] = [
  { sku: 'A', price: 10 },
  { sku: 'B', price: 5 },
];

console.log('render 1:', renderToStaticMarkup(<Receipt lines={lines} />));
console.log('render 2:', renderToStaticMarkup(<Receipt lines={lines} />));
```

```output
render 1: <p>total 15</p>
render 2: <p>total 15</p>
```

Same answer every time. That is what React needs.

</details>

:::keypoints
- Props are function arguments: React passes them all as one object.
- `children` is an ordinary prop holding whatever you nested between the tags.
- A named slot is a prop whose value is an element — that is how layouts are built.
- Passing an element scales; adding boolean flags multiplies.
- Never edit a prop. It re-renders nothing and changes the caller's data behind its back.
- Same props in, same output out — React may call your component at any time.
:::
