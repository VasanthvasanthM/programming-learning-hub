---
title: Build, test and deploy — chaining jobs with examples
description: Make one job wait for another with needs, pass values with outputs, move files with artifacts, and gate a deploy behind an environment approval.
kind: lesson
track: devops
block: D · CI/CD
order: 26
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Jobs run in parallel unless you add needs, which makes one wait for another. Because each job gets a fresh machine, nothing is shared — pass small values with outputs and files with artifacts. A deploy job is usually gated by an if condition and an environment with approval.
faq:
  - question: How do I make one job run after another?
    answer: Add needs with the name of the job it depends on. Jobs with no needs start immediately, and anything listing them waits, so a chain of needs produces a pipeline while the absence of needs produces parallelism.
  - question: Why can my deploy job not see the files the build job made?
    answer: Because each job runs on its own fresh machine with nothing shared. Upload what you built as an artifact in the build job and download it in the deploy job, or rebuild it.
  - question: How do I pass a value from one job to another?
    answer: Declare it under the job's outputs, set it in a step with the step output syntax, and read it as needs.jobname.outputs.name. Artifacts are for files; outputs are for short strings.
  - question: Does a failed job stop the jobs that depend on it?
    answer: Yes. A job whose dependency failed is skipped rather than run, and a skipped job reports as skipped rather than failed. Use if always to run a job even when something upstream failed.
  - question: How do I require a human approval before deploying?
    answer: Use an environment with required reviewers configured in the repository settings. The deploy job then pauses and waits for someone to approve it, and the wait is recorded in the run.
---

Jobs run in parallel by default and share nothing. Turning that into a pipeline
means two things: declaring **order** with `needs`, and moving **data** between
machines that have no connection to each other.

On this page you will learn how to:

- declare order with `needs`, and read the graph it produces
- move strings and files between jobs that share nothing
- make a cleanup job actually run when things break
- gate a deploy with `if:`, `environment:` and `concurrency:`

:::syntax
```yaml
jobs:
  deploy:
    needs: [build, test]
    if: github.ref == 'refs/heads/main'
```

No `needs` means "start now". `needs` waits for **all** of them to succeed.
:::

## The keys at a glance

| Key | What it does |
| --- | --- |
| `needs:` | Wait for another job to succeed |
| `outputs:` | Publish a short value for later jobs |
| `needs.<job>.outputs.<name>` | Read it |
| `if:` | Run only when a condition holds |
| `environment:` | Deployment target, with optional approval |
| `actions/upload-artifact` | Save files for later jobs |
| `actions/download-artifact` | Retrieve them |
| `concurrency:` | Stop two runs of the same thing overlapping |

## A three-stage pipeline

```yaml
name: Deploy

on:
  push:
    branches: [main]

concurrency:
  group: deploy-${{ github.ref }}
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    outputs:
      version: ${{ steps.meta.outputs.version }}
    steps:
      - uses: actions/checkout@v4

      - id: meta
        run: echo "version=$(git describe --tags --always)" >> "$GITHUB_OUTPUT"

      - run: npm ci
      - run: npm run build

      - uses: actions/upload-artifact@v4
        with:
          name: dist
          path: dist/
          retention-days: 7

  test:
    runs-on: ubuntu-latest
    needs: build
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npm test

  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npm run lint

  deploy:
    runs-on: ubuntu-latest
    needs: [build, test, lint]
    if: github.ref == 'refs/heads/main'
    environment:
      name: production
      url: https://shop.example.com
    steps:
      - uses: actions/download-artifact@v4
        with:
          name: dist
          path: dist/

      - run: ./deploy.sh dist/
        env:
          VERSION: ${{ needs.build.outputs.version }}
```

```bash
$ gh run view 12584102883
✓ main Deploy · 12584102883
Triggered via push about 5 minutes ago

JOBS
✓ build in 1m12s (ID 34982201441)
✓ lint in 46s (ID 34982201442)
✓ test in 1m31s (ID 34982201590)
✓ deploy in 38s (ID 34982203112)
```

:::note
`lint` has no `needs`. It started at the same time as `build` and finished first.
Only `deploy` waited for all three.
:::

## needs — declaring order

```yaml
  test:
    needs: build            # one dependency

  deploy:
    needs: [build, test, lint]    # several
```

A job with no `needs` starts immediately. A job with `needs` waits for **all** of
them to succeed.

**A failed dependency skips the dependent job** rather than failing it:

```bash
$ gh run view 12584109921
✗ main Deploy · 12584109921

JOBS
✓ build in 1m09s
✓ lint in 44s
✗ test in 52s
-  deploy
```

:::note
`deploy` shows `-`, meaning skipped. That distinction matters when reading a run:
a cross is something that ran and failed, a dash is something that never ran.
:::

To run a job anyway — a notification, a cleanup — use a status function:

```yaml
  notify:
    needs: [build, test, deploy]
    if: always()
    steps:
      - run: ./notify.sh "${{ needs.deploy.result }}"
```

