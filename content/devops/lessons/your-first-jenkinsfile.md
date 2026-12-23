---
title: Your first Jenkinsfile — declarative pipeline basics
description: The five required parts of a declarative pipeline, what sh and environment really do, and the structure rules that decide whether Jenkins accepts your file.
kind: lesson
track: devops
block: H · Jenkins
order: 60
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A declarative pipeline needs a pipeline block containing agent and stages, at least one named stage, and steps inside that stage. Those four rules are what the linter checks before anything runs, and nearly every rejected Jenkinsfile breaks one of them.
faq:
  - question: What is the minimum valid Jenkinsfile?
    answer: A pipeline block with an agent, a stages block, one named stage, and a steps block inside it. Leave any of those out and the file is rejected before a single command runs.
  - question: What is the difference between sh and bat?
    answer: sh runs a shell command on Linux and macOS agents, bat runs a Windows batch command. A pipeline that must work on both either picks the agent by label or chooses between them with an if inside a script block.
  - question: Does a failing sh command fail the build?
    answer: Yes. Any non-zero exit code aborts the stage and fails the build. Use returnStatus true when you want the number instead of a failure, which is the standard way to handle a command whose non-zero result is expected.
  - question: Why can I not use a variable in single quotes?
    answer: Because single quotes are a plain Groovy string, so the dollar sign is passed through to the shell and the shell expands it. Double quotes make Groovy expand it first, before the shell ever sees it. That difference matters most with credentials.
  - question: What does the options block do?
    answer: It sets build-wide behaviour such as how many old builds to keep, a timeout for the whole run, and whether to add timestamps to the log. buildDiscarder and timeout are the two worth setting on every pipeline.
---

A Jenkinsfile is a text file at the root of your repository that describes your
build. Jenkins reads it, and runs it. Keeping it in the repository means your
pipeline is reviewed in pull requests, branches with your code, and can be rolled
back — none of which is true of a job clicked together in the web interface.

This page builds one from nothing, for a small service called `shop-api`.

## The smallest file that works

```groovy
pipeline {
    agent any

    stages {
        stage('Build') {
            steps {
                sh 'npm ci'
            }
        }
    }
}
```

That is genuinely all four required pieces:

| Piece | What it means | Required? |
| --- | --- | --- |
| `pipeline { }` | "This is a declarative pipeline" | **Yes** |
| `agent` | Where it runs | **Yes** |
| `stages { }` | The container for your stages | **Yes** |
| `stage('Name') { }` | One named step group, at least one | **Yes** |
| `steps { }` | The commands inside a stage | **Yes** |
| `environment { }` | Variables for the build | No |
| `options { }` | Build-wide settings | No |
| `post { }` | What to do after | No |

**Everything else is optional.** People get intimidated by long Jenkinsfiles, but
every one of them is this skeleton with extra blocks hung off it.

## Growing it into something real

```groovy
pipeline {
    agent { label 'linux' }

    options {
        buildDiscarder(logRotator(numToKeepStr: '30'))
        timeout(time: 20, unit: 'MINUTES')
        timestamps()
    }

    environment {
        CI          = 'true'
        NODE_ENV    = 'test'
        IMAGE       = "shop-api:${env.BUILD_NUMBER}"
    }

    stages {
        stage('Install') {
            steps {
                sh 'npm ci'
            }
        }

        stage('Test') {
            steps {
                sh 'npm test'
            }
        }

        stage('Build image') {
            steps {
                sh "docker build -t ${IMAGE} ."
            }
        }
    }

    post {
        always {
            junit 'reports/junit.xml'
        }
    }
}
```

Each new block earns its place. Let's go through them.

### `agent` — where the build runs

| Form | What it does |
| --- | --- |
| `agent any` | Any available executor |
| `agent { label 'linux' }` | Only agents with that label |
| `agent none` | No agent at pipeline level; each stage picks its own |
| `agent { docker { image 'node:20' } }` | Inside a container |

