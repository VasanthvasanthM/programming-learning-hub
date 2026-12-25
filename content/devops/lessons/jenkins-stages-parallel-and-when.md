---
title: Jenkins parallel stages and when conditions
description: Why six parallel stages on two executors are not parallel, how when decides which stages run, and what beforeAgent saves you on every skipped stage.
kind: lesson
track: devops
block: H · Jenkins
order: 62
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Parallel stages are limited by two things at once — how many executors are free, and how long the slowest branch takes. Adding branches past your executor count does nothing, and no number of executors beats the longest single branch.
faq:
  - question: Why did parallel stages not make my build faster?
    answer: Because parallel branches still need executors, and because the stage can never finish sooner than its longest branch. Six branches on two executors run two at a time, and if one branch dominates the timings the speedup can be under two times rather than six.
  - question: What is failFast?
    answer: Setting failFast true inside a parallel block cancels the remaining branches as soon as one fails. It saves executor time but means you only learn about the first failure, so leave it off while you are fixing a broad breakage.
  - question: What does beforeAgent do?
    answer: It evaluates the when condition before claiming an agent. Without it, a skipped stage still allocates an executor and checks out the code first, which wastes a slot and several seconds on every skipped stage of every build.
  - question: Can I use when on the whole pipeline?
    answer: No, when belongs to a stage. To skip an entire pipeline, filter at the trigger level or wrap the work in a single outer stage that carries the condition.
  - question: Does a skipped stage fail the build?
    answer: No. A skipped stage is reported as skipped and the build can still be a success, which means a condition that silently stopped matching leaves you with green builds that deploy nothing.
---

Two directives decide how a pipeline spends its time.

- `parallel` runs stages at the same time.
- `when` decides whether a stage runs at all.

Both look simple. Both have a surprise.

On this page you will learn how to:

- run stages at the same time with `parallel`
- work out how many executors a parallel block can actually use
- stop the other branches with `failFast`, and when not to
- guard a stage with `when`, and combine conditions
- stop skipped stages costing you an agent and a checkout

:::syntax
```groovy
stage('Checks') {
  failFast true
  parallel {
    stage('<name>') { steps { sh '<command>' } }
  }
}
```

`parallel` holds stages, never steps.
:::

## At a glance

| Directive | What it does |
| --- | --- |
| `parallel { }` | Run the enclosed stages at the same time |
| `failFast true` | Cancel the others when one fails |
| `when { }` | Run this stage only if the condition is true |
| `when { beforeAgent true }` | Decide **before** claiming an agent |
| `matrix { }` | Generate parallel stages from combinations |
| `options { disableConcurrentBuilds() }` | One build of this job at a time |

## Running stages in parallel

```groovy
pipeline {
    agent { label 'linux' }

    stages {
        stage('Install') {
            steps { sh 'npm ci' }
        }

        stage('Checks') {
            parallel {
                stage('Unit tests')        { steps { sh 'npm run test:unit' } }
                stage('Integration tests') { steps { sh 'npm run test:integration' } }
                stage('Lint')              { steps { sh 'npm run lint' } }
                stage('Type check')        { steps { sh 'npm run typecheck' } }
                stage('Security scan')     { steps { sh 'npm audit' } }
                stage('Build docs')        { steps { sh 'npm run docs' } }
            }
        }

        stage('Deploy') {
            when { branch 'main' }
            steps { sh './deploy.sh' }
        }
    }
}
```

Six checks at once. That is the intention.

:::note
Whether it happens depends on how many executors are free. Declaring six parallel
branches does not create six places to run them.
:::

## Why it works

This is where Jenkins differs from GitHub Actions.

A hosted runner pool feels endless, so adding parallel jobs usually helps. Your
Jenkins has a fixed number of executors, and parallel branches queue for them like
any other work.

So a parallel block has **two** ceilings:

1. **Your executor count.** Six branches on two executors run two at a time.
2. **Your slowest branch.** No number of executors beats the longest branch.

```python
# The six parallel branches and how long each takes, in seconds.
branches = [
    ("unit tests",        240),
    ("integration tests", 420),
    ("lint",               55),
    ("type check",         70),
    ("security scan",     180),
    ("build docs",         95),
]

serial = sum(seconds for _, seconds in branches)
longest = max(seconds for _, seconds in branches)

def wall_clock(executors):
    """Branches are handed to executors in declaration order, first one free."""
    free_at = [0] * executors
    for _, seconds in branches:
        slot = min(range(executors), key=lambda i: free_at[i])
        free_at[slot] += seconds
    return max(free_at)

print(f"{len(branches)} branches, {serial}s of work, longest branch {longest}s")
print(f"running them one after another: {serial}s")
print()
print(f"{'executors':>9}  {'wall clock':>10}  {'speedup':>7}  {'at once':>7}  limited by")
print("-" * 68)

for executors in (1, 2, 3, 6, 12):
    clock = wall_clock(executors)
    at_once = min(executors, len(branches))
    if clock == longest:
        limit = "the slowest branch"
    elif executors < len(branches):
        limit = f"only {executors} executor(s)"
    else:
        limit = "the slowest branch"
    print(f"{executors:>9}  {clock:>9}s  {serial / clock:>6.1f}x  {at_once:>7}  {limit}")

print()
print(f"the floor is {longest}s -- the integration tests alone.")
print(f"no executor count beats that, so {serial}s / {longest}s = "
      f"{serial / longest:.1f}x is the most")
print("this parallel block can ever save you.")
```

