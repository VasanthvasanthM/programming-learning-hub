---
title: Learn Java, in order
description: Learn Java from zero in a fixed order — 45 lessons, every example compiled and run against OpenJDK 21 before publishing, plus error pages for when it breaks.
kind: track
nav: Java
slug: index
reviewed: 2026-12-23
---

Most Java tutorials are a pile of articles, and the pile is worse here than in
other languages: Java has thirty years of accumulated advice behind it, much of
it describing a version nobody runs any more. This track is a path instead.
Lesson 1 assumes nothing, and each lesson after it assumes only the lessons
before it.

## About running the examples

The other tracks on this site run in your browser. Java does not, and this page
will not pretend otherwise — there is no honest way to put a real JVM behind a
Run button on a site with no backend, and a button that returned a canned string
would be a lie dressed as a feature.

What happens instead: **every example here was compiled and executed before the
page shipped**, with `javac` and `java` from OpenJDK 21, and the block beneath
each example is the output that run produced. If an example prints a stack trace
or a compiler error, that is a real stack trace from a real failed run, captured
by the build. When a page is rebuilt, every example on it is compiled and run
again and the build fails if a single line of output has changed. Copy the code
into a file, run it yourself, and you should see exactly what the page shows.

So the code you need is always complete and always copyable: no `...` standing in
for an import you have to guess, and no fragment that only compiles inside some
unshown class.

## What makes this different from the other Java tutorials

**Every page explains why it works.** Not just the syntax — the mechanism. Why
`==` on two equal strings is sometimes true and sometimes false. Why an `int`
silently wraps round instead of complaining. Why your list changed when you only
passed it to a method. That is the part that makes the syntax stick, and it is
the part most tutorials skip.

**Every page is current.** Java 21 is a long-term support release, and the
language in it is not the Java of the tutorials written for Java 8: there are
`record`s, `var`, switch expressions, text blocks and helpful null-pointer
messages that name the exact expression that was null. Where a modern feature
replaces an older habit, the page says so and shows both, because you will still
meet the old form in real code.

**Every page says when it was checked.** Each one carries a review date and the
exact JDK version its output came from.
