---
title: Jenkins agents, labels and workspaces — with examples
description: How agent and label pick a machine, why a label expression that matches nothing queues forever with no error, and what the workspace actually is.
kind: lesson
track: devops
block: H · Jenkins
order: 61
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A label expression is boolean algebra over the labels your agents carry, and Jenkins runs the build on any agent that satisfies it. An expression matching no agent is not an error — the build simply waits in the queue forever, which is the single most confusing failure in Jenkins.
faq:
  - question: Why is my build stuck in the queue with no error?
    answer: Almost always a label expression that matches no agent. Jenkins treats this as "wait until a suitable agent appears" rather than an error, so the build waits indefinitely. Hover the queued item and Jenkins names the label it cannot satisfy.
  - question: What is a workspace?
    answer: A directory on the agent where your build runs, named after the job. It is reused between builds of the same job on the same agent, which is why a stale file from a previous build can affect the next one.
  - question: Should I use agent any?
    answer: Only while you have one kind of agent. As soon as you add a machine with a different operating system or toolset, agent any will eventually pick the wrong one and the failure will look like a broken build rather than a scheduling mistake.
  - question: What does agent none do?
    answer: It says the pipeline as a whole claims no executor, and each stage must declare its own agent. Use it when stages need different machines, so a long pipeline does not hold an executor it is not using.
  - question: Why did my files disappear between stages?
    answer: Because each agent block gets its own workspace on a possibly different machine. Files do not travel between agents. Use stash and unstash for small files, or an artifact repository for anything large.
---

Every build runs somewhere. `agent` says where.

Get it wrong one way and your build runs on a machine without the right tools.

Get it wrong the other way and your build waits in the queue **forever**, with no
error at all.

That second one is why this page exists.

On this page you will learn how to:

- pick between the five forms of `agent`
- write a label expression, and see how fast `&&` shrinks the pool
- find out why a build has been queued with no error at all
- give one stage its own agent, and move files between them
- work with a reused workspace instead of against it

:::syntax
```groovy
agent { label 'linux && docker && !slow' }
```

A shopping list, not a machine name: needs Linux, needs Docker, not the slow box.
:::

## The forms of `agent`

| Form | Where the build runs |
| --- | --- |
| `agent any` | Any agent with a free executor |
| `agent { label 'linux' }` | Any agent with the `linux` label |
| `agent none` | Nowhere — each stage picks its own |
| `agent { docker { image 'node:20' } }` | In a container |
| `agent { dockerfile true }` | In a container built from your Dockerfile |

## Labels

A label is just a word you attach to an agent. An agent can carry many.

```text
build-1    linux  docker  fast
build-2    linux  docker  fast
build-3    linux  slow
mac-1      macos  fast
win-1      windows  fast
gpu-1      linux  docker  gpu  slow
```

A label expression combines those words:

| Operator | Means | Example |
| --- | --- | --- |
| `&&` | both | `linux && docker` |
| `\|\|` | either | `macos \|\| windows` |
| `!` | not | `linux && !slow` |
| `( )` | grouping | `(linux \|\| macos) && fast` |

```groovy
pipeline {
    agent { label 'linux && docker && !slow' }
    stages {
        stage('Build') {
            steps {
                sh 'docker build -t shop-api:${BUILD_NUMBER} .'
            }
        }
    }
}
```

Read that as a shopping list: needs Linux, needs Docker, must not be the slow
machine.

## Why it works

Here is the part that trips everyone.

Jenkins never checks whether your expression *can* be satisfied. It compares the
expression against each agent, and if none match it queues the build and waits —
because a suitable agent might connect later.

:::warning
That assumption is reasonable and it means a typo produces no error. It produces
silence. There is no log to read, because the build never started.
:::

