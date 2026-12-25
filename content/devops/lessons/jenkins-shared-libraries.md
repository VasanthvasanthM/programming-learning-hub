---
title: Jenkins shared libraries — reusing pipeline code
description: How a file in vars becomes a pipeline step, what the library version actually pins to, and why a floating version makes every build irreproducible.
kind: lesson
track: devops
block: H · Jenkins
order: 66
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A shared library is a repository whose vars directory becomes pipeline steps, so a file named deploy.groovy gives every pipeline a deploy step. The version you load is a git reference, and a branch name resolves at build time, which makes the build depend on whatever that branch contains today.
faq:
  - question: How does a file become a step?
    answer: Any file in the library's vars directory becomes a step named after the file, and its call method is what runs when you invoke it. So vars/deploy.groovy gives you a deploy step with no registration anywhere.
  - question: What does the version in the Library annotation mean?
    answer: It is a git reference — a branch, a tag, or a commit. A branch resolves at build time to whatever that branch points at, so the same pipeline can behave differently tomorrow without anyone changing it.
  - question: Should I pin the library to a tag?
    answer: Yes for anything that deploys. A tag or commit makes the build reproducible, and a branch does not. Pinning to main means a change to the library changes every pipeline at once, including the ones nobody is watching.
  - question: What goes in src versus vars?
    answer: vars holds the steps your pipelines call, one file per step. src holds ordinary classes for logic that is easier to write and test as a class, and resources holds non-Groovy files your steps read.
  - question: Can I load a library without configuring it in Jenkins?
    answer: Only if the administrator allows it. Configured global libraries are trusted and run without the script sandbox, which is exactly why adding one is an administrator decision and not a pipeline one.
---

By your fifth pipeline you will have copied the same twenty lines of deploy logic
five times. A shared library is how you stop doing that: it is a repository of
pipeline code that any Jenkinsfile can load and call as if the steps were built
into Jenkins.

On this page you will learn how to:

- lay out a library's `vars/`, `src/` and `resources/` directories
- write a step and call it from any Jenkinsfile
- see what each `@Library` version string actually pins to
- keep a deploy pipeline reproducible
- avoid the two errors every library author hits once

:::syntax
```groovy
@Library('shared@v3.2.0') _
```

The bare `_` is required: the annotation needs something to attach to.
:::

## The layout

A shared library is an ordinary git repository with three directories:

```text
jenkins-shared-library/
├── vars/
│   ├── deployToKubernetes.groovy     -> a step called deployToKubernetes()
│   ├── notifySlack.groovy            -> a step called notifySlack()
│   └── standardPipeline.groovy       -> a step called standardPipeline()
├── src/
│   └── com/example/
│       └── VersionNumber.groovy      -> a class you import
└── resources/
    └── com/example/
        └── deployment.yaml           -> a file your steps read
```

| Directory | Holds | Becomes |
| --- | --- | --- |
| `vars/` | One file per step | A step named after the file |
| `src/` | Ordinary Groovy classes | Something you `import` |
| `resources/` | Templates, scripts, data | Files you read with `libraryResource` |

:::note
The naming is the whole mechanism in `vars/`. There is no registration step and no
manifest: a file called `notifySlack.groovy` becomes a step called `notifySlack()`
because of its filename, and the method inside it that runs is `call`.
:::

## Writing a step

```groovy
// vars/notifySlack.groovy
def call(Map config = [:]) {
    def colour = [SUCCESS: 'good', UNSTABLE: 'warning', FAILURE: 'danger']
    def result = currentBuild.currentResult

    slackSend(
        channel: config.channel ?: '#builds',
        color:   colour[result] ?: 'warning',
        message: "${env.JOB_NAME} #${env.BUILD_NUMBER} — ${result}\n${env.BUILD_URL}"
    )
}
```

Used from any Jenkinsfile:

```groovy
@Library('shared@v3.2.0') _

pipeline {
    agent { label 'linux' }
    stages {
        stage('Build') { steps { sh 'npm ci && npm run build' } }
    }
    post {
        always { notifySlack(channel: '#shop-api') }
    }
}
```

:::note
The bare `_` after the annotation is required, and it is the strangest-looking
line in Jenkins. `@Library` is a Groovy annotation, and an annotation has to be
attached to something — the underscore is a throwaway variable that exists purely
to give it something to annotate.
:::

## Why it works — resolution, and what a version pins to

Two things are resolved when a build starts: which file becomes which step, and
which *version* of the library those files come from. The first is mechanical. The
second is where builds stop being reproducible.

