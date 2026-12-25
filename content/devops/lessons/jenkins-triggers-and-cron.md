---
title: Jenkins triggers — webhooks, polling and the H in cron
description: Why every scheduled job firing at the same minute breaks a Jenkins, what the H in a cron field does about it, and when polling beats a webhook.
kind: lesson
track: devops
block: H · Jenkins
order: 65
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: The H in a Jenkins cron field means hash rather than zero, so each job gets its own stable minute inside the range instead of every job firing together. It is the difference between a spread-out schedule and two hundred builds queueing at the same instant.
faq:
  - question: What does the H in a Jenkins cron expression mean?
    answer: Hash. Jenkins picks a value from the allowed range based on the job name, so the job fires at a consistent but staggered time. Writing H instead of 0 in the minute field is the single easiest way to stop a scheduled-build pile-up.
  - question: Is H random?
    answer: No, and that matters. It is derived from the job name, so a given job fires at the same minute every hour. Random would mean the schedule drifted between runs, which would make a failure impossible to correlate with anything.
  - question: Should I use a webhook or polling?
    answer: A webhook, whenever the repository host can reach your Jenkins. Polling asks the repository for changes on a schedule, which wastes requests and adds up to the poll interval in delay. Polling is the fallback for a Jenkins behind a firewall.
  - question: Why does my job build twice for one push?
    answer: Usually both a webhook and polling are configured, so the push triggers one build and the next poll finds the same commit. Remove the polling trigger once the webhook works.
  - question: What is a quiet period?
    answer: A short delay between a trigger firing and the build starting, so several pushes in quick succession collapse into one build. It is set per job or globally, and five seconds removes most duplicate builds during an active merge.
---

Something has to start the build. In Jenkins that is a trigger, and there are
three worth knowing: a webhook from your repository, polling as a fallback, and a
schedule for work that is not tied to a commit.

The schedule is where Jenkins does something unusual and genuinely clever, and
most people never find out about it.

On this page you will learn how to:

- choose between a webhook, polling and a schedule
- write a cron expression that does not create a thundering herd
- use `H` in each field, and know why it is stable rather than random
- check what a schedule will actually do before trusting it
- chain a job to another with `upstream`, and set the threshold deliberately

:::syntax
```groovy
triggers {
  cron('H H(2-4) * * *')
}
```

`H` means hash, not random: each job gets its own minute and keeps it.
:::

## The triggers

| Trigger | When it fires |
| --- | --- |
| Webhook (no `triggers` block) | The repository host calls Jenkins on a push |
| `pollSCM('H/5 * * * *')` | Jenkins asks the repository whether anything changed |
| `cron('H 3 * * *')` | On a schedule, whatever the code is doing |
| `upstream(...)` | When another job finishes |
| Manual | Somebody presses *Build Now* |

```groovy
pipeline {
    agent { label 'linux' }

    triggers {
        cron('H 3 * * *')
    }

    stages {
        stage('Nightly checks') {
            steps { sh './run-full-suite.sh' }
        }
    }
}
```

## Webhooks versus polling

:::tip
Prefer a webhook. The repository tells Jenkins the moment something is pushed, so
the build starts immediately and nothing is wasted in between.
:::

```text
push  ->  GitHub sends a request to JENKINS_URL/github-webhook/  ->  build starts
```

Polling is the fallback for a Jenkins the repository cannot reach — one behind a
company firewall, usually. Jenkins asks the repository "has anything changed?" on
a schedule:

```groovy
    triggers {
        pollSCM('H/5 * * * *')      // check about every five minutes
    }
```

| Property | Webhook | Polling |
| --- | --- | --- |
| Delay before the build starts | None | Up to the poll interval |
| Requests when nothing changed | None | One per job per interval |
| Needs Jenkins reachable from the internet | Yes | No |
| Works for a repository you do not administer | No | Yes |

:::warning
Do not configure both. A webhook plus polling means a push triggers a build, and
then the next poll finds the same commit and may trigger another. That is the
usual cause of "why did this build twice?".
:::

## Why it works — `H` is a hash, not a random number

Now the interesting part. Write a normal cron expression and every job using it
fires at exactly the same instant:

```groovy
    triggers { cron('0 * * * *') }     // every job doing this fires at :00
```

On a Jenkins with a handful of jobs that is fine. On a Jenkins with two hundred,
every one of them lands in the queue in the same second, and the queue takes most
of the hour to drain.

Jenkins solves this with `H`, which means **hash**. In any cron field, `H` picks
a value from that field's range based on the job's name — so each job gets its own
minute, and gets the *same* minute every time.

```groovy
    triggers { cron('H * * * *') }     // each job picks its own minute
```

Here is the difference, measured over two hundred jobs:

