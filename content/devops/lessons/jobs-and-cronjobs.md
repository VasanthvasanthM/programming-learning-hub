---
title: Kubernetes Jobs and CronJobs — manifest and commands
description: Run work that finishes, once or on a schedule. completions, parallelism, backoffLimit and the concurrency policy that stops jobs piling up.
kind: lesson
track: devops
block: E · Kubernetes
order: 42
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A Job runs pods until a set number complete successfully, which is right for migrations and batch work. A CronJob creates a Job on a schedule. Deployments restart their pods forever, so anything meant to finish must be a Job rather than a Deployment.
faq:
  - question: Why not run a batch task as a Deployment?
    answer: Because a Deployment keeps its pods running. When your task exits successfully the Deployment treats that as a failure and starts it again, so a one-off task runs forever. A Job understands completion.
  - question: What do completions and parallelism do?
    answer: completions is how many pods must finish successfully, and parallelism is how many may run at once. Four completions with parallelism two runs them in two waves of two.
  - question: What happens when a Job keeps failing?
    answer: It retries until backoffLimit is reached, with an exponential delay between attempts, then marks the Job failed and stops. The failed pods are kept so you can read their logs.
  - question: Why did two copies of my CronJob run at the same time?
    answer: Because the default concurrencyPolicy is Allow, so a run starting while the previous one is still going gives you two. Set Forbid to skip the new run, or Replace to kill the old one.
  - question: How do I stop finished Jobs piling up?
    answer: Set ttlSecondsAfterFinished so the Job and its pods are deleted automatically, and limit successfulJobsHistoryLimit on a CronJob. Otherwise every run stays until somebody deletes it.
---

A Deployment keeps pods running forever. That is wrong for work that is supposed
to **finish**: a database migration, a nightly report, a one-off backfill.

Run those as a **Job** — pods that run until a set number exit successfully — or
a **CronJob**, which creates a Job on a schedule.

On this page you will learn how to:

- run work that is supposed to finish, rather than restart forever
- set `completions`, `parallelism` and `backoffLimit` deliberately
- read what a failing Job looks like, and why every failed pod is kept
- avoid the CronJob default that accumulates overlapping runs

:::syntax
```bash
kubectl create job --from=cronjob/<name> <name>-manual
```

The only sane way to test a CronJob: run it now, without waiting for its
schedule.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl apply -f job.yaml` | Create the Job |
| `kubectl get jobs` | Completion count and duration |
| `kubectl get pods --selector=job-name=<name>` | The pods it created |
| `kubectl logs job/<name>` | Logs from one of its pods |
| `kubectl delete job <name>` | Remove the Job and its pods |
| `kubectl get cronjobs` | Schedule, last run, whether suspended |
| `kubectl create job --from=cronjob/<name> <name>-manual` | **Run a CronJob now** |

:::tip
That last one is the most useful command here: it is how you test a CronJob
without waiting for its schedule.
:::

## The Job manifest

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: shop-migrate
spec:
  completions: 1
  parallelism: 1
  backoffLimit: 3
  activeDeadlineSeconds: 600
  ttlSecondsAfterFinished: 3600
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: shop-api:1.0
          command: ["npm", "run", "migrate"]
          env:
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef:
                  name: shop-secrets
                  key: DATABASE_URL
```

```bash
$ kubectl apply -f job.yaml
job.batch/shop-migrate created
$ kubectl get jobs
NAME           STATUS     COMPLETIONS   DURATION   AGE
shop-migrate   Running    0/1           4s         4s
$ kubectl get jobs
NAME           STATUS     COMPLETIONS   DURATION   AGE
shop-migrate   Complete   1/1           11s        14s
$ kubectl get pods --selector=job-name=shop-migrate
NAME                 READY   STATUS      RESTARTS   AGE
shop-migrate-k4m2x   0/1     Completed   0          20s
```

:::note
`Completed`, not `Running` — and the pod is kept, so you can still read its logs.
That is the behaviour a Deployment cannot give you.
:::

| Field | What it does |
| --- | --- |
| `completions` | How many pods must succeed |
| `parallelism` | How many may run at once |
| `backoffLimit` | Retries before the Job is marked failed |
| `activeDeadlineSeconds` | Give up after this long, regardless of retries |
| `ttlSecondsAfterFinished` | Delete the Job this long after it finishes |
| `restartPolicy` | Must be `Never` or `OnFailure` — `Always` is rejected |

:::note
`restartPolicy: Always` is invalid in a Job, which is Kubernetes refusing a
contradiction: a pod that always restarts can never complete.
:::

```bash
$ kubectl apply -f job.yaml
The Job "shop-migrate" is invalid: spec.template.spec.restartPolicy:
Unsupported value: "Always": supported values: "OnFailure", "Never"
```