```output
6 branches, 1060s of work, longest branch 420s
running them one after another: 1060s

executors  wall clock  speedup  at once  limited by
--------------------------------------------------------------------
        1       1060s     1.0x        1  only 1 executor(s)
        2        545s     1.9x        2  only 2 executor(s)
        3        420s     2.5x        3  the slowest branch
        6        420s     2.5x        6  the slowest branch
       12        420s     2.5x        6  the slowest branch

the floor is 420s -- the integration tests alone.
no executor count beats that, so 1060s / 420s = 2.5x is the most
this parallel block can ever save you.
```

**The speedup stops at three executors.** Not six.

Here is why. One executor takes the 420-second integration tests. The other five
branches — 640 seconds of work — spread across the two remaining executors and
land at 335 and 305 seconds.

Both finish inside the 420 seconds the integration tests need. So the stage is
already as fast as it can be.

Six executors and twelve executors give the identical 420 seconds.

:::tip
People assume six branches want six executors. These want three. You can work the
number out from the timings alone: total work divided by the longest branch,
rounded up — 1060 over 420 is 2.5, so three.
:::

### The floor is not zero

The integration tests take 420 seconds on their own. No amount of hardware beats
that.

| Executors | Wall clock | Speedup |
| --- | --- | --- |
| 2 (common small setup) | 545s | **1.9×** |
| 3 or more | 420s | **2.5×** — the maximum |

Two executors gives **1.9×** from six "parallel" branches. Not six times. Less
than two.

:::tip
Do the arithmetic before adding branches. If one branch dominates, splitting
*that* branch is worth more than parallelising the other five — six parallel
checks where one takes seven minutes is a seven-minute stage with extra steps.
:::

## `failFast` — stopping the others

```groovy
        stage('Checks') {
            failFast true
            parallel {
                stage('Unit tests') { steps { sh 'npm run test:unit' } }
                stage('Lint')       { steps { sh 'npm run lint' } }
            }
        }
```

`failFast true` cancels the other branches as soon as one fails.

| Effect | `failFast true` | Left off |
| --- | --- | --- |
| Executors | Returned as soon as one fails | Held until every branch finishes |
| What you learn | One failure per run | Every failure in the stage |
| Right for | A healthy pipeline on a busy Jenkins | A wide breakage you are still diagnosing |

:::tip
Leave it off while fixing something broad. If a dependency upgrade broke four of
six checks, you want all four reports — not four runs.
:::

## `when` — running a stage only sometimes

`when` is how one Jenkinsfile serves every branch.

| Condition | True when |
| --- | --- |
| `branch 'main'` | The branch name matches |
| `branch pattern: 'release/*'` | The branch matches a pattern |
| `tag 'v*'` | The build is for a matching tag |
| `changeRequest()` | This is a pull request build |
| `environment name: 'DEPLOY', value: 'yes'` | A variable matches |
| `expression { ... }` | Any Groovy expression is true |
| `allOf { }` / `anyOf { }` / `not { }` | Combine the above |

```groovy
        stage('Deploy to staging') {
            when {
                beforeAgent true
                allOf {
                    branch 'main'
                    not { changeRequest() }
                }
            }
            agent { label 'deploy' }
            steps { sh './deploy.sh staging' }
        }
```

Here is the whole pipeline against the four situations it will really see:

```python
# What Jenkins knows about the build it is running.
contexts = [
    ("push to main",      {"branch": "main",         "tag": None,      "pr": False}),
    ("push to a feature", {"branch": "feature/cart", "tag": None,      "pr": False}),
    ("a pull request",    {"branch": "PR-41",        "tag": None,      "pr": True}),
    ("a release tag",     {"branch": "main",         "tag": "v2.1.0",  "pr": False}),
]

# Each stage and the condition guarding it.
stages = [
    ("Install",            lambda c: True),
    ("Checks",             lambda c: True),
    ("Comment on the PR",  lambda c: c["pr"]),
    ("Deploy to staging",  lambda c: c["branch"] == "main" and not c["pr"]),
    ("Deploy to live",     lambda c: c["tag"] is not None and c["tag"].startswith("v")),
]

width = max(len(name) for name, _ in stages)
print(f"{'stage':{width}}  " + "  ".join(f"{label:^19}" for label, _ in contexts))
print("-" * (width + 2 + 21 * len(contexts)))

for name, condition in stages:
    marks = []
    for _, context in contexts:
        marks.append("run" if condition(context) else "skipped")
    print(f"{name:{width}}  " + "  ".join(f"{m:^19}" for m in marks))

print()
for label, context in contexts:
    ran = [name for name, condition in stages if condition(context)]
    print(f"{label:20} runs {len(ran)} of {len(stages)} stages: {', '.join(ran)}")

print()
# The cost of NOT using beforeAgent, per build.
skipped_per_build = sum(
    1 for _, context in contexts for _, condition in stages if not condition(context)
)
seconds_to_claim_an_agent = 9   # allocate an executor, then check out the code
print(f"across those 4 builds, {skipped_per_build} stage-runs are skipped.")
print(f"without 'beforeAgent true' each one still claims an agent and checks out")
print(f"the code first: {skipped_per_build} x {seconds_to_claim_an_agent}s = "
      f"{skipped_per_build * seconds_to_claim_an_agent}s of executor time")
print("spent on stages that then do nothing.")
```

