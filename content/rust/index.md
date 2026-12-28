---
title: Learn Rust, in order
description: Learn Rust from zero in a fixed order, with ownership and borrowing taught properly and every compiler error on the site captured from the real compiler.
kind: track
nav: Rust
slug: index
reviewed: 2026-12-27
---

Most Rust tutorials explain the syntax and then leave you alone with the borrow
checker. That is the wrong way round. Ownership is not an advanced topic in
Rust — it is the first topic, because it decides what every later line is
allowed to do.

So this track is built around it. Lesson 1 assumes nothing, and each lesson
after it assumes only the lessons before it.

## The error pages are the point

Rust is the one language where the error message is the lesson. The compiler
does not just refuse your code: it draws the move, underlines the use, names
the trait that is missing and suggests the fix.

Every error page here prints that diagnostic **verbatim**, captured from the
pinned compiler on the build that published the page. Nothing on this track is
paraphrased from memory, and nothing is a screenshot from an older release.

That matters more here than elsewhere. Rust improves its diagnostics
constantly, and the wording changes between releases.

## The compiler is pinned, and the version is on every page

Every page that shows compiler output names the exact compiler that produced
it. Today that is **Rust 1.101.0**.

A page claiming an error message is making a claim about one compiler. Pinning
is what keeps that claim honest instead of approximately true.

## What makes this different

Three things, and they are all checkable rather than claimed.

**Every page explains why it works.** Not the syntax — the mechanism. Why
`let b = a;` makes `a` unusable. Why a reference needs a lifetime. Why `String`
and `&str` are two types and not one with a shortcut.

**Every code block was compiled.** Before a page ships, its examples are built
and run against the version named on the page. Examples that are *meant* to
fail are compiled too, and the build fails if they succeed.

**Every page says when it was checked.** Each page here carries a review date.

## Where people give up

Two places, and both get extra room on this track.

**Move semantics.** The moment `let b = a;` stops meaning what it means in
every other language you know. Most tutorials show it in four lines and move
on.

**`String` versus `&str`.** The most confusing type pair for newcomers, and the
one that turns a five-minute task into an hour of `&`, `*` and `.to_string()`
until it compiles.

:::note
Rust cannot run in your browser the way the Python and JavaScript tracks here
can. Its examples are compiled and executed on every build instead, and what
you see under each example is what the compiler and the program actually
printed.
:::
