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

A Jenkinsfile is a text file at the root of your repository. It describes your
build.

Keeping it in the repository means your pipeline is reviewed in pull requests,
branches with your code, and can be rolled back.

None of that is true of a job clicked together in the web page.

On this page you will learn how to:

- write the smallest Jenkinsfile Jenkins will accept
- tell the required directives from the optional ones
- set `options` and `environment` so a build is traceable and bounded
- run commands with `sh`, and capture output or an exit code
- choose single or double quotes, and know why it matters for a secret

:::syntax
```groovy
pipeline {
  agent { label '<label>' }
  stages { stage('<name>') { steps { sh '<command>' } } }
}
```

Every Jenkinsfile is that skeleton with more blocks hung off it.
:::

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

That is every required piece.

| Piece | What it means | Required? |
| --- | --- | --- |
| `pipeline { }` | "This is a declarative pipeline" | **Yes** |
| `agent` | Where it runs | **Yes** |
| `stages { }` | Holds your stages | **Yes** |
| `stage('Name') { }` | One named group of steps | **Yes** |
| `steps { }` | The commands | **Yes** |
| `environment { }` | Variables | No |
| `options { }` | Build-wide settings | No |
| `post { }` | What to do afterwards | No |

:::note
Long Jenkinsfiles look intimidating. They are all just this skeleton with extra
blocks hung off it.
:::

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

Let's go through the new blocks.

## `agent` — where the build runs

| Form | What it does |
| --- | --- |
| `agent any` | Any free executor |
| `agent { label 'linux' }` | Only agents with that label |
| `agent none` | Each stage picks its own |
| `agent { docker { image 'node:20' } }` | Inside a container |

:::warning
`agent any` is fine to start and wrong to keep. Add a macOS or Windows agent and
it will eventually run your `sh 'npm ci'` on a machine with no `sh`.
:::

## `options` — two settings worth having everywhere

```groovy
    options {
        buildDiscarder(logRotator(numToKeepStr: '30'))
        timeout(time: 20, unit: 'MINUTES')
    }
```

| Option | Why |
| --- | --- |
| `buildDiscarder` | Jenkins keeps **every** build forever. That fills the disk. |
| `timeout` | A hung build holds an executor until somebody notices |
| `timestamps()` | A clock on every log line |
| `skipDefaultCheckout()` | Stops the automatic `git checkout` |
| `disableConcurrentBuilds()` | One build of this job at a time |

:::warning
Set `buildDiscarder` now. Jenkins keeps every build forever, and a full disk on
the controller is the most common way a small Jenkins falls over.
:::

## `environment` — variables for every step

```groovy
    environment {
        NODE_ENV = 'test'
        IMAGE    = "shop-api:${env.BUILD_NUMBER}"
    }
```

Everything here becomes a real environment variable in every `sh` command.

Jenkins also gives you its own:

| Variable | Example |
| --- | --- |
| `BUILD_NUMBER` | `184` |
| `JOB_NAME` | `shop-api/main` |
| `BRANCH_NAME` | `main` |
| `GIT_COMMIT` | the full commit hash |
| `WORKSPACE` | the folder the build runs in |
| `BUILD_URL` | a link to this build |

:::tip
Use `BUILD_NUMBER` to tag things. An image called `shop-api:184` can be traced
back to the exact build that made it. `shop-api:latest` cannot.
:::

## `sh` — running commands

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

:::note
`returnStatus: true` is how an expected failure is handled. A `grep` that finds
nothing exits 1 — not a broken build, but Jenkins treats every non-zero exit as
fatal.
:::

```groovy
    script {
        def hasDebug = sh(script: 'grep -rq console.log src/', returnStatus: true) == 0
        if (hasDebug) {
            echo 'There are leftover console.log calls in src/'
        }
    }
```

:::warning
`returnStdout` includes the trailing newline, so almost every real use ends in
`.trim()`. Forget it and your image tag has a line break in it.
:::

## Single quotes versus double quotes

This is the one piece of Groovy you must understand.

```groovy
    sh 'echo $BUILD_NUMBER'      // the SHELL expands it  -> 184
    sh "echo ${BUILD_NUMBER}"    // GROOVY expands it     -> echo 184
```

Both print `184`. They are not the same thing.

| Quotes | Who expands it | Jenkins sends the shell |
| --- | --- | --- |
| Single `'` | The shell | `echo $BUILD_NUMBER` |
| Double `"` | Groovy, first | `echo 184` |

For a build number, the difference is invisible.

:::warning
For a password the difference is everything. Double quotes make Groovy paste the
value into the command line before the shell sees it, and Jenkins prints that
command — so the secret lands in the log. Credentials belong in single quotes.
See [Credentials in Jenkins](/devops/jenkins-credentials/).
:::

## Why it works

Before any command runs, Jenkins checks the **shape** of your file.