```python
import re

# The agents and the labels each one carries.
agents = {
    "build-1": {"linux", "docker", "fast"},
    "build-2": {"linux", "docker", "fast"},
    "build-3": {"linux", "slow"},
    "mac-1":   {"macos", "fast"},
    "win-1":   {"windows", "fast"},
    "gpu-1":   {"linux", "docker", "gpu", "slow"},
}

def matches(expression, labels):
    """A Jenkins label expression is boolean algebra over label names."""
    names = set(re.findall(r"[A-Za-z_]\w*", expression))
    env = {name: (name in labels) for name in names}
    python_form = (expression
                   .replace("&&", " and ")
                   .replace("||", " or ")
                   .replace("!", " not "))
    return eval(python_form, {"__builtins__": {}}, env)

expressions = [
    "linux",
    "linux && docker",
    "linux && docker && !slow",
    "macos || windows",
    "(linux || macos) && fast",
    "linux && gpu && fast",        # gpu-1 is slow, so nothing matches
    "docker && windows",           # no Windows agent has docker
    "linux && dcoker",             # a typo
]

print(f"{'expression':28} {'agents':>6}  which ones")
print("-" * 72)

stuck = []
for expression in expressions:
    eligible = [name for name, labels in agents.items() if matches(expression, labels)]
    shown = ", ".join(eligible) if eligible else "NONE -- queues forever"
    print(f"{expression:28} {len(eligible):>6}  {shown}")
    if not eligible:
        stuck.append(expression)

print()
print(f"{len(stuck)} of {len(expressions)} expressions match no agent.")
print("Jenkins reports none of them as an error. Each one is a build")
print("that sits in the queue until somebody notices.")

print()
# How fast narrowing happens: each extra && cuts the pool.
print("each requirement you add removes agents:")
narrowing = "linux"
for extra in ("docker", "fast", "gpu"):
    eligible = [n for n, l in agents.items() if matches(narrowing, l)]
    print(f"  {narrowing:34} -> {len(eligible)} agent(s)")
    narrowing += f" && {extra}"
eligible = [n for n, l in agents.items() if matches(narrowing, l)]
print(f"  {narrowing:34} -> {len(eligible)} agent(s)")
```

```output
expression                   agents  which ones
------------------------------------------------------------------------
linux                             4  build-1, build-2, build-3, gpu-1
linux && docker                   3  build-1, build-2, gpu-1
linux && docker && !slow          2  build-1, build-2
macos || windows                  2  mac-1, win-1
(linux || macos) && fast          3  build-1, build-2, mac-1
linux && gpu && fast              0  NONE -- queues forever
docker && windows                 0  NONE -- queues forever
linux && dcoker                   0  NONE -- queues forever

3 of 8 expressions match no agent.
Jenkins reports none of them as an error. Each one is a build
that sits in the queue until somebody notices.

each requirement you add removes agents:
  linux                              -> 4 agent(s)
  linux && docker                    -> 3 agent(s)
  linux && docker && fast            -> 2 agent(s)
  linux && docker && fast && gpu     -> 0 agent(s)
```

**Three of the eight match nothing.**

Two are genuinely impossible — no fast GPU machine, no Windows agent with Docker.

The third is a typo: `dcoker`.

All three behave identically. The build is accepted, queued, and never runs.

:::note
The typo matters most, because it is the one you will write. Jenkins has no list
of valid labels — a label is just a word. `dcoker` is as valid a word as `docker`;
the only difference is whether an agent carries it.
:::

### Each `&&` removes agents

| Expression | Agents left |
| --- | --- |
| `linux` | 4 |
| `linux && docker` | 3 |
| `linux && docker && fast` | 2 |
| `linux && docker && fast && gpu` | **0** |

You run out of machines faster than you expect — especially on a Monday when
somebody has taken an agent down for maintenance.

## Finding out why a build is stuck

```bash
$ curl -s -u bhargav:$TOKEN "$JENKINS_URL/queue/api/json?pretty=true" \
    | grep -E '"why"|"name"'
      "why" : "There are no nodes with the label 'linux && dcoker'",
      "name" : "shop-api/main",
```