**`agent any` is fine to start with and wrong to keep.** The moment you have a
macOS agent or a Windows agent, `agent any` will eventually land your `sh 'npm ci'`
on a machine that has no `sh`. Pages later in this block cover labels properly.

### `options` — the two settings worth having everywhere

```groovy
    options {
        buildDiscarder(logRotator(numToKeepStr: '30'))
        timeout(time: 20, unit: 'MINUTES')
    }
```

| Option | Why |
| --- | --- |
| `buildDiscarder` | Jenkins keeps **every** build forever by default. On a busy job that fills the controller's disk, and a full disk takes Jenkins down. |
| `timeout` | A hung build holds an executor until somebody notices. With a timeout it releases it. |
| `timestamps()` | Puts a clock on every log line, which is the difference between "it was slow" and "the install took 11 minutes" |
| `skipDefaultCheckout()` | Stops the automatic `git checkout`, for when you want to control it |
| `disableConcurrentBuilds()` | One build of this job at a time |

**`buildDiscarder` is the one people wish they had set earlier.** Disk filling up
on the controller is the most common way a small Jenkins falls over.

### `environment` — variables for every step

```groovy
    environment {
        NODE_ENV = 'test'
        IMAGE    = "shop-api:${env.BUILD_NUMBER}"
    }
```

Everything here becomes a real environment variable in every `sh` command. Jenkins
also provides its own:

| Variable | Example value |
| --- | --- |
| `BUILD_NUMBER` | `184` |
| `JOB_NAME` | `shop-api/main` |
| `BRANCH_NAME` | `main` |
| `GIT_COMMIT` | the full commit hash |
| `WORKSPACE` | the directory the build runs in |
| `BUILD_URL` | a link straight to this build |

**`BUILD_NUMBER` is how you tag things.** An image called `shop-api:184` can be
traced back to the exact build that made it, which `shop-api:latest` cannot.

### `sh` — running commands

```groovy
    sh 'npm ci'                            // one command
    sh """
        npm ci
        npm run build
    """                                     // several
    sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
    sh(script: 'grep -q console.log src/*.js', returnStatus: true)
```

| Form | Returns | Fails the build on non-zero? |
| --- | --- | --- |
| `sh 'cmd'` | nothing | **Yes** |
| `sh(script: 'cmd', returnStatus: true)` | the exit code | No |
| `sh(script: 'cmd', returnStdout: true)` | the output text | Yes |

**`returnStatus: true` is how you handle an expected failure.** A `grep` that
finds nothing exits 1, and that is not a broken build — but by default Jenkins
treats every non-zero exit as fatal.

```groovy
    script {
        def hasDebug = sh(script: 'grep -rq console.log src/', returnStatus: true) == 0
        if (hasDebug) {
            echo 'There are leftover console.log calls in src/'
        }
    }
```

**`returnStdout` always gives you a trailing newline**, which is why almost every
real use of it ends in `.trim()`. Forgetting that produces image tags with a line
break in them.

### Single quotes versus double quotes

This is the one piece of Groovy you must understand, and it bites everyone once:

```groovy
    sh 'echo $BUILD_NUMBER'      // the SHELL expands it  -> 184
    sh "echo ${BUILD_NUMBER}"    // GROOVY expands it     -> echo 184
```

Both print `184`. They are not the same thing, and they do not stay
interchangeable:

- **Single quotes** hand the shell the literal text `echo $BUILD_NUMBER`. The
  shell substitutes the value.
- **Double quotes** make Groovy build the string `echo 184` first. The shell never
  sees a variable at all.

For a build number that difference is invisible. For a password it is the
difference between a safe pipeline and one that prints the secret into the log,
which is page [Credentials in Jenkins](/devops/jenkins-credentials/).

## Why it works — the four rules that decide acceptance

Before a single command runs, Jenkins checks the *shape* of your file. Nearly
every "my Jenkinsfile is rejected" is one of four structure rules, and knowing
them means you can fix the file by reading it rather than by guessing.