| Function | Runs when |
| --- | --- |
| `success()` | Everything in `needs` succeeded (the default) |
| `failure()` | Something in `needs` failed |
| `cancelled()` | The run was cancelled |
| `always()` | **Always**, even on failure or cancellation |

:::warning
`if: always()` is how a cleanup job actually cleans up. Without it, the job that
tears down your test infrastructure is skipped exactly when the tests failed and
left it running.
:::

## Why it works — needs is a dependency graph

`needs` describes a graph, and GitHub runs as much of it in parallel as the graph
allows. The total time is therefore the **slowest path**, not the sum.

```python
# Each job: what it waits for, and how long it takes.
jobs = {
    "build":   {"needs": [],                        "seconds": 72},
    "lint":    {"needs": [],                        "seconds": 46},
    "test":    {"needs": ["build"],                 "seconds": 91},
    "e2e":     {"needs": ["build"],                 "seconds": 180},
    "deploy":  {"needs": ["build", "test", "lint"], "seconds": 38},
    "notify":  {"needs": ["deploy", "e2e"],         "seconds": 5},
}

# Start each job as soon as everything it needs has finished.
finish, waves, remaining = {}, [], dict(jobs)
while remaining:
    ready = [name for name, job in remaining.items()
             if all(dep in finish for dep in job["needs"])]
    if not ready:
        raise SystemExit("circular needs -- GitHub would refuse this workflow")
    wave = []
    for name in ready:
        starts = max((finish[d] for d in remaining[name]["needs"]), default=0)
        finish[name] = starts + remaining[name]["seconds"]
        wave.append((name, starts, finish[name]))
    waves.append(wave)
    for name in ready:
        del remaining[name]

for number, wave in enumerate(waves, 1):
    print(f"wave {number} -- these start together:")
    for name, starts, ends in sorted(wave, key=lambda w: w[2]):
        waited = f"waits {starts:>3}s, " if starts else "starts at 0s, "
        print(f"    {name:8} {waited}done at {ends:>3}s")

total = max(finish.values())
serial = sum(job["seconds"] for job in jobs.values())
print(f"\nwall-clock time      {total:>4}s")
print(f"sum of every job     {serial:>4}s")
print(f"saved by parallelism {serial - total:>4}s")
print()

# The critical path is what actually decides the wall-clock time.
def path_to(name):
    if not jobs[name]["needs"]:
        return [name]
    slowest = max(jobs[name]["needs"], key=lambda d: finish[d])
    return path_to(slowest) + [name]

critical = path_to(max(finish, key=finish.get))
print(f"critical path: {' -> '.join(critical)}")
print(f"  {' + '.join(str(jobs[j]['seconds']) for j in critical)} = {total}s")
print()
print("Speeding up 'lint' changes nothing -- it is not on that path.")
print("Only shortening a job on the critical path shortens the pipeline.")
```

```output
wave 1 -- these start together:
    lint     starts at 0s, done at  46s
    build    starts at 0s, done at  72s
wave 2 -- these start together:
    test     waits  72s, done at 163s
    e2e      waits  72s, done at 252s
wave 3 -- these start together:
    deploy   waits 163s, done at 201s
wave 4 -- these start together:
    notify   waits 252s, done at 257s

wall-clock time       257s
sum of every job      432s
saved by parallelism  175s

critical path: build -> e2e -> notify
  72 + 180 + 5 = 257s

Speeding up 'lint' changes nothing -- it is not on that path.
Only shortening a job on the critical path shortens the pipeline.
```

Three things from that.

**The pipeline takes less than the sum of its jobs**, because everything with no
unmet dependency runs at once. That is why splitting one long job into several
parallel ones is usually the cheapest speedup available.

:::tip
The critical path decides the wall-clock time. Optimising `lint` saves nothing at
all, because it is not on the path — worth checking before spending a day on the
wrong job.
:::

:::note
A circular `needs` has no valid order, and the loop above would hit that case.
GitHub detects it and refuses the workflow rather than deadlocking.
:::

## Passing data between jobs

Each job is a different machine, so there are exactly two mechanisms.

**`outputs` for short strings:**

```yaml
  build:
    outputs:
      version: ${{ steps.meta.outputs.version }}
    steps:
      - id: meta
        run: echo "version=1.4.2" >> "$GITHUB_OUTPUT"

  deploy:
    needs: build
    steps:
      - run: echo "Deploying ${{ needs.build.outputs.version }}"
```

:::warning
Two steps to it, and both are easy to get wrong. The **step** writes to
`$GITHUB_OUTPUT` and must have an `id`. The **job** then re-exports it under
`outputs`. Miss the second and `needs.build.outputs.version` is empty with no
error.
:::

**`artifacts` for files:**

```yaml
      - uses: actions/upload-artifact@v4
        with:
          name: dist
          path: dist/
          retention-days: 7
```

```bash
$ gh run download 12584102883 --name dist
$ ls dist/
index.html  assets/
```

