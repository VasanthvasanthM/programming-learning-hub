---
title: What React actually does
description: A component is a function returning a description of the UI, not HTML. What React compares, what it changes, and why that explains almost every bug.
kind: lesson
track: react
block: A · Rendering
order: 1
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-24
answer: A component is a function that returns a description of what the screen should contain. React calls it, compares the description with the previous one, and changes only the real DOM nodes that differ. It never runs your function "in place" on the page.
faq:
  - question: Is JSX the same as HTML?
    answer: No. JSX is syntax for function calls that build plain objects. The objects describe elements; nothing is HTML until React or the server renderer turns the description into markup.
  - question: What is a React element?
    answer: A plain object with a type, props and children. You can print one. It holds no DOM node and nothing has been rendered when it exists.
  - question: Does React re-render the whole page when state changes?
    answer: It re-calls the components below the change and compares the result, then updates only the DOM nodes that actually differ. Re-render means "the function ran again", not "the page was rebuilt".
  - question: Why must a component be a pure function of its props?
    answer: Because React decides when and how often to call it, may call it twice in development, and may discard the result. A component that mutates something outside itself cannot be called safely.
  - question: What does the server renderer do differently?
    answer: It produces an HTML string once and never updates it. No hooks that need a DOM, no events, no effects — which is why it is enough for most of what a component is.
---

A component is a function. It takes data and returns a **description** of what
should be on screen. It does not touch the page, and it does not return HTML.

```react element.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Greeting({ name }: { name: string }) {
  return <p className="hello">Hello, {name}.</p>;
}

// JSX is syntax for a function call that builds a plain object. Here is the
// object, before anything has been rendered.
const description = <Greeting name="Ada" />;

console.log('typeof:', typeof description);
console.log('type is the function:', typeof description.type);
console.log('props:', JSON.stringify(description.props));
console.log('is it a DOM node?', 'nodeType' in description);

// Only now does anything become markup.
console.log('rendered:', renderToStaticMarkup(description));
```

```output
typeof: object
type is the function: function
props: {"name":"Ada"}
is it a DOM node? false
rendered: <p class="hello">Hello, Ada.</p>
```

Four facts in one example. The thing JSX produced is an ordinary object, its
`type` is the `Greeting` function itself, its `props` are the data, and it is
not a DOM node. Rendering is a separate step that happened on the last line.

## JSX is a function call

The transform is mechanical. `<p className="x">text</p>` becomes a call that
returns `{ type: 'p', props: { className: 'x', children: 'text' } }`.

```react calls.tsx
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Written as JSX.
const withJsx = (
  <ul className="list">
    <li>one</li>
    <li>two</li>
  </ul>
);

// The same thing, written out by hand.
const byHand = createElement(
  'ul',
  { className: 'list' },
  createElement('li', null, 'one'),
  createElement('li', null, 'two'),
);

console.log('jsx:    ', renderToStaticMarkup(withJsx));
console.log('by hand:', renderToStaticMarkup(byHand));
console.log('identical:', renderToStaticMarkup(withJsx) === renderToStaticMarkup(byHand));
```

```output
jsx:     <ul class="list"><li>one</li><li>two</li></ul>
by hand: <ul class="list"><li>one</li><li>two</li></ul>
identical: true
```

This matters more than it looks. Because JSX is an expression that evaluates to
a value, everything you can do with a value you can do with it: put one in a
variable, return it from a function, pass it as a prop, keep an array of them.
There is no template language with its own rules about loops and conditionals,
because there is no template.

```react expressions.tsx
import { renderToStaticMarkup } from 'react-dom/server';

const items = ['alpha', 'beta', 'gamma'];
const loggedIn = false;

const page = (
  <div>
    {/* A conditional is just a conditional expression. */}
    {loggedIn ? <strong>Welcome back</strong> : <a href="/login">Sign in</a>}

    {/* A list is just .map, returning an array of descriptions. */}
    <ul>
      {items.map((item) => (
        <li key={item}>{item.toUpperCase()}</li>
      ))}
    </ul>

    {/* And && for "render this or nothing". */}
    {items.length > 2 && <p>That is a lot of items.</p>}
  </div>
);

console.log(renderToStaticMarkup(page));
```

```output
<div><a href="/login">Sign in</a><ul><li>ALPHA</li><li>BETA</li><li>GAMMA</li></ul><p>That is a lot of items.</p></div>
```

## What gets rendered, and what does not

Some values render as nothing. Knowing which saves an afternoon.

```react falsy.tsx
import { renderToStaticMarkup } from 'react-dom/server';

const values = {
  false: false,
  null: null,
  undefined: undefined,
  emptyString: '',
  zero: 0,
  nan: Number.NaN,
  emptyArray: [] as string[],
};

for (const [label, value] of Object.entries(values)) {
  console.log(`${label.padEnd(12)} -> ${JSON.stringify(renderToStaticMarkup(<p>{value}</p>))}`);
}
```