The rules, in the order they are applied:

1. The outermost block must be `pipeline`.
2. `pipeline` must contain **both** `agent` and `stages`.
3. `stages` must contain **at least one** `stage`, and every stage needs a name.
4. Every `stage` must contain exactly one of `steps`, `stages`, `parallel` or
   `matrix`.

Here are four Jenkinsfiles checked against exactly those rules:

```python
# Four Jenkinsfiles, written out as the structure Jenkins sees.
files = {
    "the working one": {
        "pipeline": {
            "agent": "any",
            "stages": [{"name": "Build", "steps": ["npm ci"]}],
        }
    },
    "no agent": {
        "pipeline": {
            "stages": [{"name": "Build", "steps": ["npm ci"]}],
        }
    },
    "steps outside a stage": {
        "pipeline": {
            "agent": "any",
            "steps": ["npm ci"],          # a very common first attempt
        }
    },
    "a stage with nothing in it": {
        "pipeline": {
            "agent": "any",
            "stages": [{"name": "Build"}, {"name": "Test", "steps": ["npm test"]}],
        }
    },
}

HOLDERS = ("steps", "stages", "parallel", "matrix")

def problems(doc):
    """The four structure rules, in the order Jenkins applies them."""
    found = []

    # 1. the outermost block
    if "pipeline" not in doc:
        return ["the file does not start with a pipeline block"]
    body = doc["pipeline"]

    # 2. the two required sections
    for required in ("agent", "stages"):
        if required not in body:
            found.append(f"missing required section '{required}'")

    # 3. at least one named stage
    stages = body.get("stages", [])
    if "stages" in body and not stages:
        found.append("no stages specified")
    for stage in stages:
        if not stage.get("name"):
            found.append("a stage with no name")

    # 4. every stage holds exactly one kind of content
    for stage in stages:
        held = [k for k in HOLDERS if k in stage]
        if not held:
            found.append(f"stage '{stage['name']}' has no steps")
        elif len(held) > 1:
            found.append(f"stage '{stage['name']}' has both {' and '.join(held)}")

    # the specific case of steps placed directly in pipeline
    if "steps" in body:
        found.append("steps placed directly in pipeline -- expected a stage")

    return found

for label, doc in files.items():
    found = problems(doc)
    verdict = "ACCEPTED" if not found else "REJECTED"
    print(f"{verdict}  {label}")
    for problem in found:
        print(f"          -> {problem}")

print()
accepted = sum(1 for doc in files.values() if not problems(doc))
print(f"{accepted} of {len(files)} files would run; {len(files) - accepted} are")
print("rejected before any command executes -- which is the useful part,")
print("because a structure mistake costs you nothing but a linter run.")
```

```output
ACCEPTED  the working one
REJECTED  no agent
          -> missing required section 'agent'
REJECTED  steps outside a stage
          -> missing required section 'stages'
          -> steps placed directly in pipeline -- expected a stage
REJECTED  a stage with nothing in it
          -> stage 'Build' has no steps

1 of 4 files would run; 3 are
rejected before any command executes -- which is the useful part,
because a structure mistake costs you nothing but a linter run.
```

**Look at the third file.** Putting `steps` directly inside `pipeline` is the most
common first attempt, because it reads perfectly well in English — "this pipeline
has these steps". Jenkins does not accept it. Steps live in a stage; stages live
in `stages`; `stages` lives in `pipeline`. There is no shortcut through that
nesting, and the linter's complaint when you try is literally that it *expected a
stage*.

**The fourth file is the subtle one.** It has two stages and the second is
perfectly fine — but one empty stage rejects the entire file. Jenkins validates
the whole structure before running anything, so a stage you were still writing
stops the stages you had finished. Comment the unfinished stage out rather than
leaving it hollow.

