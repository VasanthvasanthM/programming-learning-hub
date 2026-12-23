---
title: Learn TypeScript
description: TypeScript from the type system up — structural typing, narrowing, generics and the strict flags, with every compiler error on these pages really produced by tsc.
kind: track
nav: TypeScript
slug: index
reviewed: 2026-12-23
---

TypeScript is a type checker that runs before your code does. It produces no
runtime of its own: once it has finished, the types are deleted and what
executes is JavaScript. Almost every confusion on this track comes from
forgetting one half of that sentence.

So this track is organised around the checker rather than around syntax. You
will not find a tour of keywords here. You will find what the checker knows,
how it learns it, where it stops being able to help, and what each strict flag
actually buys.

## How this track works

Every example was compiled with **TypeScript 7.1.2** and the diagnostics on
these pages are the real ones, compared byte-for-byte on every build.

That matters more here than on the other tracks, because on a TypeScript page
the *error* is usually the lesson. When a page says that `any` defeats the
checker, it shows you:

```text
example.ts(4,7): error TS2322: Type 'string' is not assignable to type 'number'.
```

with the code, the column and the wording exactly as tsc prints them — not a
paraphrase, and not an error that was true in an older release. Error codes
and message wording change between compiler versions, so the version is
pinned and stated on every page.

Each page also names the **compiler options it assumes**, because they are not
a detail. Under `strict: false` roughly half the errors on this track do not
exist at all, and a page that does not say which it means is not making a
checkable claim.

## The thing to understand before lesson one

Node 24 will run a `.ts` file directly. It does **not** typecheck it.

```text
$ node broken.ts
ran anyway
```

That file had a type error in it. Node strips the annotations and executes
what is left, so the program ran, printed, and exited 0 — with a type error
still in the source. Node is not a TypeScript compiler and never claimed to
be.

This catches people who assume "it ran, so it compiles". It does not compile;
nothing tried. [Why tsc and Node disagree](/typescript/tsc-vs-node/) is the
second lesson of this track for that reason, and the habit it teaches — run
the checker as its own step, in CI, and never infer type safety from a
successful run — is the one habit worth taking away from the whole track.

## Before you start

You need JavaScript: functions, objects, arrays, destructuring and promises.
TypeScript adds a type system on top of a language this track assumes you can
already read. If `const { a, ...rest } = obj` is unfamiliar, start with the
[JavaScript track](/javascript/) and come back.

You do not need a build tool, a bundler or a framework. Everything here is one
file and one `tsc` invocation.
