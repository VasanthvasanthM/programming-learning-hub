---
title: Jenkins post, retry, timeout and build result
description: Which post blocks run for each build result, why a result can only ever get worse, and how unstable differs from failure in practice.
kind: lesson
track: devops
block: H · Jenkins
order: 64
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A build result can only move downwards through success, unstable, failure and aborted, so once a step marks it unstable nothing can raise it back. The post blocks then fire according to that final result, with always and cleanup running no matter what.
faq:
  - question: What is the difference between unstable and failure?
    answer: Failure means the build broke. Unstable means it completed but something is wrong, which is what a failing test report produces. Unstable builds still publish artifacts and still trigger downstream jobs unless you check for it.
  - question: Can a later stage make a failed build succeed again?
    answer: No. A build result only ever moves downwards, so once it is unstable or failed, nothing in a later stage raises it. This is why a catchError with a buildResult of unstable is permanent for that build.
  - question: Which post blocks always run?
    answer: always and cleanup run for every result. cleanup runs last, after all the others, which makes it the right place to delete a workspace or remove a temporary resource.
  - question: Does retry re-run the whole stage?
    answer: retry re-runs the block you wrapped, so if you wrap only the flaky command you repeat only that. Wrapping a whole stage repeats its side effects too, which can mean deploying twice.
  - question: Why did junit turn my passing build yellow?
    answer: Because the junit step marks a build unstable when the report contains failures. The step itself succeeded at publishing, so the stage is green while the build is yellow.
---

A build does not simply pass or fail. Jenkins has four results, they are ordered,
and a build can only ever move down that order — never back up. Once you
understand that one rule, the `post` section stops being mysterious.

On this page you will learn how to:

- tell the four build results apart, and why `UNSTABLE` is the odd one
- read which `post` blocks fire for a given result
- put cleanup, reports and notifications where they will actually run
- lower a result deliberately with `catchError`
- wrap the right thing in `retry` and `timeout`

:::syntax
```groovy
post {
  always  { junit '<report.xml>' }
  failure { mail to: '<address>', subject: '<text>' }
  cleanup { deleteDir() }
}
```

`post` sits beside `stages`, not inside it.
:::

## The four results

| Result | Means | Colour |
| --- | --- | --- |
| `SUCCESS` | Everything worked | Blue or green |
| `UNSTABLE` | Finished, but something is wrong | Yellow |
| `FAILURE` | A step failed | Red |
| `ABORTED` | Cancelled, or timed out | Grey |

:::note
`UNSTABLE` is the one that does not exist in most other CI tools. It means the
build completed and produced its artifacts, but a quality signal came back bad —
most commonly, tests failed. The build is yellow, not red.
:::

:::warning
Unstable builds still do things. They still publish artifacts and still trigger
downstream jobs unless you explicitly check the result. Yellow is not a warning
colour in Jenkins; it is a result that runs your deploy stage.
:::

## The `post` section

```groovy
pipeline {
    agent { label 'linux' }

    stages {
        stage('Test') {
            steps {
                sh 'npm test'
            }
        }
    }

    post {
        always {
            junit 'reports/junit.xml'
            archiveArtifacts artifacts: 'dist/**', fingerprint: true
        }
        success {
            echo 'Build is good'
        }
        unstable {
            echo 'Tests failed -- not deploying'
        }
        failure {
            mail to: 'team@example.com',
                 subject: "Build failed: ${env.JOB_NAME} #${env.BUILD_NUMBER}",
                 body: "${env.BUILD_URL}"
        }
        changed {
            echo 'The result is different from the previous build'
        }
        cleanup {
            deleteDir()
        }
    }
}
```

| Block | Runs when |
| --- | --- |
| `always` | Every time, whatever the result |
| `success` | Result is `SUCCESS` |
| `unstable` | Result is `UNSTABLE` |
| `failure` | Result is `FAILURE` |
| `aborted` | Result is `ABORTED` |
| `changed` | The result differs from the previous build |
| `fixed` | Previous build was bad, this one is `SUCCESS` |
| `regression` | Previous build was good, this one is worse |
| `cleanup` | Every time, and **last** of all |

:::warning
`always` and `cleanup` both run every time; the difference is ordering. `cleanup`
runs after everything else, which makes it the only safe place to `deleteDir()`.
Put it in `always` and you may delete the workspace before `junit` has read the
test report out of it.
:::

## Why it works — the result only moves downwards

Jenkins keeps one result for the build and applies a simple rule: a new result
replaces the current one **only if it is worse**. Nothing can improve a build's
result once it has been lowered.

This is why `catchError(buildResult: 'UNSTABLE')` is permanent, why a passing
later stage does not rescue an earlier failure, and why `post { success { } }`
simply does not fire.

Here is that lattice applied to a real sequence of events:

```python
# Worst last. A result only ever moves to a worse value.
ORDER = ["SUCCESS", "UNSTABLE", "FAILURE", "ABORTED"]

def worsen(current, proposed):
    """Jenkins keeps the worse of the two. It never improves a result."""
    return proposed if ORDER.index(proposed) > ORDER.index(current) else current

events = [
    ("pipeline starts",                       "SUCCESS"),
    ("Install: npm ci passes",                "SUCCESS"),
    ("Test: 3 tests fail, junit marks it",    "UNSTABLE"),
    ("Lint: passes cleanly",                  "SUCCESS"),   # cannot improve it
    ("Package: builds the artifact",          "SUCCESS"),
    ("post: archiveArtifacts succeeds",       "SUCCESS"),
]

result = "SUCCESS"
print(f"{'event':42} {'proposes':9} {'build result':12} note")
print("-" * 86)
for label, proposed in events:
    before = result
    result = worsen(result, proposed)
    if result != before:
        note = f"lowered from {before}"
    elif proposed != result:
        note = "ignored -- cannot improve"
    else:
        note = ""
    print(f"{label:42} {proposed:9} {result:12} {note}")

print()
print(f"final result: {result}")

# Which post blocks fire for that result.
previous = "SUCCESS"          # the build before this one
blocks = {
    "always":     True,
    "success":    result == "SUCCESS",
    "unstable":   result == "UNSTABLE",
    "failure":    result == "FAILURE",
    "aborted":    result == "ABORTED",
    "changed":    result != previous,
    "fixed":      previous != "SUCCESS" and result == "SUCCESS",
    "regression": ORDER.index(result) > ORDER.index(previous),
    "cleanup":    True,
}
print(f"previous build was {previous}, so the post blocks that run are:")
for name, fires in blocks.items():
    print(f"  {name:11} {'RUNS' if fires else 'skipped'}")

print()
ran = [n for n, f in blocks.items() if f]
print(f"{len(ran)} of {len(blocks)} blocks run: {', '.join(ran)}")
print("note that 'success' is not among them, even though every stage")
print("after the test stage succeeded.")
```

```output
event                                      proposes  build result note
--------------------------------------------------------------------------------------
pipeline starts                            SUCCESS   SUCCESS
Install: npm ci passes                     SUCCESS   SUCCESS
Test: 3 tests fail, junit marks it         UNSTABLE  UNSTABLE     lowered from SUCCESS
Lint: passes cleanly                       SUCCESS   UNSTABLE     ignored -- cannot improve
Package: builds the artifact               SUCCESS   UNSTABLE     ignored -- cannot improve
post: archiveArtifacts succeeds            SUCCESS   UNSTABLE     ignored -- cannot improve

final result: UNSTABLE
previous build was SUCCESS, so the post blocks that run are:
  always      RUNS
  success     skipped
  unstable    RUNS
  failure     skipped
  aborted     skipped
  changed     RUNS
  fixed       skipped
  regression  RUNS
  cleanup     RUNS

5 of 9 blocks run: always, unstable, changed, regression, cleanup
note that 'success' is not among them, even though every stage
after the test stage succeeded.
```

Row four is the whole lesson. `Lint` passed, and the build result did not change.
It *cannot*: by then the result was `UNSTABLE`, and `SUCCESS` is better than
`UNSTABLE`, so Jenkins ignores it. Every subsequent passing stage is ignored the
same way.

:::warning
This is why people think `post { success { } }` is broken. Every stage after the
failing test passed, the console log ends with success messages, and the `success`
block still never runs. It is not broken — the build is `UNSTABLE`, so `unstable`
runs instead.
:::

:::tip
Notice `regression` fired. The previous build was `SUCCESS` and this one is worse,
which is usually the condition you actually want to notify on. A `failure` block
tells you about every failed build, including the twelfth in a row; `regression`
tells you about the one where it started.
:::

| You want to be told | Use |
| --- | --- |
| Every bad build | `failure` |
| The build where it broke | `regression` |
| The build where it was fixed | `fixed` |
| Any change in either direction | `changed` |

## `catchError` — deliberately lowering the result

```groovy
        stage('Security scan') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'FAILURE') {
                    sh 'npm audit --audit-level=high'
                }
            }
        }
```

This says: if the scan fails, mark the *stage* red so it is visible, but only
lower the *build* to unstable so the pipeline continues. It is the right tool for
a check you want to see but not be blocked by.

:::warning
It is permanent. Once `catchError` sets `UNSTABLE`, the build ends unstable no
matter what follows — including a `post { success { } }` block you were counting
on.
:::

## `retry` and `timeout`

```groovy
        stage('Deploy') {
            steps {
                timeout(time: 5, unit: 'MINUTES') {
                    retry(3) {
                        sh './wait-for-healthy.sh'
                    }
                }
            }
        }
```

| Step | What it does |
| --- | --- |
| `retry(n) { }` | Re-run the block up to `n` times if it throws |
| `timeout(time: n, unit: 'MINUTES') { }` | Abort the block if it takes too long |
| `sleep(n)` | Wait, in seconds |
| `waitUntil { }` | Repeat a check until it returns true |