```python
import hashlib

# Two hundred jobs, named the way real ones are.
jobs = [f"{service}/{branch}"
        for service in ("shop-api", "shop-web", "payments", "search", "inventory",
                        "notifications", "reporting", "auth", "gateway", "admin")
        for branch in ("main", "develop", "release", "staging", "canary")
        for n in range(4)
        for branch in [f"{branch}-{n}"]]

def h(name, lo, hi):
    """What Jenkins' H does: a stable value from the job name, inside a range."""
    digest = hashlib.sha256(name.encode()).digest()
    return lo + int.from_bytes(digest[:4], "big") % (hi - lo + 1)

def spread(schedule):
    """Which minute of the hour each job fires at."""
    minutes = {}
    for name in jobs:
        minute = 0 if schedule == "fixed" else h(name, 0, 59)
        minutes.setdefault(minute, []).append(name)
    return minutes

print(f"{len(jobs)} jobs with an hourly schedule")
print()
print(f"{'minute field':14} {'minutes used':>12} {'busiest minute':>15}  {'drain time':>10}")
print("-" * 60)

executors = 4
build_minutes = 2

for label, schedule in (("0 * * * *", "fixed"), ("H * * * *", "hash")):
    minutes = spread(schedule)
    busiest = max(len(names) for names in minutes.values())
    # How long the busiest minute's pile-up takes to clear.
    drain = busiest * build_minutes / executors
    print(f"{label:14} {len(minutes):>12} {busiest:>15}  {drain:>9.0f}m")

print()
print(f"with {executors} executors and {build_minutes}-minute builds:")
fixed_drain = len(jobs) * build_minutes / executors
print(f"  '0 * * * *' queues all {len(jobs)} at once -> {fixed_drain:.0f} minutes to drain")
print(f"  which is longer than the hour before they all fire again.")
print()

# The spread itself, as a histogram of how many jobs share a minute.
minutes = spread("hash")
sizes = {}
for names in minutes.values():
    sizes[len(names)] = sizes.get(len(names), 0) + 1
print("with H, jobs per minute:")
for count in sorted(sizes):
    print(f"  {count} job(s) in the same minute: {sizes[count]} minute(s)")

print()
# H is stable: the same job always gets the same minute.
sample = "payments/main-0"
runs = {h(sample, 0, 59) for _ in range(5)}
print(f"'{sample}' fires at minute {runs.pop()}, and does so every hour --")
print("H is a hash of the name, not a random number, so the schedule")
print("never drifts between runs.")
```

```output
200 jobs with an hourly schedule

minute field   minutes used  busiest minute  drain time
------------------------------------------------------------
0 * * * *                 1             200        100m
H * * * *                58               7          4m

with 4 executors and 2-minute builds:
  '0 * * * *' queues all 200 at once -> 100 minutes to drain
  which is longer than the hour before they all fire again.

with H, jobs per minute:
  1 job(s) in the same minute: 8 minute(s)
  2 job(s) in the same minute: 9 minute(s)
  3 job(s) in the same minute: 15 minute(s)
  4 job(s) in the same minute: 12 minute(s)
  5 job(s) in the same minute: 7 minute(s)
  6 job(s) in the same minute: 3 minute(s)
  7 job(s) in the same minute: 4 minute(s)

'payments/main-0' fires at minute 26, and does so every hour --
H is a hash of the name, not a random number, so the schedule
never drifts between runs.
```

The drain time is the headline: 100 minutes against 4.

| Measure | `0 * * * *` | `H * * * *` |
| --- | --- | --- |
| Minutes used | 1 of 60 | 58 of 60 |
| Busiest minute | 200 jobs | 7 jobs |
| Time to drain | 100 minutes | about 4 |

:::warning
Two hundred hourly jobs all firing at minute zero need 100 minutes to get through
four executors — and they fire again after 60. The queue can never empty. Each
hour's batch piles onto the remainder of the last, and Jenkins looks permanently
overloaded by jobs that individually take two minutes.
:::

Same jobs, same executors, same total work — one character different.

:::note
`H` is stable, and that is the part worth understanding. A random schedule would
be useless: you could never correlate a failure with anything, and a job might run
twice in a minute and then not for two hours. Because the value comes from the
job's *name*, each job has a fixed personal minute and keeps it.
:::

That also means renaming a job changes its schedule. Almost never a problem, but
it explains the occasional "the nightly used to run at ten past and now it runs at
twenty-five past".

### Using `H` in the other fields

| Expression | Means |
| --- | --- |
| `H * * * *` | Once an hour, at a per-job minute |
| `H/15 * * * *` | Every 15 minutes, offset per job |
| `H 3 * * *` | Once a day, some minute within the 3am hour |
| `H H(2-4) * * *` | Once a day, some minute between 2am and 5am |
| `H H * * 1-5` | Once a day on weekdays, at a per-job time |
| `@daily`, `@hourly`, `@weekly` | Aliases that already use `H` |

:::tip
`H H(2-4) * * *` is the shape to use for a nightly. It spreads your nightly jobs
across a three-hour window instead of starting all of them at exactly 2am — which
is what makes a nightly suite that used to work suddenly start timing out when the
team adds its twentieth job.
:::

:::note
The aliases are safe. `@daily` already uses `H` internally, so it does not create
a herd. Writing `0 0 * * *` instead does.
:::

