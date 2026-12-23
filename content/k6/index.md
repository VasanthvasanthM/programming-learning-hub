---
title: Learn k6 load testing
description: Load testing with k6 from zero — virtual users, stages, checks and thresholds, and how to read the summary, with every script actually executed.
kind: track
nav: k6
slug: index
reviewed: 2026-12-23
---

Load testing answers one question: **what happens to this service when more
than one person uses it at once?** Almost every other performance question is
downstream of that, and almost every production surprise is a service that
was only ever tested by one request at a time.

k6 is the tool worth learning for it. Scripts are JavaScript, there is no GUI
to click through, a test file lives in the repository next to the code it
tests, and it exits non-zero when a threshold fails — which is what makes it
usable in CI rather than only on somebody's laptop.

## How this track works

Every script here runs against [the practice API](/k6/the-practice-api/), a
small local server started automatically when these pages are built. Nothing
here load-tests a public endpoint: those vary, they rate-limit, and they are
somebody else's bandwidth.

Every summary on every page was produced by **actually running the script**
with k6 2.4.0. The counts, the check results and the threshold verdicts are
real and are compared byte-for-byte on every build.

The latency percentiles are **masked**, shown as `<t>`, and that is the one
honest thing a page can do with them. Two identical runs differ in every
percentile, so a fixed number printed there would be a fact about one
machine on one afternoon dressed up as a fact about your code. What the
output does assert is everything that *is* reproducible — and that turns out
to be most of what you need.

## What load testing cannot tell you

Worth saying before the first lesson rather than after the fifth.

A load test measures your service under the traffic **you described**. It
does not discover the traffic your users will actually send, it does not
find correctness bugs, and a passing load test is not evidence that a system
is fast — only that it survived one particular guess about its future.

The guess is the hard part. The tool is the easy part, and it is what this
track teaches.

## Before you start

You need k6 installed; the first lesson covers it. You do not need a server
to test against — the practice API is included — and you do not need to know
JavaScript well. A k6 script uses almost none of the language: a function, an
object literal, and an arrow function for each check.
