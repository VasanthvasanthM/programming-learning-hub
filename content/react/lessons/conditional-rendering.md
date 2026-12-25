---
title: Conditional rendering
description: Four ways to show something only sometimes, which to use when, and the two values that render when you expected nothing.
kind: lesson
track: react
block: A · Rendering
order: 3
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: Use an `if` before the return for whole branches, a ternary for either-or inside JSX, and `&&` for show-or-nothing. Make the left side of `&&` a real boolean, because `0` renders.
faq:
  - question: Which should I use?
    answer: An `if` with an early return for whole-component branches, a ternary when it is one thing or another, and `&&` when it is one thing or nothing.
  - question: Why did a 0 appear on my page?
    answer: `&&` returns its left operand when that is falsy, and React renders `0`. Compare explicitly, such as `items.length > 0 && ...`.
  - question: Can I use if inside JSX?
    answer: No. JSX takes expressions, and `if` is a statement. Use a ternary, or move the `if` above the return.
  - question: How do I render nothing?
    answer: Return `null`. React renders nothing for `null`, `undefined`, `false` and an empty array.
  - question: Does a hidden branch still run its hooks?
    answer: Only if it is rendered. A component you do not render runs nothing — which is why state inside it is lost when it disappears.
---

Four ways, and each has a situation it fits.

:::syntax
```javascript
if (!user) return <Login />;                 // whole-component branch
{isAdmin ? <Admin /> : <User />}             // one or the other
{hasItems && <Cart />}                       // one or nothing
{status === 'loading' && <Spinner />}        // a real boolean
```
:::

On this page you will learn:

- which form to reach for
- why `0` and `NaN` appear when you expected nothing
- how to render nothing at all
- what happens to state in a branch that disappears

## if, before the return

Best when the whole output differs.

```react branches.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Greeting({ user }: { user: string | null }) {
  // Whole-component branch, read top to bottom.
  if (user === null) return <a href="/login">sign in</a>;
  return <p>hello {user}</p>;
}

console.log(renderToStaticMarkup(<Greeting user="Ada" />));
console.log(renderToStaticMarkup(<Greeting user={null} />));
```

```output
<p>hello Ada</p>
<a href="/login">sign in</a>
```

## A ternary, inside JSX

Best when one small part differs.

```react ternary.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Status({ online }: { online: boolean }) {
  return (
    <p>
      status: {online ? <strong>online</strong> : <em>offline</em>}
    </p>
  );
}

console.log(renderToStaticMarkup(<Status online />));
console.log(renderToStaticMarkup(<Status online={false} />));
```

```output
<p>status: <strong>online</strong></p>
<p>status: <em>offline</em></p>
```

## && for show-or-nothing

```react and.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Warning({ expired }: { expired: boolean }) {
  return (
    <div>
      <span>account</span>
      {expired && <strong>expired</strong>}
    </div>
  );
}

console.log(renderToStaticMarkup(<Warning expired />));
console.log(renderToStaticMarkup(<Warning expired={false} />));
```

```output
<div><span>account</span><strong>expired</strong></div>
<div><span>account</span></div>
```

`false` renders as nothing, so the second output has no `<strong>`.

## The values that render

This is the trap.

```react falsy.tsx
import { renderToStaticMarkup } from 'react-dom/server';

const values: Array<[string, unknown]> = [
  ['false', false],
  ['null', null],
  ['undefined', undefined],
  ['empty string', ''],
  ['zero', 0],
  ['empty array', []],
];

for (const [label, value] of values) {
  console.log(`${label.padEnd(13)} -> ${JSON.stringify(renderToStaticMarkup(<p>{value as never}</p>))}`);
}
```

```output
false         -> "<p></p>"
null          -> "<p></p>"
undefined     -> "<p></p>"
empty string  -> "<p></p>"
zero          -> "<p>0</p>"
empty array   -> "<p></p>"
```

Everything renders as nothing **except `0`**.

So this is a bug:

```react zero.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Cart({ count }: { count: number }) {
  return (
    <div>
      {/* count is 0, which is falsy, so && returns 0 — and 0 renders. */}
      {count && <span>{count} items</span>}
    </div>
  );
}

function CartFixed({ count }: { count: number }) {
  return (
    <div>
      {/* A real boolean, so && returns false, which renders as nothing. */}
      {count > 0 && <span>{count} items</span>}
    </div>
  );
}

console.log('broken, empty cart:', renderToStaticMarkup(<Cart count={0} />));
console.log('fixed,  empty cart:', renderToStaticMarkup(<CartFixed count={0} />));
console.log('broken, full cart: ', renderToStaticMarkup(<Cart count={2} />));
```

```output
broken, empty cart: <div>0</div>
fixed,  empty cart: <div></div>
broken, full cart:  <div><span>2 items</span></div>
```

:::warning
Make the left side of `&&` a boolean, always. `count &&` is a bug waiting for
an empty cart; `count > 0 &&` is not. The same applies to `items.length`, a
price, an index and an id.
:::

