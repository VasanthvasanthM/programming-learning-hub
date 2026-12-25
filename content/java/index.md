---
title: Learn Java, in order
description: Learn Java from zero in a fixed order — 45 lessons, every example compiled and run against OpenJDK 21 before publishing, plus error pages for when it breaks.
kind: track
nav: Java
slug: index
reviewed: 2026-12-24
---

Most Java tutorials are a pile of articles. This one is a path.

Lesson 1 assumes nothing. Each lesson after it assumes only the lessons before
it. Follow it in order and you will never hit a page that depends on something
you have not read.

## About running the examples

The other tracks on this site run in your browser. Java does not.

There is no honest way to put a real JVM behind a Run button on a site with no
backend, and a button that returned a canned string would be a lie.

Here is what happens instead. **Every example was compiled and run before the
page shipped**, with `javac` and `java` from OpenJDK 21. The block under each
example is what that run printed.

A stack trace on these pages is a real stack trace. A compiler error is a real
compiler error. When a page is rebuilt, every example on it runs again, and the
build fails if one line of output has changed.

So copy the code into a file and run it. You should see exactly what the page
shows — there is no `...` standing in for an import you have to guess, and no
fragment that only works inside some class you were not shown.

## What makes this different

**Every page explains why it works.** Not just the syntax, the mechanism:

- why `==` on two equal strings is sometimes true and sometimes false
- why an `int` wraps round instead of complaining
- why your list changed when you only passed it to a method

That is the part that makes syntax stick, and the part most tutorials skip.

**Every page is current.** Java 21 is a long-term support release, and it is not
the Java of tutorials written for Java 8. Records, `var`, switch expressions,
text blocks and null-pointer messages that name the exact thing that was null
all appear here. Where a modern feature replaces an old habit, you get both,
because you will still meet the old form in real code.

**Every page says when it was checked.** Each one carries a review date and the
exact JDK its output came from.