:::warning
Wrap the smallest thing that is flaky. `retry(3)` around an entire deploy stage
runs the deploy up to three times — and if the deploy partly succeeded, you have
now done it one and a half times. Wrap only the command whose failure is genuinely
transient, usually a health check or a network fetch.
:::

| Nesting | What the timeout covers |
| --- | --- |
| `timeout { retry { } }` | All three attempts together — five minutes total |
| `retry { timeout { } }` | Each attempt separately — a stuck deploy holds the executor for fifteen |

:::warning
`waitUntil` needs its own timeout. By itself it retries forever, with increasing
delay, so it is only safe inside a `timeout` block.
:::

## Real-world scenarios

**"Our builds are yellow and nobody knows why."**

Something marked them `UNSTABLE` — almost always `junit` finding failures in a test
report. The stage that published the report is green, because publishing worked;
the build is yellow, because the report had failures in it.

**"`post { success { } }` never runs even though the build looks fine."**

The result was lowered earlier and never came back up. Check for a `junit` step or
a `catchError` with `buildResult: 'UNSTABLE'`.

**"We got twelve failure emails for one broken build."**

`failure` fires on every bad build. Switch the notification to `regression` so it
fires on the transition, and add `fixed` so you hear when it recovers.

**"Our test report is missing when the build fails."**

`junit` was in `success` or inside the stage's own steps, which do not run after a
failing command. Put it in `post { always { } }`.

**"The workspace was deleted before the artifacts were archived."**

`deleteDir()` in `always` instead of `cleanup`. `cleanup` runs last, which is the
whole reason it exists.

**"A retry deployed our application twice."**

`retry` wrapped the deploy rather than the health check. Wrap only the part whose
failure is transient and has no side effects.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a later stage to fix the result | Nothing happens — a result only moves downwards | Check `currentBuild.result` if a later stage must know |
| `deleteDir()` in `always` | The workspace can go before `junit` has read the report out of it | Use `cleanup`, which runs last |
| `junit` inside the stage steps | It does not run when the tests fail, which is exactly when you need it | `post { always { junit '...' } }` |
| Notifying on `failure` instead of `regression` | An email per bad build, including the twelfth in a row | `regression` for the breakage, `fixed` for the recovery |
| `retry` around a whole stage | The side effects repeat — a partly succeeded deploy runs again | Wrap only the transient command |
| `timeout` inside `retry` | Each attempt gets the full timeout, so three attempts hold an executor three times as long | Put `timeout` on the outside |
| `waitUntil` with no timeout | It retries forever and holds the executor | Wrap it in `timeout` |
| Treating unstable as safe | Unstable builds still publish artifacts and still trigger downstream jobs | Guard the deploy on the result, not only the branch |
| A `when` condition that checks the branch only | A yellow build with failing tests deploys anyway | Add `expression { currentBuild.result == null }` |

## Practice

A pipeline has a `Test` stage that publishes a report with `junit`, and a
`Deploy` stage guarded by `when { branch 'main' }`. Three tests are failing, and
the team reports that "the build is yellow but it deployed anyway". Is that
possible, and what do you change?

**Yes, and this is the most common way an unstable build does damage.** `junit`
lowered the result to `UNSTABLE`, and the measurement above shows what that does:
nothing afterwards can raise it, so the build ends yellow. But `when { branch
'main' }` says nothing about the result — it only checks the branch. The branch is
still `main`, so the `Deploy` stage runs, and three failing tests get deployed
behind a yellow icon that nobody treats as urgent.

**The fix is to make the condition say what you mean:**

```groovy
        stage('Deploy') {
            when {
                beforeAgent true
                allOf {
                    branch 'main'
                    expression { currentBuild.result == null }
                }
            }
            steps { sh './deploy.sh' }
        }
```

`currentBuild.result` is `null` while the build is still clean — Jenkins only sets
it once something has lowered it — so that expression means "nothing has gone
wrong yet".

**The broader point is worth keeping.** Yellow is not a warning colour in Jenkins;
it is a result that still runs your deploy stages. If your pipeline treats
unstable as "mostly fine", decide that deliberately rather than by default, and if
it should block a deploy, say so in the `when` condition — because no part of
Jenkins will infer it for you.

:::keypoints
- A result only ever moves **downwards**. A passing later stage cannot rescue an earlier failure.
- `UNSTABLE` means the build finished and a quality signal came back bad — and an unstable build still deploys and still triggers downstream jobs.
- `post { success { } }` not firing almost always means `junit` or `catchError` lowered the result earlier.
- `junit` belongs in `post { always { } }`; inside the stage it will not run when the tests fail.
- `cleanup` runs last, which is the only safe place for `deleteDir()`.
- Notify on `regression` and `fixed` for the transitions; `failure` fires on every bad build.
- Wrap only the flaky command in `retry`, and keep `timeout` on the outside of it.
:::
