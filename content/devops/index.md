---
title: Learn DevOps, in order
description: Linux, Git, Docker, CI/CD, Kubernetes, cloud, Terraform and observability — 54 lessons that explain the mechanism, not just the commands.
kind: track
nav: DevOps
slug: index
reviewed: 2026-12-20
---

DevOps is usually taught as a pile of commands. You are shown `docker run`, you
copy it, it works, and you have learned nothing you can use when it stops
working. This track is built the other way round: every page explains what the
command actually did to your machine, your network or your cluster, so that the
next unfamiliar command is readable rather than magic.

The order matters here more than in a language track. Containers only make
sense once you know what a process is. Kubernetes only makes sense once you
know what a container is. Pipelines only make sense once you can read a shell
script. So the path starts at the Linux layer and never asks you to accept
something on faith that a later lesson will explain.

## What makes this different from the other DevOps tutorials

**The arithmetic is shown.** An error budget, a container's layer sizes, a
replica count, a backoff schedule and a rate limiter are all just numbers with
rules attached. Where a page makes a numeric claim, the number is computed on
the page and you can check it.

**The examples that can run, do run.** Every Git lesson here drives a real
repository in a temporary directory and shows the real output, hashes masked
because they differ on every run. Nothing about merges or rebases is asserted
from memory.

**The examples that cannot run say so.** There is no cloud account, no
cluster and no daemon behind this site, so a `kubectl` transcript is labelled
as a transcript rather than dressed up as a live result. What is computable
about Kubernetes — manifest validation, replica and probe arithmetic,
autoscaler maths — is computed instead.

**Every page says what breaks.** Each lesson carries the real error text you
will see, a symptom-to-cause table, and a note on what the tutorial version
leaves out that production does not forgive.