```python
# The library repository's files, and what each one provides.
files = [
    "vars/deployToKubernetes.groovy",
    "vars/notifySlack.groovy",
    "vars/standardPipeline.groovy",
    "src/com/example/VersionNumber.groovy",
    "resources/com/example/deployment.yaml",
]

print("what each file provides:")
for path in files:
    top = path.split("/")[0]
    name = path.split("/")[-1].removesuffix(".groovy")
    if top == "vars":
        provides = f"a step: {name}()"
    elif top == "src":
        package = "/".join(path.split("/")[1:-1]).replace("/", ".")
        provides = f"a class: import {package}.{name}"
    else:
        provides = f"a resource: libraryResource('{'/'.join(path.split('/')[1:])}')"
    print(f"  {path:42} {provides}")

print()

# What each @Library version string resolves to, and when.
# A branch is resolved at BUILD time, so its content can change under you.
repository = {
    "v3.2.0":  "a1b2c3d",          # a tag: frozen
    "v3.1.0":  "9f8e7d6",
    "main":    "4c5d6e7",          # a branch: moves
    "develop": "8b9a0c1",
}

requests = [
    ("@Library('shared@v3.2.0')",  "v3.2.0"),
    ("@Library('shared@main')",    "main"),
    ("@Library('shared@a1b2c3d')", None),
    ("@Library('shared')",         "main"),      # no version: the configured default
]

print(f"{'written in the Jenkinsfile':30} {'resolves to':10} reproducible?")
print("-" * 70)
for written, ref in requests:
    if ref is None:
        commit, kind = "a1b2c3d", "a commit"
    else:
        commit, kind = repository[ref], ("a tag" if ref.startswith("v") else "a branch")
    reproducible = kind in ("a tag", "a commit")
    verdict = "yes" if reproducible else "NO -- resolves fresh every build"
    print(f"{written:30} {commit:10} {verdict}")

print()
# What happens when somebody pushes to the branch you did not pin.
print("somebody pushes one commit to main:")
repository["main"] = "7a8b9c0"
for written, ref in requests:
    if ref is None:
        continue
    print(f"  {written:30} now loads {repository[ref]}")

print()
pinned = sum(1 for _, ref in requests if ref is None or ref.startswith("v"))
print(f"{pinned} of {len(requests)} forms are reproducible.")
print("the two that are not will quietly run different library code")
print("tomorrow, with no change to the Jenkinsfile and no record of it")
print("in the build.")
```

```output
what each file provides:
  vars/deployToKubernetes.groovy             a step: deployToKubernetes()
  vars/notifySlack.groovy                    a step: notifySlack()
  vars/standardPipeline.groovy               a step: standardPipeline()
  src/com/example/VersionNumber.groovy       a class: import com.example.VersionNumber
  resources/com/example/deployment.yaml      a resource: libraryResource('com/example/deployment.yaml')

written in the Jenkinsfile     resolves to reproducible?
----------------------------------------------------------------------
@Library('shared@v3.2.0')      a1b2c3d    yes
@Library('shared@main')        4c5d6e7    NO -- resolves fresh every build
@Library('shared@a1b2c3d')     a1b2c3d    yes
@Library('shared')             4c5d6e7    NO -- resolves fresh every build

somebody pushes one commit to main:
  @Library('shared@v3.2.0')      now loads a1b2c3d
  @Library('shared@main')        now loads 7a8b9c0
  @Library('shared')             now loads 7a8b9c0

2 of 4 forms are reproducible.
the two that are not will quietly run different library code
tomorrow, with no change to the Jenkinsfile and no record of it
in the build.
```

The top half is the part with no surprises. `vars/notifySlack.groovy` is a step
called `notifySlack()`, and the filename is the API — rename the file and every
pipeline calling it breaks, which is why library files get renamed roughly never.

:::warning
The bottom half is the part that bites. Two of those four forms resolve to a
branch, and a branch is resolved **when the build starts**. Push one commit to
`main` and both silently load different code on the next build — not when somebody
edits the Jenkinsfile, not after a review, just whenever the library changes.
:::

That is fine for a notification helper and alarming for a deploy step. A pipeline
that pins `@Library('shared@main')` and calls `deployToKubernetes()` is a pipeline
whose deploy behaviour is whatever that branch contains at the moment the build
begins.

The honest trade-off:

| Version | Good for | Cost |
| --- | --- | --- |
| A tag, `shared@v3.2.0` | Anything that deploys | You must bump it to get fixes |
| A commit, `shared@a1b2c3d` | Debugging, bisecting | Unreadable in a Jenkinsfile |
| A branch, `shared@main` | Internal helpers, fast iteration | **Not reproducible** |
| Nothing, `shared` | Small teams, one pipeline | Whatever the administrator configured |

:::tip
Pin the deploy path to a tag and leave helpers on a branch if you like. There is
no rule that every pipeline must use the same version, and `@Library` can load
more than one library at a time.
:::

## `src/` and classes

```groovy
// src/com/example/VersionNumber.groovy
package com.example

class VersionNumber implements Serializable {
    String next(String current) {
        def parts = current.tokenize('.').collect { it as int }
        parts[2] = parts[2] + 1
        return parts.join('.')
    }
}
```

```groovy
@Library('shared@v3.2.0') _
import com.example.VersionNumber

// ...
    script {
        def version = new VersionNumber().next('3.2.0')   // 3.2.1
    }
```