:::tip
Artifacts cost storage and are billed, so set `retention-days` rather than taking
the 90-day default for a build you will never look at.
:::

:::warning
Do not put secrets in either. An artifact is downloadable by anyone who can read
the repository, and outputs appear in logs.
:::

## Gating the deploy

```yaml
  deploy:
    needs: [build, test, lint]
    if: github.ref == 'refs/heads/main'
    environment:
      name: production
      url: https://shop.example.com
```

Two separate gates:

**`if:` is a condition the workflow evaluates.** Here it means the deploy job is
skipped on every branch except `main`, so the same workflow can run on pull
requests without deploying them.

**`environment:` is a gate GitHub enforces.** Configure required reviewers on the
environment in repository settings and the job pauses:

```bash
$ gh run view 12584102883
* main Deploy · 12584102883

JOBS
✓ build in 1m12s
✓ lint in 46s
✓ test in 1m31s
*  deploy  Waiting for approval from 2 reviewers
```

:::tip
That wait is recorded in the run, which makes the environment the right place for
an approval rather than a manual step somebody has to remember.
:::

## concurrency — stopping overlap

```yaml
concurrency:
  group: deploy-${{ github.ref }}
  cancel-in-progress: false
```

Two pushes in quick succession would otherwise start two deploys that race each
other.

| Setting | Effect |
| --- | --- |
| `cancel-in-progress: true` | Cancel the older run. Right for **tests**. |
| `cancel-in-progress: false` | Queue behind it. Right for **deploys**. |

:::warning
The choice matters. Cancelling a test run saves money and nothing is lost;
cancelling a deploy halfway can leave a release half applied, so a deploy should
queue.
:::

## Real-world scenarios

**"The deploy job cannot find the build output."**

Each job is a fresh machine. Upload the build as an artifact and download it in
the deploy job — or rebuild, which is sometimes simpler than it sounds since the
cache makes it fast.

**"`needs.build.outputs.version` is empty."**

The step wrote to `$GITHUB_OUTPUT` but the job never re-exported it under
`outputs:`. Both halves are required, and the missing half fails silently.

**"Our cleanup job never runs when things break."**

It inherits the default `if: success()`. Add `if: always()`.

**"Two deploys ran at once and the second overwrote the first."**

No `concurrency` group. Add one keyed by the branch, with
`cancel-in-progress: false`.

**"The pipeline takes 12 minutes and I cannot see why."**

`gh run view <id>` lists per-job timings. Work out the critical path, as above,
and only optimise jobs on it. Parallelising something that already waits for a
slower sibling changes nothing.

**"Can one job need a job that is skipped?"**

Yes, and it will be skipped too unless you use `if: always()` or
`if: !cancelled()`. A skipped dependency counts as not-succeeded, which is why
conditional deploy chains need their status functions written deliberately.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting jobs to share a filesystem | The deploy job cannot find the build output | Upload and download an artifact, or rebuild |
| A step output with no job output | `needs.build.outputs.version` is empty, with no error | Declare both halves |
| Cleanup on the default condition | It is skipped exactly when it was needed | `if: always()` |
| `cancel-in-progress: true` on a deploy | A release is left half applied | `false` for deploys; `true` is for tests |
| No `concurrency` on a deploy | Two pushes start two deploys that race | A group keyed by the branch |
| Optimising a job off the critical path | The pipeline is exactly as slow as before | Read per-job timings and find the longest chain |
| 90-day artifact retention by default | Storage you pay for and never read | Set `retention-days` |

## Practice

A workflow has `build`, `test` and `deploy`, each with `needs` pointing at the
previous one. `build` takes 2 minutes, `test` 6 and `deploy` 1. A colleague adds
a `lint` job with `needs: build` taking 30 seconds, and reports the pipeline got
no slower. Why?

Because `lint` is not on the critical path. With `needs: build` it starts the
moment `build` finishes, runs for 30 seconds alongside `test`, and finishes five
and a half minutes before `test` does. The wall-clock time is still
`build + test + deploy` = 9 minutes, because that is the longest chain.

The useful follow-on: **adding `lint` to `deploy`'s `needs` would also cost
nothing**, since `test` already gates it and takes far longer. So you get the
lint gate for free. But if someone later makes `lint` take seven minutes, it
silently becomes the critical path and the pipeline grows by a minute with no
obvious cause — which is why reading per-job timings occasionally, rather than
only when something feels slow, is worth the habit.

:::keypoints
- Jobs are separate machines: `outputs` carries short strings, artifacts carry files, nothing else crosses.
- A step output needs an `id` **and** a job-level `outputs:` entry. Miss the second and it is silently empty.
- A failed dependency **skips** a dependent job — a dash in the run, not a cross.
- `if: always()` is how a cleanup job cleans up when the tests failed and left things running.
- The pipeline takes as long as its critical path, so optimising a job off that path changes nothing.
- `cancel-in-progress: true` for tests, `false` for deploys — a cancelled deploy can leave a release half applied.
:::
