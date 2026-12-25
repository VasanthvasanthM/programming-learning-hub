---
title: What continuous integration actually is
description: CI is a machine that builds and tests every push, so a mistake is found in minutes rather than weeks. What it costs, what it buys, and the commands to read a run.
kind: lesson
track: devops
block: D · CI/CD
order: 24
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Continuous integration means a machine builds and tests your code on every push, rather than someone doing it by hand before a release. The value is the speed of the feedback — a bug found two minutes after you wrote it costs a fraction of one found in production.
faq:
  - question: What is the difference between CI, continuous delivery and continuous deployment?
    answer: CI builds and tests every change. Continuous delivery keeps every passing change releasable and deploys on a human decision. Continuous deployment removes that decision and ships every passing change automatically.
  - question: Do I need CI for a solo project?
    answer: It pays for itself as soon as you have tests worth running or a build worth doing. On a small project the real win is not catching other people's mistakes but having the build run somewhere other than your laptop, which proves it is reproducible.
  - question: Why does CI catch things that pass on my machine?
    answer: Because a runner starts from nothing. It has no cached dependencies, no environment variables you set months ago and forgot, and no files you never committed. That difference is most of CI's value.
  - question: Should CI deploy to production?
    answer: Eventually, with a gate. Start with build and test only, add a deploy to staging, and add production once the pipeline has earned trust. A pipeline nobody believes gets ignored, which is worse than not having one.
  - question: What makes a CI pipeline worth having?
    answer: Speed and trust. If it takes 40 minutes people stop waiting for it, and if it fails randomly people stop reading it. A fast pipeline that is believed is worth more than a thorough one that is not.
---

Continuous integration is a machine that builds and tests your code **every time
you push**, instead of somebody doing it by hand before a release.

That is the whole idea. The rest of this block is the mechanics of making it
happen on GitHub. This page is about why it is worth the setup.

On this page you will learn how to:

- read a run list, and find the failing step without wading through logs
- see why a runner starting from nothing is the whole point
- tell continuous integration, delivery and deployment apart
- order the stages of a pipeline so failures arrive cheaply

:::syntax
```bash
gh run list --limit 5
gh run view <id> --log-failed
```

`--log-failed` prints only the step that broke, not the whole log.
:::

## The commands at a glance

These read what a pipeline did. The whole block uses them.

| Command | What it does |
| --- | --- |
| `gh run list` | Recent runs, with status and branch |
| `gh run view <id>` | What one run did, job by job |
| `gh run view <id> --log` | The full logs |
| `gh run view <id> --log-failed` | **Only the failing step's log** |
| `gh run watch` | Follow a run as it happens |
| `gh run rerun --failed` | Re-run only the jobs that failed |
| `gh run cancel <id>` | Stop a run |
| `gh workflow list` | The workflows in this repository |

```bash
$ gh run list --limit 5
STATUS  TITLE                      WORKFLOW  BRANCH          EVENT         ID           ELAPSED  AGE
✓       Add the contact page       CI        add-contact     pull_request  12583920471  2m14s    4m
✗       Fix the opening hours      CI        main            push          12583901882  1m02s    22m
✓       Bump node to 20.18         CI        deps/node-20    pull_request  12583877105  2m31s    1h
✓       Merge pull request #42     CI        main            push          12583841990  2m09s    2h
-       Nightly dependency audit   Audit     main            schedule      12583700214  —        8h
```

Four things to read there:

| Column | What it tells you |
| --- | --- |
| `STATUS` | The tick or the cross |
| `EVENT` | What triggered it — a push, a pull request, a schedule |
| `ELAPSED` | How long people waited |
| `-` in `STATUS` | Cancelled or skipped, which is **not** the same as passing |

```bash
$ gh run view 12583901882 --log-failed
test	Run npm test	2026-12-23T09:14:51.2891Z   FAIL src/pricing.test.js
test	Run npm test	2026-12-23T09:14:51.2893Z     ● applies the member discount
test	Run npm test	2026-12-23T09:14:51.2894Z       Expected: 18
test	Run npm test	2026-12-23T09:14:51.2895Z       Received: 20
test	Run npm test	2026-12-23T09:14:51.3011Z   Tests: 1 failed, 47 passed
```

:::tip
`--log-failed` is the one to remember. A full CI log is thousands of lines of
dependency installation; this prints only the step that broke.
:::

## What a runner is

A **runner** is a fresh virtual machine that GitHub starts for your job, runs
your steps on, and throws away.

