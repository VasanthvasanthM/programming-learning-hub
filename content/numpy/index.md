---
title: Learn NumPy
description: NumPy from zero — arrays, dtypes, shape, broadcasting, axes and the view-versus-copy rule, with every array printed by actually running the code.
kind: track
nav: NumPy
slug: index
reviewed: 2026-12-27
---

NumPy is the array library the rest of scientific Python is built on. pandas,
scikit-learn, SciPy and every plotting library hand you NumPy arrays
underneath, so the hour you spend here is repaid on all of them.

A Python list holds pointers to objects scattered across memory. A NumPy
array holds the numbers themselves, side by side, all of one type. Almost
everything that is surprising about NumPy follows from that one sentence.

## How this track works

Every example runs with **NumPy 2.5.4 on Python 3.13**, pinned exactly in
`requirements.txt`. The version matters more than it looks: NumPy decides how
an array prints, so a different version can change the output on this page
without anything being wrong with the code.

Every output block was produced by **actually running the code above it**. The
build executes each example and compares what it printed, character for
character, against what the page claims. A page whose output drifted does not
ship.

NumPy output is reproducible, which is worth knowing if you have been burned
by this elsewhere. Arrays print at a fixed width of 75 characters — NumPy does
not read your terminal size — so the arrays below look the same on your
machine as they do here.

## Where people get stuck

Three things cause most real NumPy bugs, and none of them is syntax:

- **Views.** Slicing does not copy. Writing to a slice writes to the original.
- **Broadcasting.** Shapes that do not match are sometimes stretched and
  sometimes rejected, by a rule worth learning once.
- **Axes.** `axis=0` means "down the rows" in some places and reads like the
  opposite to most people on first contact.

Each gets a lesson of its own rather than a footnote.

## Before you start

You need Python and NumPy:

```text
python -m pip install -r requirements.txt
```

You do not need SciPy, pandas or a notebook. Every example here is a plain
script you can save and run.