```output
false        -> "<p></p>"
null         -> "<p></p>"
undefined    -> "<p></p>"
emptyString  -> "<p></p>"
zero         -> "<p>0</p>"
nan          -> "<p>NaN</p>"
emptyArray   -> "<p></p>"
Received NaN for the `children` attribute. If this is expected, cast the value to a string.
```

`false`, `null`, `undefined` and an empty array render as nothing. **`0` and
`NaN` render as themselves**, which is the bug behind every page that
mysteriously displays a bare `0`.

Note the last line of that output. It is not part of the table — it is React
warning, through `console.error`, that `NaN` was passed as a child. React
objects to `NaN` and says nothing at all about `0`, which is the more common
mistake by a wide margin. The warning appears after the table rather than
beside the row that caused it because warnings go to stderr and the printed
lines go to stdout.

```react zero.tsx
import { renderToStaticMarkup } from 'react-dom/server';

const items: string[] = [];

// The intent is "show the count when there are items". && returns the LEFT
// operand when it is falsy, and 0 renders.
const wrong = <div>{items.length && <span>{items.length} items</span>}</div>;

// Compare against a boolean instead, so the left operand is false.
const right = <div>{items.length > 0 && <span>{items.length} items</span>}</div>;

console.log('wrong:', renderToStaticMarkup(wrong));
console.log('right:', renderToStaticMarkup(right));
```

```output
wrong: <div>0</div>
right: <div></div>
```

Two outputs that differ, from code that reads almost identically. The first
puts a stray `0` on the page.

## Why it works

React's model is **describe, compare, patch**, and every part of its design
follows from choosing that over "mutate the page directly".

When data changes, React calls your component again and gets a new
description. It then compares that description with the previous one, element
by element, and issues the smallest set of real DOM operations that make the
page match. The expensive thing — touching the DOM — is the only thing it
tries to avoid; calling your function is cheap, so it does that freely.

Two consequences explain most of what people find surprising.

**Your component must be a pure function of its props and state.** Not a style
rule: React decides when to call it, calls it twice in development to shake
out mistakes, and may throw the result away. A component that appends to an
array outside itself, or writes to the DOM directly, produces a different
answer on the second call and the comparison becomes meaningless.

**"Re-render" means the function ran again.** It does not mean the page was
rebuilt, and it does not necessarily mean the DOM changed at all. A component
can re-render a hundred times and produce byte-identical descriptions, in
which case React changes nothing. That is why "reduce re-renders" is bad
advice on its own, and why the performance block starts by asking what a
re-render actually costs.

The server renderer is the same model with the comparison removed. It builds
one description, turns it into a string, and stops — which is why it can do
props, composition and lists perfectly well while having nothing to say about
events or effects.

## Common mistakes

**Thinking JSX is HTML.** It is not, and the differences bite: `className`
rather than `class`, `htmlFor` rather than `for`, camelCase event props, and
`style` taking an object rather than a string.

**Using `&&` with a number on the left.** `items.length && <X/>` renders `0`
when the list is empty. Compare explicitly: `items.length > 0 && <X/>`.

**Expecting a component to re-run because you changed something.** React
re-renders in response to state and props, not to a mutated variable. Changing
a value that is not state changes nothing on screen.

**Doing work in the component body.** The body runs on every render, possibly
twice in development. Fetching, subscribing or writing to anything outside
belongs in an effect or an event handler.

**Assuming a re-render is a problem.** Most are free. Measure before
optimising, which the performance block does with real render counts.

## Practice

<details><summary>Three components, one of which puts something unexpected on the page. Which, and why?</summary>

```react quiz.tsx
import { renderToStaticMarkup } from 'react-dom/server';

type Cart = { items: string[]; total: number };

function Badge({ cart }: { cart: Cart }) {
  return <span>{cart.items.length && `${cart.items.length} items`}</span>;
}

function Total({ cart }: { cart: Cart }) {
  return <span>{cart.total ? `£${cart.total}` : null}</span>;
}

function Summary({ cart }: { cart: Cart }) {
  return <span>{cart.items.length > 0 && `${cart.items.length} items`}</span>;
}

const empty: Cart = { items: [], total: 0 };

console.log('Badge:  ', renderToStaticMarkup(<Badge cart={empty} />));
console.log('Total:  ', renderToStaticMarkup(<Total cart={empty} />));
console.log('Summary:', renderToStaticMarkup(<Summary cart={empty} />));
```

```output
Badge:   <span>0</span>
Total:   <span></span>
Summary: <span></span>
```

`Badge` renders a bare `0`. `items.length` is `0`, which is falsy, so `&&`
returns it — and `0` is one of the two values React renders rather than
skipping.

`Total` is correct, and it is worth seeing why it escapes. `cart.total` is
also `0`, but a ternary returns the *right-hand* branch when the test is
falsy, and that branch is `null`, which renders as nothing. The `&&` and the
ternary behave differently for exactly the same falsy value.

`Summary` is the fix: compare to get a real boolean, so the left operand of
`&&` is `false` rather than `0`.

The general rule is to make the left-hand side of `&&` a boolean, always. The
narrower rule — "watch out for `.length`" — misses `0` arriving from a price,
a count, an index or an id.

</details>