:::warning
`implements Serializable` is not optional. Jenkins saves and restores the state of
a running pipeline so it can survive a controller restart, and anything held
across a step boundary has to be serialisable. Omit it and you get a
`NotSerializableException` that will not make sense until you know this.
:::

## Testing a library

A shared library is code, and it is code that every pipeline depends on. It
deserves the same treatment as your application:

| Approach | What it catches |
| --- | --- |
| A test pipeline on a branch | Does the step work end to end |
| Unit tests on `src/` classes | Logic errors, without Jenkins |
| `declarative-linter` on the consumers | Structure breakage after a change |
| A tag per release | Lets consumers upgrade deliberately |

:::warning
Change a library on a branch and you have changed every pipeline using that
branch. That is the single biggest argument for tags: a tag turns a library change
from an event that happens to everybody at once into one each team opts into.
:::

## Real-world scenarios

**"We added a step and no pipeline can see it."**

Either the file is not in `vars/`, or the pipeline pins a tag that predates it.
Check both — the second is more common and looks exactly like the first.

**"Our deploys changed behaviour and nobody touched the Jenkinsfile."**

The library is pinned to a branch, and somebody pushed to it. The measurement
above is this exact scenario.

**"`NotSerializableException` in a `src/` class."**

The class needs `implements Serializable`, because its state has to survive a
controller restart mid-build.

**"The step works in one pipeline and not another."**

Different `@Library` versions. Print the resolved version in the step itself if
this happens often.

**"A developer wants to add a library and the administrator said no."**

Configured global libraries run outside the script sandbox, so a library can do
anything on the controller. That is an administrator decision by design.

**"Our Jenkinsfiles are now one line long."**

That is `standardPipeline()` — a whole pipeline defined in the library. It is a
real pattern and it works, but it moves the pipeline out of the repository, so
nobody reading the application's code can see what its build does. Decide that
trade deliberately.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting the `_` after `@Library` | The annotation has nothing to attach to and the file does not compile | `@Library('shared@v3.2.0') _` |
| A branch version on a deploy pipeline | The build is not reproducible — the deploy runs whatever that branch holds today | Pin a tag |
| Renaming a file in `vars/` | Every pipeline calling that step breaks, because the filename is the API | Add the new name, keep the old one, remove it after consumers move |
| Omitting `implements Serializable` in `src/` | `NotSerializableException` as soon as a controller restart lands mid-build | Add it to every class held across a step |
| Changing a library branch without telling the consumers | Every pipeline on that branch changes at once, with no review and no record | Release with tags, and announce the version |
| A step missing from every pipeline | Either the file is not in `vars/`, or the consumer pins a tag that predates it | Check the pinned version first — it looks identical to the file being missing |
| Putting everything in `vars/` | Logic that wants to be a class ends up as a sprawling step with no tests | Move it to `src/` and unit-test it |
| Hiding the whole pipeline in the library | Nobody reading the application can see what its build does | Keep the stages in the Jenkinsfile; use the library for steps |

## Practice

A team pins `@Library('shared@main')` across 30 pipelines. One morning, 11 of
those pipelines start failing and 19 are fine. Nobody changed any Jenkinsfile.
What happened, and what do you do first?

**Somebody pushed to the library's `main` branch, and 11 pipelines use whatever
step that commit broke.** Because `main` is a branch, every one of those 30
pipelines re-resolves it at build time — as the measurement above shows — so a
single push changed all 30 at once. The 19 that still pass simply do not call the
affected step.

**First, confirm it rather than assume it.** Look at the library repository's
recent commits and at the console log of a failing build, which names the library
version it loaded. If the commit timing lines up with the first failure, you have
your answer in two minutes.

**Then revert the library commit, not the pipelines.** Fixing 11 Jenkinsfiles is
eleven changes to undo later; reverting one library commit restores all of them at
once.

**The lasting fix is tags.** Cut a tag, point the pipelines at it, and the same
mistake becomes a change that nobody notices until they choose to upgrade. The
reason to do it now rather than after the next incident is visible in the numbers:
one push reached 30 pipelines with no review, no record in any Jenkinsfile, and no
way to tell from a build which code it ran. That is a lot of blast radius for a
convenience, and a tag costs one line.

:::keypoints
- A file in `vars/` becomes a step named after the file, and the method that runs is `call` — the filename is the API.
- The bare `_` after `@Library` is a throwaway variable that gives the annotation something to attach to.
- A tag or a commit is reproducible. A branch, or no version at all, re-resolves at build time.
- One push to a library branch changes every pipeline pinned to it, at once, with no review and no record in any Jenkinsfile.
- Pin the deploy path to a tag; a branch is fine for helpers you iterate on.
- `src/` classes need `implements Serializable`, because pipeline state has to survive a controller restart.
- A library is code every pipeline depends on. Unit-test `src/`, and release it with tags.
:::