## Parallel jobs

**What it does.** `completions` and `parallelism` together run batch work in
waves.

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: shop-thumbnails
spec:
  completions: 12
  parallelism: 4
  backoffLimit: 6
  template:
    spec:
      restartPolicy: OnFailure
      containers:
        - name: worker
          image: shop-worker:1.0
          command: ["node", "thumbnail-batch.js"]
```

```bash
$ kubectl get job shop-thumbnails
NAME              STATUS    COMPLETIONS   DURATION   AGE
shop-thumbnails   Running   8/12          47s        47s
$ kubectl get pods --selector=job-name=shop-thumbnails --no-headers | awk '{print $3}' | sort | uniq -c
      8 Completed
      4 Running
```

Twelve units of work, four at a time. Each pod does one unit and exits; the Job
starts another until twelve have succeeded.

:::warning
Set `parallelism` to what the dependency can take, not to what the cluster can.
Twelve pods writing to one database at once is usually slower than four, and
sometimes fatal to it.
:::

:::tip
For a work queue, leave `completions` unset and set only `parallelism` — then pods
run until one exits successfully having found the queue empty.
:::

## backoffLimit — what failure looks like

**What it does.** Retries a failing Job with an exponential delay, then gives up.

```bash
$ kubectl get jobs
NAME           STATUS   COMPLETIONS   DURATION   AGE
shop-migrate   Failed   0/1           3m41s      3m41s
$ kubectl get pods --selector=job-name=shop-migrate
NAME                 READY   STATUS   RESTARTS   AGE
shop-migrate-k4m2x   0/1     Error    0          3m41s
shop-migrate-p8n3w   0/1     Error    0          3m31s
shop-migrate-t2x7k   0/1     Error    0          3m11s
shop-migrate-w9q4m   0/1     Error    0          2m21s
$ kubectl describe job shop-migrate | tail -2
  Warning  BackoffLimitExceeded  41s  job-controller  Job has reached the specified
           backoff limit
```

Four pods for `backoffLimit: 3` — the original attempt plus three retries. Look at
the ages: 3m41s, 3m31s, 3m11s, 2m21s. The gaps are 10s, 20s, 40s — the delay
doubles each time, capped at six minutes.

:::note
Every failed pod is kept, which is deliberate and the reason you can debug it
afterwards.
:::

```bash
$ kubectl logs shop-migrate-k4m2x | tail -2
Error: relation "orders" already exists
```

## The CronJob manifest

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: shop-report
spec:
  schedule: "30 2 * * *"
  timeZone: "Etc/UTC"
  concurrencyPolicy: Forbid
  startingDeadlineSeconds: 300
  successfulJobsHistoryLimit: 3
  failedJobsHistoryLimit: 3
  jobTemplate:
    spec:
      backoffLimit: 2
      ttlSecondsAfterFinished: 86400
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: report
              image: shop-api:1.0
              command: ["node", "nightly-report.js"]
```

```bash
$ kubectl apply -f cronjob.yaml
cronjob.batch/shop-report created
$ kubectl get cronjobs
NAME          SCHEDULE      TIMEZONE   SUSPEND   ACTIVE   LAST SCHEDULE   AGE
shop-report   30 2 * * *    Etc/UTC    False     0        <none>          8s
```

The `schedule` is the same five-field cron expression as the Linux lesson, and
the same traps apply — including day-of-month and day-of-week being ORed.

:::warning
Always set `timeZone`. Without it a CronJob runs in the control plane's timezone,
which is usually UTC but is not guaranteed and is not visible in the manifest. A
"nightly" job that silently runs at a different hour on a different cluster is a
genuinely annoying bug.
:::

| Field | What it does |
| --- | --- |
| `schedule` | Five-field cron expression |
| `timeZone` | Which timezone to interpret it in |
| `concurrencyPolicy` | What to do if the previous run is still going |
| `startingDeadlineSeconds` | How late a missed run may still start |
| `successfulJobsHistoryLimit` | How many finished Jobs to keep |
| `suspend` | `true` pauses the schedule without deleting anything |

## concurrencyPolicy — the overlap problem

**What it does.** Decides what happens when a run is due and the previous one has
not finished.

| Policy | Behaviour |
| --- | --- |
| `Allow` | Start anyway — **the default** |
| `Forbid` | Skip this run |
| `Replace` | Kill the running Job and start a new one |

:::warning
The default is the dangerous one. A report scheduled every five minutes that
starts taking seven minutes will, under `Allow`, accumulate concurrent copies —
all reading the same data, all writing the same output.
:::

