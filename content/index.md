---
title: Learn programming properly, and see the code actually run
description: Free tutorials for Python, JavaScript, SQL, Java, Go, Rust and more. Every example is executed before the page ships, so the output you read is real.
kind: home
slug: index
reviewed: 2026-12-28
---

## Most tutorials show you code. This one shows you what it did.

Try this in your head first. What does Python print?

```python
print(0.1 + 0.2)
print(0.1 + 0.2 == 0.3)
```

```output
0.30000000000000004
False
```

Not `0.3`. Not `True`.

That output was not typed by hand. It was produced by running those two lines on
Python 3.13.2 during the build of this page, and the build fails if the two ever
disagree. The same is true of **every example on this site**.

Other tutorials write their output from memory, and memory is wrong often
enough to matter. A site that runs its own examples cannot quietly go stale —
when a language changes, the build breaks before you ever read it.

Every page also explains the **mechanism** under the syntax, shows the day it
was last reviewed and the version it ran on, and loads fast on a cheap phone.