## Rendering nothing

Return `null`.

```react nothing.tsx
import { renderToStaticMarkup } from 'react-dom/server';

function Banner({ message }: { message: string | null }) {
  // Nothing to say, so nothing to render.
  if (message === null) return null;
  return <aside>{message}</aside>;
}

console.log(JSON.stringify(renderToStaticMarkup(<Banner message="hello" />)));
console.log(JSON.stringify(renderToStaticMarkup(<Banner message={null} />)));
```

```output
"<aside>hello</aside>"
""
```

## Which to use

| Situation | Use |
| --- | --- |
| The whole output differs | `if` with an early return |
| One thing or another, inline | A ternary |
| One thing or nothing | `&&` with a boolean |
| Nothing at all | `return null` |
| Three or more cases | An object lookup, or `switch` above the return |
| A branch whose state must survive | Render both and hide one with CSS |

## Why it works

JSX takes **expressions**, not statements. That single fact explains the whole
list.

`if` is a statement, so it cannot appear inside `{...}`. It has to go above the
return, which is why whole-component branches read as ordinary code. A ternary
*is* an expression, so it fits inside the braces, as does `&&`.

`&&` is not a React feature at all. It is JavaScript's operator: return the
left side if it is falsy, otherwise the right. React then renders whatever it
gets — and it skips `false`, `null`, `undefined` and empty arrays, but renders
numbers and strings. `0` is falsy *and* a number, so it falls into the gap.

The state question follows from how React decides what is the same component.
A branch that is not rendered produces no element, so React unmounts whatever
was there and its state is discarded. Switching back gives you a fresh
component, not the one you left.

## Common mistakes

- **`count && <X/>`.** Renders `0`. Compare explicitly.
- **An `if` inside JSX.** Not possible; move it up or use a ternary.
- **Nested ternaries.** Two is already hard to read. Use an early return or a
  lookup.
- **Expecting state to survive a hidden branch.** It does not; the component
  was unmounted.
- **Returning `undefined`.** Return `null` for "nothing", which is explicit.

:::keypoints
- `if` above the return, ternary or `&&` inside JSX.
- `0` and `NaN` render. `false`, `null`, `undefined` and `[]` do not.
- Always compare to get a boolean before `&&`.
- A branch that disappears loses its state.
:::

## Practice

<details><summary>Switching tabs loses what the user typed. Why, and when is that wrong?</summary>

```react-dom tabs.tsx
import { useState } from 'react';

function Notes() {
  const [text, setText] = useState('');
  return (
    <input id="notes" value={text} onChange={(e) => setText(e.target.value)} />
  );
}

export default function Tabs() {
  const [tab, setTab] = useState<'notes' | 'other'>('notes');
  return (
    <div>
      <span>tab {tab} </span>
      {tab === 'notes' ? <Notes /> : <span>other tab</span>}
      <button id="other" onClick={() => setTab('other')}>
        other
      </button>
      <button id="back" onClick={() => setTab('notes')}>
        back
      </button>
    </div>
  );
}

export const steps = [
  { type: ['#notes', 'hello'] },
  { click: '#other' },
  { click: '#back' },
];
```

```output
mount: tab notes otherback
type "hello" into #notes: tab notes otherback
click #other: tab other other tabotherback
click #back: tab notes otherback
```

The typing is gone. Switching away stopped rendering `Notes`, so React
unmounted it and threw away its state. Switching back mounted a brand new one.

That is correct behaviour and usually what you want — a closed dialog should
not remember half-finished input forever.

When it is wrong, do not reach for a conditional at all. Render both and hide
one, so neither is ever unmounted:

```react-dom tabs-kept.tsx
import { useState } from 'react';

function Notes({ hidden }: { hidden: boolean }) {
  const [text, setText] = useState('');
  return (
    <span style={{ display: hidden ? 'none' : 'inline' }}>
      <input id="notes" value={text} onChange={(e) => setText(e.target.value)} />
      <span> kept: {text || '(empty)'}</span>
    </span>
  );
}

export default function Tabs() {
  const [tab, setTab] = useState<'notes' | 'other'>('notes');
  return (
    <div>
      <span>tab {tab} </span>
      <Notes hidden={tab !== 'notes'} />
      {tab === 'other' && <span>other tab</span>}
      <button id="other" onClick={() => setTab('other')}>
        other
      </button>
      <button id="back" onClick={() => setTab('notes')}>
        back
      </button>
    </div>
  );
}

export const steps = [
  { type: ['#notes', 'hello'] },
  { click: '#other' },
  { click: '#back' },
];
```

```output
mount: tab notes  kept: (empty)otherback
type "hello" into #notes: tab notes  kept: hellootherback
click #other: tab other  kept: helloother tabotherback
click #back: tab notes  kept: hellootherback
```

The text survived, because `Notes` was never unmounted — only hidden.

The cost is that the hidden branch keeps rendering and keeps its effects
running. Use it when the state is worth preserving, not by default.

</details>