```text
   you push
      |
      v
   GitHub matches the push against your workflow's "on:" rules
      |
      v
   a fresh runner starts        <- nothing cached, nothing installed,
      |                            no files that are not committed
      |  checkout the repository
      |  install dependencies
      |  build
      |  run the tests
      v
   the runner is destroyed, a tick or a cross is recorded
```

:::note
That the runner starts from nothing is the point. It has none of your environment
variables, no globally installed tools you forgot about, and no uncommitted
files. "Works on my machine" is exactly the class of problem this catches, and it
catches it because the runner has no machine of its own.
:::

## Why it works — the cost of finding a bug late

The argument for CI is not thoroughness, it is **when** you find out. A defect
costs more at every stage it survives, because the cost is mostly the time of
the person who has to understand it again.

```python
# How long it takes a developer to fix one defect, by where it was found.
# The minutes are dominated by re-establishing context, not by typing.
stages = [
    ("while typing, in the editor",     1,   "the code is in your head"),
    ("CI, two minutes after the push",  10,  "you still remember the change"),
    ("code review, next morning",       45,  "you reload the context"),
    ("staging, a week later",           240, "someone else investigates"),
    ("production, a month later",      1200, "incident, rollback, root cause"),
]

print(f"{'found in':34} {'minutes':>8}  {'vs editor':>9}  why")
print("-" * 86)
base = stages[0][1]
for where, minutes, why in stages:
    print(f"{where:34} {minutes:>8}  {minutes // base:>8}x  {why}")

print()

# What that means for one team over a year.
defects_per_week = 12
caught_without_ci = 0.35          # share caught before staging, reviewing by hand
caught_with_ci = 0.85             # share caught in the editor or in CI
weeks = 48

def yearly_minutes(share_caught_early):
    early = defects_per_week * share_caught_early
    late = defects_per_week * (1 - share_caught_early)
    return (early * stages[1][1] + late * stages[3][1]) * weeks

without = yearly_minutes(caught_without_ci)
with_ci = yearly_minutes(caught_with_ci)

print(f"{defects_per_week} defects a week, {weeks} weeks:")
print(f"  without CI, 35% caught early   {without / 60:>7.0f} hours a year")
print(f"  with CI,    85% caught early   {with_ci / 60:>7.0f} hours a year")
print(f"  difference                     {(without - with_ci) / 60:>7.0f} hours a year")
print()

# And the thing that decides whether anyone uses it: how long it takes.
print("But none of that happens if the pipeline is slow:")
for minutes, behaviour in [
        (2,  "you wait and watch it"),
        (10, "you switch tasks and come back"),
        (25, "you start something else and forget"),
        (45, "you stop waiting, and merge on a hope")]:
    print(f"  a {minutes:>2}-minute pipeline -> {behaviour}")
print()
print("A fast pipeline that people trust is worth more than a thorough")
print("one they have learned to ignore.")
```

```output
found in                            minutes  vs editor  why
--------------------------------------------------------------------------------------
while typing, in the editor               1         1x  the code is in your head
CI, two minutes after the push           10        10x  you still remember the change
code review, next morning                45        45x  you reload the context
staging, a week later                   240       240x  someone else investigates
production, a month later              1200      1200x  incident, rollback, root cause

12 defects a week, 48 weeks:
  without CI, 35% caught early      1531 hours a year
  with CI,    85% caught early       427 hours a year
  difference                        1104 hours a year

But none of that happens if the pipeline is slow:
  a  2-minute pipeline -> you wait and watch it
  a 10-minute pipeline -> you switch tasks and come back
  a 25-minute pipeline -> you start something else and forget
  a 45-minute pipeline -> you stop waiting, and merge on a hope

A fast pipeline that people trust is worth more than a thorough
one they have learned to ignore.
```

Two conclusions from that.

The multiplier is the argument. A defect reaching production costs more than a
thousand times what it costs in the editor, and CI moves a large share of them
from the "a week later" row to the "two minutes later" row.

:::warning
Speed decides whether it works at all. The table at the bottom is not about
machines; it is about attention. A 45-minute pipeline stops being feedback and
becomes a formality that people route around, and a formality catches nothing.
:::

## CI, delivery, deployment

Three terms, often muddled:

| Term | What happens on a passing change |
| --- | --- |
| **Continuous integration** | It is built and tested. Nothing is released. |
| **Continuous delivery** | It is made releasable, and a human decides when |
| **Continuous deployment** | It goes to production automatically |

