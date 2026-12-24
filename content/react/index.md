---
title: Learn React
description: React from what it actually does upwards — rendering, props, state, effects and re-renders, with every component on these pages really rendered and asserted.
kind: track
nav: React
slug: index
reviewed: 2026-12-24
---

React is a library for describing what the screen should contain, given some
data. You write a function that returns a description; React works out what to
change in the real DOM so the page matches. That is the whole idea, and almost
every React bug is a misunderstanding of one half of it.

So this track is organised around the rendering model rather than around a
feature list. The first question answered is not "how do I use `useState`" but
"what does React do when something changes", because `useState`, effects, keys
and every performance question are consequences of that answer.

## How this track works

Every component on these pages was **really rendered** with **React 19.3.1**,
and the output is compared byte-for-byte on every build.

Most of them are rendered on the server, with `renderToStaticMarkup`, which
produces exactly the HTML you see. That covers props, composition, conditional
rendering, lists and context — and it is honest, because a string is a string.

Pages about **hooks, events and effects** are rendered in a real browser
instead, driven by headless Chrome, because those behaviours do not exist in a
string. When such a page shows a counter reaching 2, something clicked a real
button twice.

Warnings are part of the output, deliberately. React reports a missing `key`
or a bad update through `console.error`, not by failing, so a page that showed
only the rendered markup would silently drop the very thing it was about. When
you see a warning on these pages, that warning really appeared — and the
wording is React 19's, which differs from React 18's for several of them.

## This is not a track about a framework

There is no Next.js here, no bundler configuration, no router and no state
library. Those are worth learning and they are all downstream of this: each
one assumes you know what a re-render is and when one happens.

The examples are written in TypeScript, because that is how React is written
in 2026 and because the types catch a whole class of props mistake before it
renders. You do not need the [TypeScript track](/typescript/) first — the type
annotations here stay simple — but the two are companions.

## Before you start

You need JavaScript, properly: functions returning functions, array methods,
destructuring, spread, and promises. React is a library, not a language, and
every confusing thing it does is ordinary JavaScript behaving ordinarily. If
closures are hazy, read [closures](/javascript/closures/) first — the
stale-closure bug in the effects block is that lesson with a component
wrapped around it.