**This validation is also why Jenkinsfile errors are cheap.** A structure mistake
never gets as far as an executor, so it costs you a linter run, not a failed
build — provided you actually run the linter.

> A note on how this page was checked: Jenkins itself is a Java application and is
> not run here, so the Groovy blocks and console transcripts on this page are
> shown as written, not captured from a live server. The structure rules above
> *are* executed — the model applies them and reports the results you see.

## Checking and debugging

```bash
$ java -jar jenkins-cli.jar -s "$JENKINS_URL" -auth bhargav:$TOKEN \
    declarative-linter < Jenkinsfile
Jenkinsfile successfully validated.
```

**Replay is the other tool to know.** On any build page, *Replay* lets you edit the
Jenkinsfile and run it immediately without committing. It is the fastest way to
test a change to a pipeline, and the thing to remember is that the edit is **not
saved** — once it works, you still have to commit it.

| Problem | Where to look |
| --- | --- |
| File rejected | `declarative-linter`, before you push |
| A step misbehaves | *Replay*, to iterate without commits |
| "Which agent ran this?" | The top of the console log |
| A variable is empty | `sh 'env'` in a temporary stage |
| It worked yesterday | *Pipeline Steps* view, to see which step changed |

## Real-world scenarios

**"My Jenkinsfile is rejected and the error points at a line that looks fine."**

The error points at where Jenkins gave up, not where you went wrong. Check the
nesting above that line — an unclosed brace or `steps` outside a `stage` reports
at the next block.

**"The build cannot find a command that exists on my laptop."**

`agent any` put it on a different machine. Pin the agent with a label, or use a
container agent so the environment is part of the pipeline.

**"My image tag has a newline in it."**

`returnStdout` includes the trailing newline. Add `.trim()`.

**"A `grep` step fails the build even though finding nothing is normal."**

Non-zero exits are fatal by default. Use `returnStatus: true` and compare the
number yourself.

**"The controller ran out of disk."**

No `buildDiscarder`. Jenkins keeps every build and its logs forever until you tell
it not to.

**"Our pipeline worked for a month and now hangs forever."**

A step is waiting on something — a prompt, a lock, a network call with no timeout —
and it is holding an executor. The `timeout` option in `options` is what stops one
hung build from becoming a stuck queue.

## Common mistakes

**`steps` directly inside `pipeline`.** Steps belong in a stage.

**A stage with no `steps`.** One empty stage rejects the whole file.

**Leaving `agent any` in place.** It will eventually pick the wrong machine.

**No `buildDiscarder`.** The controller's disk fills, and Jenkins stops.

**No `timeout`.** One hung build holds an executor indefinitely.

**`returnStdout` without `.trim()`.** The trailing newline goes into your value.

**Double quotes where single quotes belong.** Harmless for a build number,
dangerous for a secret.

## Practice

You write this and Jenkins rejects it. What are the two problems?

```groovy
pipeline {
    agent any
    stages {
        stage('Build') {
            sh 'npm ci'
        }
        stage('Deploy') {
            steps {
                sh 'npm test'
            }
        }
    }
}
```

**The first problem is the missing `steps` block in `Build`.** `sh` cannot sit
directly in a stage — a stage holds exactly one of `steps`, `stages`, `parallel`
or `matrix`, and `sh` is a step, not one of those. Jenkins reads `Build` as a
stage containing nothing it recognises and rejects the file. Wrap the `sh` in
`steps { }` and rule four is satisfied.

**The second problem is not a syntax error at all**, which is why it is worth
asking about: the stage named `Deploy` runs `npm test`. The linter will accept
that happily, because the name of a stage means nothing to Jenkins — it is a label
for the log and the pipeline view, and nothing checks that it matches what the
stage does.

That second one is the more expensive mistake in practice. A rejected file costs
you two minutes; a stage whose name lies to you costs the next person an hour of
reading the wrong part of the log when a deploy fails. Rule four protects you
automatically. Nothing protects you from a stage name, so make them say what the
stage actually does.