Nearly every rejected Jenkinsfile breaks one of four rules:

1. The outermost block must be `pipeline`.
2. `pipeline` must have **both** `agent` and `stages`.
3. `stages` must have **at least one** `stage`, and every stage needs a name.
4. Every `stage` must have exactly one of `steps`, `stages`, `parallel` or
   `matrix`.

Here are four Jenkinsfiles checked against those rules:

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

**File 3 is the most common first attempt.** Putting `steps` directly inside
`pipeline` reads fine in English — "this pipeline has these steps".

Jenkins does not accept it. The nesting is fixed:

```text
pipeline  →  stages  →  stage  →  steps  →  sh
```

There is no shortcut through it.

File 4 is the subtle one. It has two stages, and the second is perfectly fine.

:::warning
One empty stage rejects **the whole file**. Jenkins checks the entire structure
before running anything, so a stage you were still writing stops the stages you
had finished. Comment out the unfinished stage rather than leaving it hollow.
:::

:::note
The good news is that a structure mistake never reaches an executor. It costs you
a linter run — if you run the linter.
:::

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

:::tip
Learn *Replay* too. On any build page it lets you edit the Jenkinsfile and run it
straight away, without committing — the fastest way to test a pipeline change.
The edit is not saved, so once it works you still have to commit it.
:::

| Problem | Where to look |
| --- | --- |
| File rejected | `declarative-linter`, before you push |
| A step misbehaves | *Replay* |
| "Which agent ran this?" | Top of the console log |
| A variable is empty | `sh 'env'` in a temporary stage |
| It worked yesterday | *Pipeline Steps* view |

## Real-world scenarios

**"The error points at a line that looks fine."**

It points at where Jenkins gave up, not where you went wrong. Check the nesting
above that line.

**"The build cannot find a command that exists on my laptop."**

`agent any` put it on a different machine. Pin the agent with a label.

**"My image tag has a newline in it."**

`returnStdout` includes the trailing newline. Add `.trim()`.

**"A `grep` step fails the build, but finding nothing is normal."**

Use `returnStatus: true` and check the number yourself.

**"The controller ran out of disk."**

No `buildDiscarder`. Jenkins keeps every build forever.

**"Our pipeline worked for a month and now hangs forever."**

A step is waiting on something and holding an executor. Add `timeout` to
`options`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `steps` directly inside `pipeline` | The file is rejected before anything runs | Steps belong in a `stage`, inside `stages` |
| A stage with no `steps` | One empty stage rejects the whole file | Give every stage `steps`, `stages`, `parallel` or `matrix` |
| `sh` sitting directly in a `stage` | Rejected — `sh` is not one of the four allowed blocks | Wrap it in `steps { }` |
| Leaving `agent any` in place | It eventually runs `sh` on a machine with no shell | Pin it with `agent { label 'linux' }` |
| No `buildDiscarder` | The controller disk fills and Jenkins stops | `buildDiscarder(logRotator(numToKeepStr: '30'))` |
| No `timeout` | One hung build holds an executor until somebody notices | `timeout(time: 20, unit: 'MINUTES')` in `options` |
| `returnStdout` without `.trim()` | The captured value carries a trailing newline into your image tag | Always `.trim()` the result |
| A non-zero exit you expected | A `grep` that finds nothing fails the build | `returnStatus: true`, then check the number |
| Double quotes where single quotes belong | Harmless for a build number; prints a secret into the log | Single quotes for anything from `withCredentials` |
| A stage name that does not match what it does | The linter accepts it, and the next person reads the wrong part of the log | Rename the stage, not the log |

## Practice

Jenkins rejects this. What are the two problems?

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

**Problem 1: `Build` has no `steps` block.**

`sh` cannot sit directly in a stage. A stage holds one of `steps`, `stages`,
`parallel` or `matrix` — and `sh` is none of those.

Wrap it in `steps { }` and rule four is satisfied.

**Problem 2: the stage called `Deploy` runs `npm test`.**

That is not a syntax error. The linter accepts it happily, because a stage name
means nothing to Jenkins. It is only a label for the log.

**The second one costs more.** A rejected file costs two minutes. A stage name
that lies costs the next person an hour of reading the wrong part of the log.

Rule four protects you automatically. Nothing protects you from a stage name.

:::keypoints
- The required pieces are `pipeline`, `agent`, `stages`, a named `stage`, and `steps` inside it.
- A stage holds exactly one of `steps`, `stages`, `parallel` or `matrix` — `sh` cannot sit in a stage directly.
- `buildDiscarder` and `timeout` belong in `options` on every pipeline you write.
- Any non-zero exit fails the build; `returnStatus: true` is how an expected failure is handled.
- `returnStdout` keeps the trailing newline, so almost every real use ends in `.trim()`.
- Single quotes let the **shell** expand a variable; double quotes let **Groovy** expand it first — which is how a secret reaches the log.
:::
