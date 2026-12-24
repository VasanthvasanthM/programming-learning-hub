---
title: Learn TypeScript
description: TypeScript from the type system up: shapes, narrowing, generics and the strict flags. Every compiler error on these pages was really produced by tsc.
kind: track
nav: TypeScript
slug: index
reviewed: 2026-12-23
---

TypeScript is a type checker that runs before your code does.

It has no runtime of its own. Once it has finished, the types are deleted and
what actually executes is plain JavaScript. Almost every confusion on this
track comes from forgetting one half of that sentence.

So these lessons are built around the checker, not around a list of keywords.
What does it know? How did it learn it? Where does it stop being able to help?

## How this track works

Every example was compiled with **TypeScript 7.1.2**, and the errors on these
pages are the real ones, compared byte for byte on every build.

That matters more here than elsewhere, because on a TypeScript page the *error*
is usually the lesson. When a page says `any` defeats the checker, you see:

```text
example.ts(4,7): error TS2322: Type 'string' is not assignable to type 'number'.
```

with the code, the column and the wording exactly as tsc prints them. Not a
paraphrase, and not an error that was true three versions ago.

Each page also names the **compiler options it assumes**. Those are not a
detail: under `strict: false` about half the errors here do not exist at all.

## Read this before lesson one

Node will run a `.ts` file directly. It does **not** check the types.

```text
$ node broken.ts
ran anyway
```

That file had a type error in it. Node deleted the annotations, ran what was
left, and exited 0.

This catches people who assume "it ran, so it compiles". It did not compile.
Nothing tried. [Why tsc and Node disagree](/typescript/tsc-vs-node/) is lesson
two for that reason.

## Before you start

You need JavaScript: functions, objects, arrays, destructuring and promises.
TypeScript adds a type system on top of a language this track assumes you can
already read.

If `const { a, ...rest } = obj` is unfamiliar, start with the
[JavaScript track](/javascript/) and come back.

You do not need a build tool, a bundler or a framework. Everything here is one
file and one `tsc` command.