```bash
$ kubectl get jobs
NAME                     STATUS     COMPLETIONS   DURATION   AGE
shop-report-28914150     Running    0/1           12m        12m
shop-report-28914155     Running    0/1           7m         7m
shop-report-28914160     Running    0/1           2m         2m
```

Three copies of a nightly report running at once. `Forbid` is almost always what
you meant.

## Running one now

**What it does.** Creates a Job from the CronJob's template immediately — the
only sane way to test one.

```bash
$ kubectl create job --from=cronjob/shop-report shop-report-manual
job.batch/shop-report-manual created
$ kubectl logs job/shop-report-manual --follow
Generating report for 2026-12-22
Wrote 1,284 rows
```

And to stop a schedule without deleting it:

```bash
$ kubectl patch cronjob shop-report -p '{"spec":{"suspend":true}}'
cronjob.batch/shop-report patched
```

:::tip
`suspend` leaves the object and its history in place, which is what you want
during an incident.
:::

## Why it works — completions, parallelism and retries are arithmetic

How long a Job takes and how many pods it creates both follow from three
numbers. Worth computing, because `parallelism` is usually chosen by guesswork:

```python
import math

def run_job(completions, parallelism, seconds_each):
    """Waves of pods, each wave limited by parallelism."""
    waves = math.ceil(completions / parallelism)
    remaining, elapsed, schedule = completions, 0.0, []
    for wave in range(1, waves + 1):
        in_wave = min(parallelism, remaining)
        start = elapsed
        elapsed += seconds_each
        schedule.append((wave, in_wave, start, elapsed))
        remaining -= in_wave
    return schedule, elapsed

print("12 units of work, 20s each:\n")
print(f"{'parallelism':>12} {'waves':>6} {'total':>8}   {'pods at once':>12}")
print("-" * 46)
for parallelism in [1, 2, 4, 6, 12]:
    schedule, total = run_job(12, parallelism, 20)
    print(f"{parallelism:>12} {len(schedule):>6} {total:>7.0f}s   {parallelism:>12}")

print("\nthe waves at parallelism 4:")
schedule, total = run_job(12, 4, 20)
for wave, pods, start, end in schedule:
    print(f"  wave {wave}: {pods} pods, {start:>3.0f}s -> {end:>3.0f}s")

# Retry timing: the delay doubles, capped at 6 minutes.
print("\nbackoffLimit 6, retry delays:")
delay, elapsed, delays = 10, 0, []
for attempt in range(1, 8):
    if attempt > 1:
        elapsed += delay
        delays.append(delay)
        delay = min(delay * 2, 360)
    label = "first attempt" if attempt == 1 else f"retry {attempt - 1}"
    print(f"  {label:14} at {elapsed // 60:>2}m {elapsed % 60:02d}s")
print(f"  -> Job marked Failed after {elapsed // 60}m {elapsed % 60:02d}s")
print(f"  -> {attempt} pods kept, so every attempt's logs survive")

# The overlap problem, counted.
print("\nA CronJob every 5 minutes whose run takes 7 minutes:")
period, duration = 5, 7
for policy in ["Allow", "Forbid", "Replace"]:
    if policy == "Allow":
        concurrent = math.ceil(duration / period)
        note = f"{concurrent} running at once, growing"
    elif policy == "Forbid":
        note = "1 running; every other run skipped"
    else:
        note = "1 running; the previous one killed mid-work"
    print(f"  concurrencyPolicy {policy:8} -> {note}")
```

```output
12 units of work, 20s each:

 parallelism  waves    total   pods at once
----------------------------------------------
           1     12     240s              1
           2      6     120s              2
           4      3      60s              4
           6      2      40s              6
          12      1      20s             12

the waves at parallelism 4:
  wave 1: 4 pods,   0s ->  20s
  wave 2: 4 pods,  20s ->  40s
  wave 3: 4 pods,  40s ->  60s

backoffLimit 6, retry delays:
  first attempt  at  0m 00s
  retry 1        at  0m 10s
  retry 2        at  0m 30s
  retry 3        at  1m 10s
  retry 4        at  2m 30s
  retry 5        at  5m 10s
  retry 6        at 10m 30s
  -> Job marked Failed after 10m 30s
  -> 7 pods kept, so every attempt's logs survive

A CronJob every 5 minutes whose run takes 7 minutes:
  concurrencyPolicy Allow    -> 2 running at once, growing
  concurrencyPolicy Forbid   -> 1 running; every other run skipped
  concurrencyPolicy Replace  -> 1 running; the previous one killed mid-work
```

Three things that output settles.

**Parallelism buys less than people expect.** Going from 1 to 4 cuts the job from
240 seconds to 60; going from 4 to 12 only gets you to 20. The returns flatten
while the load on whatever the pods talk to keeps rising — which is why twelve is
often slower in practice than four.