:::tip
That `why` field is the answer every time. Jenkins knows exactly what it is
waiting for and says so — it just does not shout about it. Hovering the queued
item in the web page shows the same text.
:::

Check which labels actually exist:

```bash
$ curl -s -u bhargav:$TOKEN \
    "$JENKINS_URL/computer/api/json?tree=computer[displayName,assignedLabels[name]]"
```

## Per-stage agents

Most pipelines need one machine. Some need several — a Linux build, a Windows
test, a signing step on a specific box.

```groovy
pipeline {
    agent none

    stages {
        stage('Build on Linux') {
            agent { label 'linux && docker' }
            steps {
                sh 'npm ci && npm run build'
                stash name: 'dist', includes: 'dist/**'
            }
        }

        stage('Test on Windows') {
            agent { label 'windows' }
            steps {
                unstash 'dist'
                bat 'npm test'
            }
        }
    }
}
```

:::note
`agent none` does not mean "no agent ever". It means the pipeline itself does not
hold an executor while it waits. Without it, a pipeline whose stages each pick
their own agent wastes one executor for the whole run — on a small Jenkins, most
of your capacity.
:::

:::warning
Files do not travel between agents. Each `agent` block gets its own workspace on
its own machine, so the `dist/` folder built on Linux simply does not exist on the
Windows agent. Nothing warns you; the next step just cannot find the files.
:::

| For | Use |
| --- | --- |
| Small files between stages | `stash` / `unstash` |
| Anything large, or needed after the build | `archiveArtifacts` |
| Outputs other jobs consume | An artifact repository |

:::warning
Do not `stash` large files. It copies through the controller, putting that traffic
and disk usage on the one machine you least want to load.
:::

## Container agents

```groovy
        stage('Test') {
            agent {
                docker {
                    image 'node:20'
                    args  '-v $HOME/.npm:/root/.npm'
                    reuseNode true
                }
            }
            steps {
                sh 'npm ci && npm test'
            }
        }
```

| Setting | What it does |
| --- | --- |
| `image` | Which image to run in |
| `args` | Extra `docker run` arguments, usually a cache mount |
| `reuseNode true` | Use the **same** agent and workspace as the stage before |
| `label` | Which agents may host the container |

:::warning
Remember `reuseNode true`. Without it the container stage can land on a different
agent with an empty workspace, and your checked-out source is not there.
:::

:::note
A container agent still needs an agent underneath, so those machines still need
labels. A container does not rescue you from an expression that matches nothing.
:::

## The workspace

The workspace is a folder on the agent where your build runs. Something like
`/var/lib/jenkins/workspace/shop-api_main`.

Two things surprise people.

| Property | What it means | What it causes |
| --- | --- | --- |
| **Reused** | The next build of the same job on the same agent gets the same folder, with whatever the last build left in it | Warm caches — and a build that passes because of a file no longer in the repository |
| **Per job and per agent** | The same job on a different agent gets a different, possibly empty folder | "It works on build-2 and fails on build-3" |

:::note
The reuse is deliberate. It is what makes a cached `node_modules` or a warm Maven
repository possible, and it is why a clean build is the exception rather than the
default.
:::

| Step | What it does |
| --- | --- |
| `deleteDir()` | Empty the current workspace |
| `cleanWs()` | The same, with more options |
| `dir('subdir') { }` | Run the steps inside a subfolder |
| `ws('/tmp/other') { }` | Run them somewhere else entirely |

```groovy
        stage('Build') {
            steps {
                deleteDir()                  // start from nothing
                checkout scm
                sh 'npm ci && npm run build'
            }
        }
```

:::warning
Do not use `deleteDir()` by default. It throws away every cache and makes every
build slower. Add it when you have a real contamination problem, or in
`post { cleanup { } }` to free disk **after** the build.
:::