### Checking what a schedule will do

Jenkins tells you, in the job's configuration page, directly under the schedule
field. As soon as the expression is valid it prints a line beginning *"Would last
have run at…; would next run at…"* with both times spelled out in full, including
the exact minute that `H` resolved to for this particular job.

:::tip
Read that line every time you write a schedule. It is the fastest way to catch an
expression that means something other than what you intended, and the only place
that tells you which minute `H` chose — the expression itself does not say,
because the answer depends on the job's name.
:::

## `upstream` — chaining jobs

```groovy
    triggers {
        upstream(upstreamProjects: 'shop-api-library',
                 threshold: hudson.model.Result.SUCCESS)
    }
```

Runs this job when `shop-api-library` finishes with at least that result.

:::warning
Mind the threshold. `SUCCESS` means only a successful upstream triggers you. Left
at the default `UNSTABLE`, a library whose tests are failing still triggers
everything downstream of it.
:::

## Quiet period

A quiet period is a short delay between the trigger and the build, so that several
pushes in a row collapse into a single build.

:::tip
Five seconds removes most duplicate builds during an active merge, and costs you
five seconds.
:::

## Real-world scenarios

**"Jenkins is unusable every hour on the hour."**

Every scheduled job is using `0` in the minute field. Change them to `H` and the
same work spreads across the hour, as measured above.

**"Our nightly suite started timing out and nothing changed in the tests."**

More jobs were added to the same 2am start. `H H(2-4) * * *` spreads them.

**"This job builds twice for every push."**

A webhook and a `pollSCM` trigger are both configured. Remove the polling.

**"Builds start several minutes after the push."**

That is polling, and the delay is the poll interval. Set up a webhook if the
repository host can reach your Jenkins.

**"The nightly job moved to a different time by itself."**

Somebody renamed the job, and `H` is derived from the name. Harmless, but that is
the explanation.

**"A downstream job runs even when the library build is yellow."**

The `upstream` threshold defaults to `UNSTABLE`. Set it to `SUCCESS` if you mean
only good builds.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `0` in the minute field | Every job with that schedule fires in the same second | `H`, which gives each job its own minute |
| Assuming `H` is random | You expect the time to move, and are surprised when it does not — or that renaming moved it | It is a hash of the job name, and it is stable |
| A webhook and polling together | The push builds, then the poll finds the same commit and builds again | Keep the webhook, remove the polling |
| Polling every minute | One request per job per minute, forever, almost always to be told nothing changed | A webhook, or `H/5 * * * *` if you truly cannot have one |
| `0 0 * * *` instead of `@daily` | The literal starts every job at midnight; the alias staggers them | Use the alias, or `H H(2-4) * * *` |
| Not reading the "would next run at" line | A schedule that means something other than you intended, found a day later | Read it under the schedule field before saving |
| Leaving the `upstream` threshold at its default | An unstable upstream build still triggers everything downstream | `threshold: hudson.model.Result.SUCCESS` |
| No quiet period on a busy repository | A merge of several pushes produces several builds of nearly the same code | Set a few seconds of quiet period |

## Practice

A team has 40 jobs, each polling with `pollSCM('* * * * *')` so that builds start
as quickly as possible. The Jenkins is slow and the repository host has started
rate-limiting them. What is happening, and what do you change?

**They are making 57,600 requests a day to achieve nothing.** `* * * * *` polls
every minute, so 40 jobs each ask the repository "has anything changed?" sixty
times an hour, around the clock — and on almost every one of those checks the
answer is no. That is what triggered the rate limit, and the rate limit is now
making builds start *later* than they would have otherwise.

**The immediate fix is a webhook.** It is strictly better on every axis: zero
requests when nothing changed, and zero delay when something does. Polling exists
for the case where the repository cannot reach your Jenkins, and that is a
network problem to solve rather than a reason to poll.

**If a webhook is genuinely impossible** — a Jenkins with no inbound route from the
repository host — then poll on `H/5 * * * *` rather than every minute. That is a
twelfth of the requests, and it staggers the jobs so they do not all ask at the
same second. The cost is up to five minutes of delay before a build starts, which
is the honest trade: polling buys you reachability and charges you latency, and
pretending otherwise by polling every minute just moves the cost onto the
repository host until it pushes back.

:::keypoints
- A webhook beats polling on every axis; polling exists only for a Jenkins the repository cannot reach.
- Configuring both is the usual cause of a job building twice for one push.
- `H` is a hash of the job's **name**, so each job gets its own minute and gets the same one every time.
- `0` in the minute field fires every job at once — 200 hourly jobs then queue faster than four executors can drain them.
- `H H(2-4) * * *` is the shape for a nightly; `@daily` and friends already use `H`, `0 0 * * *` does not.
- Read the "would next run at" line under the schedule field: it is the only place that tells you the minute `H` chose.
- The `upstream` threshold defaults to `UNSTABLE`, so a library with failing tests still triggers everything downstream.
:::