```output
stage                 push to main       push to a feature     a pull request        a release tag
-------------------------------------------------------------------------------------------------------
Install                    run                  run                  run                  run
Checks                     run                  run                  run                  run
Comment on the PR        skipped              skipped                run                skipped
Deploy to staging          run                skipped              skipped                run
Deploy to live           skipped              skipped              skipped                run

push to main         runs 3 of 5 stages: Install, Checks, Deploy to staging
push to a feature    runs 2 of 5 stages: Install, Checks
a pull request       runs 3 of 5 stages: Install, Checks, Comment on the PR
a release tag        runs 4 of 5 stages: Install, Checks, Deploy to staging, Deploy to live

across those 4 builds, 8 stage-runs are skipped.
without 'beforeAgent true' each one still claims an agent and checks out
the code first: 8 x 9s = 72s of executor time
spent on stages that then do nothing.
```

:::note
Every column is the same Jenkinsfile. That is the point: you maintain one pipeline
that knows where it is, not four pipelines.
:::

### Always add `beforeAgent true`

Without it, Jenkins claims an executor and checks out your repository **before**
checking the condition. Then it discovers the stage is skipped and releases
everything.

Across just four builds that wasted **72 seconds** of executor time on stages that
did nothing.

:::warning
Put `beforeAgent true` first in every `when` block. There is no case where you
want to allocate an agent and check out the repository in order to decide not to
use either.
:::

## Real-world scenarios

**"We added six parallel checks and the build is barely faster."**

Count your free executors. Two executors gave 1.9×, not 6×.

**"We have plenty of executors and it is still slow."**

You are at the floor. One branch is the whole stage. Split that branch.

**"Deploy stopped happening and all our builds are green."**

A `when` condition no longer matches — usually a renamed branch. A skipped stage
does not fail the build.

**"One branch failed and the others say aborted."**

`failFast true`. Turn it off if you need the full picture.

**"Our deploy stage runs on pull requests."**

Add `not { changeRequest() }`.

**"Skipped stages seem to take time."**

They do, without `beforeAgent true`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Adding parallel branches without counting executors | Six branches on two executors run two at a time, for about 1.9× | Count free executors first, then add branches |
| Parallelising around the slowest branch | The stage still takes as long as that branch, plus overhead | Split the longest branch instead |
| Omitting `beforeAgent true` | Every skipped stage still claims an agent and checks out the repository | `beforeAgent true` first in every `when` block |
| Reading a skipped stage as a passing stage | A green build that verified nothing | Check that the `when` condition still matches |
| `failFast true` while debugging a wide breakage | The other branches abort, so you see one failure per run | Turn it off until the breakage is understood |
| Hard-coded branch names in `when` | The condition outlives the branch, and the deploy silently stops | A pattern, or a variable the job supplies |
| `stash` with the same name in parallel branches | The last one to finish wins, silently | One stash name per branch |
| Steps directly inside `parallel` | The file is rejected — `parallel` holds stages | Wrap each branch in its own `stage` |

## Practice

A team has 4 executors. Their `Checks` stage runs 6 parallel branches — five take
about a minute each, one takes seven minutes.

They want to split the five short branches into ten shorter ones, to "use the
parallelism better".

Will that help?

**No. The arithmetic says so before you try.**

The stage cannot finish faster than its longest branch, and that is seven minutes.
Splitting five one-minute branches into ten thirty-second branches changes nothing
about the seven-minute one.

The wall clock stays at seven minutes. They would add scheduling overhead and nine
more rows in the pipeline view for zero seconds.

**It can make things worse.** With 4 executors and 11 branches, the short branches
now compete with the long one for slots. If the long branch is declared last, it
may not start until an executor frees up — making the stage *longer* than seven
minutes.

**The useful move is to split the seven-minute branch.**

If those are integration tests, shard them. Four branches of about 100 seconds
brings the floor from 420 seconds down to about 105. *Then* the executor count is
worth tuning.

**The rule: look at your longest branch first. It is the floor, and nothing you do
to the other branches moves it.**

:::keypoints
- A parallel block has two ceilings: your executor count, and your slowest branch.
- The branches a stage can use is total work divided by the longest branch, rounded up — usually fewer than you have branches.
- Nothing you do to the other branches moves the floor. Split the longest one.
- `failFast true` returns the executor sooner but reports only one failure per run.
- `when` is how one Jenkinsfile serves every branch; a skipped stage does not fail the build, and verified nothing.
- `beforeAgent true` belongs first in every `when` block — otherwise a skipped stage still costs an agent and a checkout.
:::
