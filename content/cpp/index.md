---
title: Learn C++, in order
description: Learn C++ from zero in a fixed order — 45 lessons, every example compiled and run against GCC 16 before publishing, plus error pages for when it breaks.
kind: track
nav: C++
slug: index
reviewed: 2026-12-26
---

C++ is the language people most often learn twice. The first time from a course
that teaches it as C with classes, and the second time properly, after a decade
of habits that the language stopped needing in 2011.

This track teaches the second version first. Modern C++ — `std::vector` rather
than `new[]`, `std::string` rather than `char*`, smart pointers rather than
manual `delete`, and `auto` where it helps. The older forms appear where you
need to recognise them, and are labelled as the older forms.

## What makes this different

**Every example was compiled and run.** Before a page ships, its code is built
with GCC 16 and executed, and the output on the page is what came back. When
the compiler disagrees with the explanation, the explanation is what changes.

That matters more in C++ than anywhere else, because the language has more
places where plausible code does something other than what it says. Several
pages here exist because the first draft was wrong and the compiler said so.

**Undefined behaviour is named, not hidden.** Where the standard says a program
may do anything — reading past the end of a vector, using a dangling reference,
signed overflow — the page says so and does not print an output block, because
there is no correct output to print. A tutorial that shows "what it does on my
machine" for undefined behaviour is teaching you to rely on luck.

**The compiler is part of the lesson.** C++ error messages are long, and reading
them is a skill. The error pages here show the real diagnostic and work through
what each part of it is telling you.

Two of them are shortened, and say so where the block sits: a linker error
carries the absolute path of `ld.exe` and a randomly named temporary object
file, and the candidate list for a missing `operator<<` runs to about ninety
lines quoting the path of every standard header. Neither would be the same on
your machine, so neither is one of the outputs this site checks byte for byte.

## What the examples are built with

Every page states the version it was checked against. At the time of writing that
is GCC 16 with `-std=c++20`, linked statically so the examples do not depend on
what else is installed.

Where behaviour differs between compilers or standard libraries — exception
message wording, `std::map` iteration details, the size of `long` — the page says
which part is specific and which is guaranteed by the standard.
