---
title: Learn C#, in order
description: Learn C# from zero in a fixed order — 45 lessons, every example compiled and run before it shipped, plus error pages for when the compiler refuses.
kind: track
nav: 'C#'
slug: index
reviewed: 2026-12-25
---

Most C# tutorials start with a Visual Studio wizard and twelve files. This one is a
path: lesson 1 assumes nothing, and each lesson after it assumes only the lessons
before it. If you follow it in order you will never hit a page that depends on
something you have not read.

C# is a compiled language, so unlike the Python and JavaScript tracks here, its
examples cannot run in your browser. They are compiled and executed on every build
instead, and what you see under each example is what the compiler and the program
actually printed.

## What makes this different from the other C# tutorials

Three things, and they are all checkable rather than claimed.

**Every page explains why it works.** Not just the syntax — the mechanism. Why a
`struct` behaves differently from a `class` when you assign it. Why `==` on two
strings compares contents and on two arrays compares identity. Why the nullable
warning is trying to save you. That is the part that makes the syntax stick, and it
is the part most tutorials skip.

**Every code block was compiled and run.** Before a page ships, its examples are
built and executed against the .NET version named on the page. The output you see is
the output that was produced, including the compiler errors — those are captured the
same way, because a page about an error message should show the real one.

**Every page says when it was checked.** C# gains features every year, and a page
written for an older version can teach you more ceremony than you need. Each page
here carries a review date.

## Two things that will bite you

The places this track slows down on purpose, because they are where C# written by
someone from another language compiles and is wrong:

**A `struct` is copied and a `class` is not.** Assigning a class variable gives two
names for one object; assigning a struct copies every field. Block F takes that
apart, and lesson 22 shows it running.

**Numbers and dates format differently on different machines.** `1234567.ToString("N0")`
is `1,234,567` in one locale and `12,34,567` in another — this very track was written
on a machine where it is the second. Every example here that formats a number passes
`CultureInfo.InvariantCulture`, and the pages say why.