## Real-world scenarios

**"My build has been queued for an hour with no error."**

A label expression matching no agent. Check `/queue/api/json`. Look for a typo
first — it is usually a typo.

**"It worked until we took an agent down."**

Your expression was satisfied by exactly one agent. Three requirements on a
six-agent pool often leaves one machine, and one machine is not redundancy.

**"The build runs on Windows and the `sh` step fails."**

`agent any` picked it. Any pipeline with `sh` steps needs a label.

**"Files from the build stage are missing in the test stage."**

Different agents, different workspaces. Use `stash` and `unstash`.

**"This test passes on one agent and fails on another."**

The workspaces differ — a leftover file, a cached dependency, a different tool
version. Reproduce with `deleteDir()` before the checkout.

**"Our container stage cannot find the source code."**

`reuseNode true` is missing.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming a bad label is an error | The build is accepted and queued forever, with no log | Read the `why` field in `/queue/api/json` |
| A typo in a label | Legal expression, matches nothing, silent queue | Compare against `/computer/api/json` for the labels that exist |
| `agent any` with more than one kind of machine | An `sh` step eventually lands on Windows | Pin the platform with a label |
| Narrowing with `&&` until one agent qualifies | A single point of failure that nothing warns you about | Keep at least two agents able to satisfy every expression |
| Expecting files to follow the build across agents | The next stage cannot find them, with no warning | `stash` / `unstash`, or `archiveArtifacts` |
| `stash` for large files | The copy routes through the controller and loads the one machine you least want to load | `archiveArtifacts`, or an artifact repository |
| Forgetting `reuseNode true` on a container stage | The container lands elsewhere with an empty workspace | Add `reuseNode true` |
| Stage agents without `agent none` | The pipeline holds an executor for the whole run while doing nothing | `agent none` at the top |
| `deleteDir()` everywhere | Every cache is thrown away and every build is slower | Use it only for a real contamination problem, or in `post { cleanup { } }` |

## Practice

A pipeline uses `agent { label 'linux && docker && gpu' }`.

It ran fine for months. One morning every build sits in the queue. Nobody touched
the Jenkinsfile.

What happened?

**An agent went away.**

The expression did not change. What changed is the set of agents that satisfies it.

Check it against the pool above: it matches exactly **one** machine, `gpu-1`,
because `gpu` is the only label a single agent carries.

The moment `gpu-1` goes offline, reboots, loses its Docker daemon, or has a label
edited by mistake, the expression matches nothing — and every build queues
silently.

Confirm from the queue, not the logs. There are no logs — the build never started:

```bash
$ curl -s -u bhargav:$TOKEN "$JENKINS_URL/queue/api/json" | grep '"why"'
```

**Bringing the agent back is not the fix.** It restores service, and leaves you one
machine away from the same outage tomorrow.

Notice you also cannot fix this by relaxing the expression. Drop `docker` and
`linux && gpu` is still the same one machine. `gpu` is the scarce label, and no
rewriting conjures a second graphics card.

The honest answer: this pipeline needs a second GPU agent, or it needs to accept
that GPU builds stop when that machine does.

**The general lesson:** an expression only one machine can satisfy is a single
point of failure, and **nothing in Jenkins will warn you about it**. Not when you
write it. Not when it finally matches nothing.

:::keypoints
- A label is just a word on an agent. Jenkins has no list of valid labels, so a typo is a legal expression.
- An expression that matches nothing is not an error — the build queues silently and waits.
- `/queue/api/json` carries a `why` field that names the reason every time.
- Each `&&` shrinks the pool; an expression only one machine satisfies is a single point of failure.
- Files do not travel between agents. Use `stash`/`unstash` for small ones, `archiveArtifacts` for the rest.
- `agent none` stops the pipeline holding an executor while its stages pick their own.
- A workspace is reused per job and per agent, which is both the warm cache and the "works on build-2" bug.
:::