:::warning
A failing Job takes a long time to give up. With `backoffLimit: 6` the exponential
delay means over ten minutes before the Job is marked `Failed`. If your pipeline
waits on it, that is the timeout you need to allow.
:::

**`Allow` accumulates.** A seven-minute run on a five-minute schedule means two
concurrent copies immediately, and the count only grows if the run gets slower.

## Real-world scenarios

**"Our migration ran four times."**

`backoffLimit` retried it. If the migration is not idempotent, that is a data
problem rather than a Kubernetes problem — but `backoffLimit: 0` stops the
retries, and the right fix is a migration tool that records which migrations have
been applied.

**"The Job finished but the pod is still listed."**

That is intentional — the pod is kept so its logs survive. Set
`ttlSecondsAfterFinished` to clean up automatically, or delete the Job.

**"`kubectl get pods` shows hundreds of `Completed` pods."**

A CronJob with no history limits, running for months. Set
`successfulJobsHistoryLimit: 3` and `ttlSecondsAfterFinished` on the job
template.

**"The nightly job runs at the wrong hour."**

No `timeZone` set, so it uses the control plane's. Set it explicitly, and
remember that cron schedules do not shift with daylight saving — a job at 02:30
local time either runs twice or not at all on the changeover days, which is why
`Etc/UTC` is the safer choice for anything important.

**"A run was missed entirely and never caught up."**

`startingDeadlineSeconds` is how late a missed run may still begin. If the control
plane was down longer than that, the run is skipped rather than fired late.

:::warning
Without the field, a long outage can cause many runs to fire at once when it
recovers.
:::

**"How do I run a migration before a rollout?"**

A Job in your pipeline, waited on, then the Deployment:

```bash
$ kubectl apply -f migrate-job.yaml
$ kubectl wait --for=condition=complete --timeout=600s job/shop-migrate
job.batch/shop-migrate condition met
$ kubectl set image deploy/shop-api api=shop-api:1.1
```

:::tip
`kubectl wait` is the piece people miss, and it is what makes the ordering real
rather than hopeful.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Running finite work as a Deployment | It restarts forever on success | A Job |
| Leaving `concurrencyPolicy` at `Allow` | Overlapping runs accumulate, all reading and writing the same data | `Forbid` |
| No `timeZone` on a CronJob | It runs in whatever timezone the control plane has, invisibly | Set it explicitly, usually `Etc/UTC` |
| Assuming a Job runs once | `backoffLimit` retries it, so a non-idempotent migration runs several times | Make the work idempotent, or `backoffLimit: 0` |
| No `ttlSecondsAfterFinished` or history limits | Hundreds of `Completed` pods after a few months | `successfulJobsHistoryLimit: 3` plus a TTL |
| `restartPolicy: Always` | The manifest is rejected outright | `Never` or `OnFailure` |
| Setting `parallelism` to the cluster's capacity | The database is the bottleneck, and twelve pods are slower than four | Size it to what the dependency can take |

## Practice

A CronJob runs every 10 minutes with `concurrencyPolicy: Allow` and
`backoffLimit: 6`. The container has started failing immediately, every time.
How many pods exist after an hour, and what would you change?

Each scheduled run becomes a Job that retries seven times — the first attempt
plus six retries — and the exponential backoff means a single failing Job takes
around ten minutes to give up. So six runs an hour × seven pods is **about 42
pods**, all in `Error`, all retained.

Worse, because the backoff pushes each Job close to ten minutes, runs begin
overlapping under `Allow`, so you also have several Jobs active at once competing
for the same resource.

Two changes. **`concurrencyPolicy: Forbid`** stops runs piling on top of each
other. **A lower `backoffLimit`** — 1 or 2 — makes a broken job fail fast instead
of retrying for ten minutes, which matters because a job that fails immediately
and identically every time is never going to succeed on retry 6. Add
`ttlSecondsAfterFinished` and `failedJobsHistoryLimit` so the evidence is kept
briefly rather than forever.

:::keypoints
- A Job runs pods until a set number exit successfully; a CronJob creates a Job on a schedule.
- `restartPolicy: Always` is rejected in a Job — a pod that always restarts can never complete.
- `backoffLimit` retries with a doubling delay, so a broken Job can take over ten minutes to be marked `Failed`.
- Every failed pod is kept on purpose, which is how you read the logs afterwards.
- `concurrencyPolicy` defaults to `Allow`, so a run that outlasts its schedule accumulates copies. `Forbid` is usually what you meant.
- Always set `timeZone`, and set `ttlSecondsAfterFinished` or history limits unless you want thousands of `Completed` pods.
:::
