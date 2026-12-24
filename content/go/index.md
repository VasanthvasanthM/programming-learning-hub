---
title: Learn Go, in order
description: Learn Go from zero in a fixed order — 45 lessons, every example compiled and run before it shipped, plus error pages for when the compiler refuses.
kind: track
nav: Go
slug: index
reviewed: 2026-12-24
---

Most Go tutorials assume you already program in something else and skip straight to
goroutines. This one is a path: lesson 1 assumes nothing, and each lesson after it
assumes only the lessons before it. If you follow it in order you will never hit a
page that depends on something you have not read.

Go is a compiled language, so unlike the Python and JavaScript tracks here, its
examples cannot run in your browser. They are compiled and executed on every build
instead, and what you see under each example is what the compiler and the program
actually printed.

## What makes this different from the other Go tutorials

Three things, and they are all checkable rather than claimed.

**Every page explains why it works.** Not just the syntax — the mechanism. Why an
unused variable stops the build. Why appending to a slice sometimes changes another
slice. Why embedding is not inheritance, however much it looks like it. That is the
part that makes the syntax stick, and it is the part most tutorials skip.

**Every code block was compiled and run.** Before a page ships, its examples are
built and executed against the Go version named on the page. The output you see is
the output that was produced, including the compiler errors — those are captured
the same way, because a page about an error message should show the real one.

**Every page says when it was checked.** Go changes, and a page that was right two
releases ago can be wrong now. Each page here carries a review date.

## Go is not Python with semicolons

The two places this track will slow you down on purpose, because they are where
people coming from other languages write Go that compiles and is wrong:

**Errors are values, not exceptions.** There is no `try`, no `catch`, and no
stack unwinding to rescue you. A function that can fail returns an error alongside
its result, and you decide what to do with it on the line after the call. Block E
is built around that.

**There are no classes.** Go has structs, methods and interfaces, and it has
embedding, which looks like inheritance in the way that matters least. Block F
takes that apart rather than pretending the words mean the same thing.