:::note
Almost everybody means CI and continuous delivery. Continuous deployment is a
real practice, and it requires tests you genuinely trust, feature flags and fast
rollback. Start at CI; the rest of this block builds up to delivery.
:::

## What belongs in a pipeline

In the order they should run, because each one is slower than the last:

| Stage | Typical time | Why early |
| --- | --- | --- |
| Lint and format check | seconds | Cheapest possible failure |
| Type check | tens of seconds | Catches whole classes of bug |
| Unit tests | 1–3 minutes | Fast and precise |
| Build | 1–5 minutes | Proves it compiles from a clean tree |
| Integration tests | 5–15 minutes | Slow, needs services |
| Deploy to staging | minutes | Only for changes that passed |

:::tip
Order matters because failing early is cheaper. A formatting error should not
wait behind a fifteen-minute integration suite. The same logic drives caching and
matrix design, which have their own lessons here.
:::

## Real-world scenarios

**"It passes locally and fails in CI."**

Nearly always something uncommitted or something installed on your machine. Check
`git status` for files you never added, and look for a tool the runner does not
have. This is CI doing its job rather than being awkward.

**"It fails in CI only sometimes."**

A flaky test, and it is more damaging than a failing one — people start re-running
until it goes green, which trains everyone to ignore red. Quarantine the flaky
test, fix it, and keep the signal meaningful.

**"Our pipeline takes 40 minutes."**

Find the slowest step with `gh run view <id>` and fix that one, rather than
optimising everything. It is usually dependency installation, which caching
addresses, or an integration suite that could run only on `main`.

**"Everything is green and the bug reached production anyway."**

Then the pipeline did not test for it. A green tick means "the checks we wrote
passed", not "the code is correct". Add a test reproducing the bug as part of the
fix — that is what stops it recurring.

**"Who fixes a broken `main`?"**

Whoever broke it, immediately, and nothing else merges until it is green. A
tolerated red `main` destroys the pipeline's value faster than anything else,
because it removes the signal everyone relies on.

**"Can I run a workflow by hand?"**

Yes, if it declares `workflow_dispatch`:

```bash
$ gh workflow run ci.yml --ref main
$ gh run watch
```

That is how you trigger a deploy or a nightly job without pushing a commit, and
the next lesson covers the trigger block properly.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Tolerating a red `main` | The tick stops meaning anything and everyone ignores it | Whoever broke it fixes it immediately; nothing else merges |
| Re-running until green | A flaky test is hidden, not fixed, and people learn to ignore red | Quarantine it, fix it, keep the signal meaningful |
| Putting slow checks first | A formatting error waits behind a fifteen-minute suite | Cheapest checks first |
| Treating green as proof of correctness | It means "the checks we wrote passed" | Add a test reproducing each bug as part of its fix |
| A pipeline so slow nobody waits | It is a notification, not feedback, and people merge on a hope | Fix the slowest step; aim under five minutes for pull requests |
| Running CI only on `main` | The change is tested after it is already merged | Run it on pull requests, and require it before merge |

## Practice

A team has a 35-minute pipeline. People merge without waiting, and broken changes
reach `main` about twice a week. Someone proposes adding more tests. What would
you do first?

**Not add tests.** The problem is not coverage, it is that the feedback arrives
after the decision. A 35-minute wait means the pipeline runs *after* the merge in
practice, so more tests make it slower and change nothing about when people find
out.

Make it fast first. Run `gh run view` on a recent run and look at the per-job
timings — the answer is usually dependency installation that is not cached, or a
long integration suite that could run on `main` only while pull requests get
lint, types and unit tests. Splitting it so pull requests finish in under five
minutes is what makes waiting reasonable again.

Then make red mean something: require the check to pass before merging, so the
pipeline is a gate rather than a notification. Once people are actually waiting
for a fast, trusted pipeline, more tests become worth adding — and until then
they are cost without benefit.

:::keypoints
- CI builds and tests every push, so a defect is found in minutes rather than weeks.
- A runner is a fresh machine with none of your environment, which is exactly why it catches "works on my machine".
- `gh run view <id> --log-failed` is the command worth memorising.
- Continuous **integration** tests, **delivery** makes it releasable, **deployment** ships it. Most teams mean the first two.
- Order the stages cheapest first: lint, types, unit tests, build, integration.
- A fast pipeline people trust beats a thorough one they have learned to ignore.
:::
