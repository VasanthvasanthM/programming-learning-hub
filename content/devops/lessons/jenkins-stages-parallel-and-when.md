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

Two directives shape how a pipeline actually spends its time: `parallel`, which
runs stages at the same time, and `when`, which decides whether a stage runs at
all.

Both look simple and both have a behaviour that surprises people. `parallel` is
capped by something you cannot see in the Jenkinsfile, and `when` can silently
turn a deploy into a no-op.

## At a glance

| Directive | What it does |
| --- | --- |
| `parallel { }` | Run the enclosed stages at the same time |
| `failFast true` | Cancel the other branches when one fails |
| `when { }` | Run this stage only if the condition holds |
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

Six checks, running at once. That is the intention. Whether it happens depends
entirely on how many executors are free.

## Why it works — parallel is capped twice

This is the difference between Jenkins and a hosted service like GitHub Actions.
A hosted runner pool feels infinite, so adding parallel jobs usually helps. Your
Jenkins has a fixed number of executors, and parallel branches compete for them
like any other work.

So a parallel block is limited by **two** ceilings at the same time:

1. **Your executor count.** Six branches on two executors run two at a time.
2. **Your slowest branch.** No number of executors finishes the build sooner than
   the longest single branch takes.

Here is the same six checks against different pool sizes:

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

**Look at where the speedup stops: three executors.** Not six. One executor takes
the 420-second integration tests, and the other five branches — 640 seconds of
work in total — spread across the two remaining executors and land at 335 and 305
seconds. Both finish inside the 420 the integration tests need, so the stage is
already as fast as it can possibly be. Six executors and twelve executors give
the identical 420 seconds.

**That is worth separating from the obvious guess.** People assume six parallel
branches want six executors. These six want three, and you can work out the
number from the branch timings alone — divide the total work by the longest
branch and round up: 1060 over 420 is 2.5, so three.

**And the floor is not zero.** The integration tests take 420 seconds on their
own, so no matter how much hardware you throw at this, the `Checks` stage cannot
finish faster than that. The most this parallel block can ever save is 1060
divided by 420 — about **2.5×**, and the output says so.

**Two executors is the case worth dwelling on**, because it is the most common
small-Jenkins setup, and there the six "parallel" branches deliver **1.9×**. Not
six times. Less than two. Anyone who promises a dramatic speedup from a
`parallel` block without checking the executor count is guessing.

**So do the calculation before adding branches.** If one branch dominates,
splitting *that* branch is worth more than parallelising the other five. Six
parallel checks where one takes seven minutes is a seven-minute stage with extra
steps.

### `failFast` — stopping the others

```groovy
        stage('Checks') {
            failFast true
            parallel {
                stage('Unit tests') { steps { sh 'npm run test:unit' } }
                stage('Lint')       { steps { sh 'npm run lint' } }
            }
        }
```

`failFast true` cancels the remaining branches the moment one fails. It gives you
the executor back sooner, at the cost of learning about only one failure per run.

**Leave it off while you are fixing something broad.** If a dependency upgrade
broke four of six checks, you want all four reports, not the first one.

## `when` — running a stage only sometimes

`when` is how a single Jenkinsfile serves every branch. The same file runs on
`main`, on feature branches, on tags and on pull requests, and `when` decides
which stages apply.

| Condition | True when |
| --- | --- |
| `branch 'main'` | The branch name matches |
| `branch pattern: 'release/*'` | The branch matches a pattern |
| `tag 'v*'` | The build is for a matching tag |
| `changeRequest()` | This is a pull request build |
| `environment name: 'DEPLOY', value: 'yes'` | An environment variable matches |
| `expression { ... }` | Any Groovy expression returns true |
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

Here is that whole pipeline evaluated against the four situations it will really
see:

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

**Every column is the same Jenkinsfile.** That is the point of `when` — you are not
maintaining four pipelines, you are maintaining one that knows where it is.

**`beforeAgent true` is nearly free and almost always right.** Without it, Jenkins
claims an executor and checks out your repository *before* evaluating the
condition, then discovers the stage is skipped and releases everything. The output
counts what that costs across just four builds. On a busy job it is a steady leak
of the scarce resource measured at the top of this page.

**Put `beforeAgent true` first in the `when` block** as a habit. There is no case
where you want to allocate an agent to decide not to use it, unless the condition
itself needs something from the workspace — which is rare, and worth a comment when
it happens.

## Real-world scenarios

**"We added six parallel checks and the build is barely faster."**

Count your free executors. Six branches on two executors run two at a time, and the
measurement above shows exactly what that does to the wall clock.

**"We have plenty of executors and it is still slow."**

Then you are at the floor: one branch is the whole stage. Split that branch, or
make it faster. More parallelism cannot help.

**"Deploy stopped happening and all our builds are green."**

A `when` condition no longer matches — a renamed branch is the usual cause. A
skipped stage does not fail the build, so the pipeline stays green while deploying
nothing.

**"One parallel branch failed and the others say aborted."**

`failFast true`. Turn it off if you need the full picture of what is broken.

**"Our deploy stage runs on pull requests and it should not."**

`branch 'main'` can be true on a pull request build depending on how the job is
set up. Add `not { changeRequest() }`, as in the example above.

**"Skipped stages seem to take time."**

They do, without `beforeAgent true` — each one allocates an executor and checks out
the repository before deciding to skip.

## Common mistakes

**Adding parallel branches without counting executors.** The branches queue.

**Parallelising around the slowest branch instead of splitting it.** The floor
does not move.

**Omitting `beforeAgent true`.** Every skipped stage still costs an agent and a
checkout.

**Reading a skipped stage as a passing stage.** It verified nothing.

**`failFast true` while debugging a wide breakage.** You see one failure of four.

**Hard-coded branch names in `when`.** They outlive the branch name.

**`stash` inside parallel branches with the same name.** The last one wins and the
others are lost.

## Practice

A team has 4 executors. Their `Checks` stage runs 6 parallel branches: five take
about a minute each and one takes seven minutes. They are considering splitting
the five short branches into ten shorter ones to "use the parallelism better".
Will that help?

**No, and the arithmetic says so before you try it.** The stage already cannot
finish faster than its longest branch, and that branch is seven minutes. Splitting
the five one-minute branches into ten thirty-second branches changes nothing about
the seven-minute one, so the wall clock stays at seven minutes. They would be
adding scheduling overhead and nine more entries in the pipeline view in exchange
for zero seconds.

**It can even make things worse.** With 4 executors and 11 branches, the short
branches now compete with the long one for slots. If the seven-minute branch is
declared last, it may not start until an executor frees up — turning a
seven-minute stage into something longer than seven minutes.

**The useful move is to split the seven-minute branch.** If those are integration
tests, shard them: four branches of roughly a hundred seconds each brings the
floor down from 420 seconds to about 105, and *then* the executor count becomes
the thing worth tuning. The general rule is the one the measurement above makes
concrete — **look at your longest branch first, because it is the floor, and
nothing you do to the other branches moves it.**
