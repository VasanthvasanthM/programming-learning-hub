---
title: Low-level design, in order
description: Learn low-level design as a path, not a pile of pattern articles — ten principles, eighteen patterns and fifteen design problems, all in runnable Python.
kind: track
slug: index
nav: LLD
reviewed: 2026-12-20
---

Low-level design is the part of an interview where you are handed a short sentence
— "design a parking lot" — and asked to turn it into classes. High-level design is
about boxes and arrows between services. Low-level design is about what happens
inside one of those boxes: which objects exist, what each one owns, and which
object is allowed to call which.

This track is ordered. The principles come first because every pattern is an
application of one of them, and the design problems come last because each one is
a pattern you already met, wearing a domain costume.

## Everything here is Python you can run

Most low-level design material is written in Java, and most of it does not run at
all — it is a fragment of a class with three dots in the middle. Every example on
this track is a complete program that was executed before the page shipped, and
the output you read is the output it printed.

Python is used because it runs here, in the page, with nothing to install. The
ideas are not language-specific: `ABC` and `abstractmethod` are an interface,
`Protocol` is an interface you do not have to inherit, `Enum` is a fixed set of
states, and `dataclass` is a value object. Where Python makes a pattern shorter
than it would be in a language without first-class functions, the page says so —
because an interviewer who works in Java will expect the longer form and you
should know why yours is shorter.

## What an interviewer is actually scoring

Not the number of patterns you can name. Four things, in this order:

**Did you clarify the requirements before designing?** A candidate who starts
drawing classes from the first sentence has skipped the only step that is
genuinely hard.

**Can you name the entities and say what each one owns?** Most weak answers fail
here: everything becomes a manager class holding lists of everything else.

**Does the design survive one change?** Every design problem on this track ends
with the extension question an interviewer asks, because that question is the
real test — the first design is never the thing being graded.

**Do you know where it breaks under concurrency?** Two people taking the last
seat. Two cars taking the last parking space. Every design problem page has a
section on this, because it is the most common thing candidates forget.

## How to use this track

Read the ten principles in order; they take about an hour and they make the rest
of the track read faster. Then read the patterns — each page shows the problem
the pattern solves first, so you can recognise it later from the problem rather
than from the name. Then work the design problems with the page closed, and open
it to compare.
