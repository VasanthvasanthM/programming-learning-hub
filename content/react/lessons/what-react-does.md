---
title: What React actually does
description: A component is a function that returns a description of the screen, not HTML. What React compares, what it changes, and which values render as nothing.
kind: lesson
track: react
block: A · Rendering
order: 1
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-24
answer: A component is a function that returns a description of the screen. React calls it, compares the new description with the old one, and changes only the DOM nodes that differ. Your function never touches the page itself.
faq:
  - question: Is JSX the same as HTML?
    answer: No. JSX is shorthand for function calls that build plain objects. Those objects describe elements. Nothing is HTML until React turns the description into markup.
  - question: What is a React element?
    answer: A plain object with a type, props and children. You can print it. It holds no DOM node, and nothing has been drawn when it exists.
  - question: Does React re-render the whole page when state changes?
    answer: No. It calls the components below the change, compares the result, and updates only the DOM nodes that differ. Re-render means the function ran again.
  - question: Why must a component be a pure function of its props?
    answer: React decides when to call it, calls it twice in development, and may throw the result away. So it must give the same answer every time for the same input.
  - question: What does the server renderer do differently?
    answer: It builds one HTML string and stops. No events, no effects. That is still enough to show props, composition and lists, which is most of what a component does.
---

A component is a function. You give it data, it returns a **description** of
what the screen should look like.

It does not touch the page. It does not return HTML.

On this page you will learn:

- what a component actually returns
- why JSX is a function call rather than a template language
- which values render as nothing, and the two that do not
- what React compares, and what it changes

:::syntax
```javascript
function Greeting({ name }) {      // a component: data in, description out
  return <p>Hello, {name}.</p>;    // JSX, not HTML and not a DOM node
}

<Greeting name="Ada" />            // { type: Greeting, props: { name: "Ada" } }
```

A component is a plain function. JSX is a call that builds a plain object.
:::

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

So the thing JSX gives you is a plain object. Its `type` is the function. Its
`props` are the data. It is not a DOM node.

Turning it into markup is a separate step. That happened on the last line.

Four words get used loosely for four different things. They are worth keeping
apart.

| The thing | What it actually is |
| --- | --- |
| A component | A function — props in, a description out |
| JSX | Syntax for a call that builds that description |
| An element | A plain object: `type`, `props`, `children` |
| A DOM node | What React creates later, from the element |

:::note
Nothing has been drawn while an element exists. You can print one, store one,
or throw one away, and the page never notices.
:::

## JSX is a function call

`<p className="x">text</p>` becomes a call that returns
`{ type: 'p', props: { className: 'x', children: 'text' } }`.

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

This is why there is no template syntax to learn. JSX is an **expression**, so
you can do anything with it that you can do with a value:

- put one in a variable
- return one from a function
- pass one as a prop
- keep an array of them

Which means there is nothing new to learn for branching or looping either.

| You want | In a template language | In JSX |
| --- | --- | --- |
| A choice | `{% if %}` | `cond ? <A /> : <B />` |
| This or nothing | `{% if %}` | `cond && <A />` |
| A list | `{% for %}` | `items.map(...)` |
| A fragment of markup in a variable | Not possible | `const row = <li />` |

Conditionals and loops are just JavaScript:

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

## What renders as nothing

Some values disappear. Some do not. This one catches everybody.

| Value | Renders as |
| --- | --- |
| `false` | nothing |
| `null` | nothing |
| `undefined` | nothing |
| `''` | nothing |
| `[]` | nothing |
| `0` | `0` |
| `NaN` | `NaN` |

Here is that table being produced, rather than asserted.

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

`false`, `null`, `undefined` and an empty array render as nothing.

:::warning
**`0` and `NaN` render as themselves.** That is the bug behind every page
showing a mystery `0` where a count should be.
:::

:::note
The last line of that output is React complaining about `NaN` through
`console.error`. It says nothing at all about `0`, which is the far commoner
mistake — so the louder problem is the one React does not warn you about.
:::

Here is the bug:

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

`items.length` is `0`. `&&` returns the left side when it is falsy. And `0`
renders.

Fix it by comparing, so the left side is a real `false`:

```text
{items.length && <span>…</span>}       0 appears on the page
{items.length > 0 && <span>…</span>}   nothing appears
```

## Why it works

React's job is three steps: **describe, compare, change.**

| Step | What React does | What it costs |
| --- | --- | --- |
| Describe | Calls your component to get a new element tree | Cheap — so React does it freely |
| Compare | Checks the new description against the previous one | Cheap |
| Change | Touches only the DOM nodes that actually differ | Expensive — so React does as little as it can |

Touching the DOM is the slow part, so React avoids it. Calling your function is
cheap, so React does it whenever it likes.

Two things follow from that.

**Your component must be predictable.** Same props, same output, every time.
React decides when to call it and calls it twice in development. A component
that changes something outside itself gives a different answer each time.

**"Re-render" means the function ran again.** It does not mean the page was
rebuilt. If the new description matches the old one, React changes nothing at
all.

### What actually starts a render

| A render happens when | It does not happen when |
| --- | --- |
| State changed | A plain variable changed |
| Props changed | A value outside the component changed |
| The parent re-rendered | You edited an object in place |

Nothing on the right-hand side is a signal React can see.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Writing `class` or `for` in JSX | React warns, the attribute is ignored | `className` and `htmlFor`; `style` takes an object |
| `{items.length && <X />}` | A bare `0` appears on the page | `{items.length > 0 && <X />}` |
| Expecting a changed variable to update the screen | Nothing moves | Only state and props start a render |
| Doing work in the component body | It runs on every render, twice in development | Put it in an effect or an event handler |
| Treating the returned element as a DOM node | It has no `nodeType` and no parent | It is a description; React builds the node later |

## Practice

<details><summary>Three components. One puts something unexpected on the page. Which?</summary>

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

`Badge` prints a bare `0`.

`items.length` is `0`, which is falsy, so `&&` hands back the `0` — and `0` is
one of the two values React actually renders.

`Total` is fine, and it is worth seeing why. `cart.total` is also `0`. But a
ternary returns its *right* branch when the test is falsy, and that branch is
`null`. `null` renders as nothing.

So `&&` and `?:` behave differently for the very same falsy value.

`Summary` is the fix: compare first, so `&&` gets a real `false`.

The rule: make the left side of `&&` a boolean, always. "Watch out for
`.length`" is too narrow — `0` also arrives as a price, a count, an index or
an id.

</details>

:::keypoints
- A component is a function: props in, a description of the screen out.
- JSX is a function call that builds a plain object — not HTML, not a DOM node.
- React describes, compares, then changes only the DOM nodes that differ.
- "Re-render" means your function ran again, not that the page was rebuilt.
- `false`, `null`, `undefined` and `[]` render as nothing; `0` and `NaN` render themselves.
- Make the left side of `&&` a real boolean, always.
:::
