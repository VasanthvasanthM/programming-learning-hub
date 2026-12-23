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

Every build runs somewhere. `agent` is how you say where, and labels are how
Jenkins decides which machine qualifies.

Get this wrong in one direction and your build runs on a machine without the tools
it needs. Get it wrong in the other direction and your build waits in the queue
forever, with no error message at all. The second one is the reason this page
exists.

## The forms of `agent`

| Form | Where the build runs |
| --- | --- |
| `agent any` | Any agent with a free executor |
| `agent { label 'linux' }` | Any agent carrying the `linux` label |
| `agent none` | Nowhere — each stage must pick its own |
| `agent { docker { image 'node:20' } }` | In a container, on any agent that can run one |
| `agent { dockerfile true }` | In a container built from your repository's Dockerfile |

## Labels, and the expressions that select them

A label is just a word you attach to an agent in its configuration. An agent can
carry as many as you like:

```text
build-1    linux  docker  fast
build-2    linux  docker  fast
build-3    linux  slow
mac-1      macos  fast
win-1      windows  fast
gpu-1      linux  docker  gpu  slow
```

A label expression is boolean algebra over those words:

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

**Read that expression as a requirement list**, because that is what it is: this
build needs Linux, needs Docker, and must not land on the slow machine.

## Why it works — and why it hangs

Here is the part that trips everyone. Jenkins does not check whether your label
expression *can* be satisfied. It evaluates the expression against each agent, and
if none match, it puts the build in the queue and waits — on the entirely
reasonable assumption that a suitable agent might connect later.

So a typo in a label produces no error. It produces silence.

Let's evaluate real expressions against that agent pool:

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

**Three of those eight expressions match nothing.** Two are genuine
impossibilities — there is no fast GPU machine and no Windows agent with Docker —
and one is a plain typo, `dcoker`. All three behave identically: the build is
accepted, queued, and never runs.

**The typo is the important one**, because it is the one you will actually write.
Jenkins has no list of valid labels to check against; a label is just a word, and
`dcoker` is as valid a word as `docker`. The only thing that distinguishes them is
whether an agent happens to carry it.

**The narrowing at the end is worth internalising too.** `linux` matches four
agents, `linux && docker` matches three, adding `fast` drops it to two, and one
more requirement takes it to zero. Each `&&` is a filter, and you can run out of
machines faster than you expect — especially on a Monday when somebody has taken
an agent offline for maintenance.

### Finding out what a stuck build is waiting for

```bash
$ curl -s -u bhargav:$TOKEN "$JENKINS_URL/queue/api/json?pretty=true" \
    | grep -E '"why"|"name"'
      "why" : "There are no nodes with the label 'linux && dcoker'",
      "name" : "shop-api/main",
```

**That message is the answer every time.** Jenkins knows exactly why the build is
waiting and says so — in the queue tooltip in the web interface, and in
`/queue/api/json` from the command line. It just does not shout about it.

Check your labels before you guess:

```bash
$ curl -s -u bhargav:$TOKEN \
    "$JENKINS_URL/computer/api/json?tree=computer[displayName,assignedLabels[name]]"
```

## Per-stage agents

Most pipelines need one machine. Some need several — a Linux build, a Windows
build, a signing step on a specific box. That is what `agent none` is for:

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

**`agent none` is not "no agent ever".** It means the pipeline itself does not
claim an executor while it waits. Without it, a pipeline whose stages each pick
their own agent would hold a pipeline-level executor idle for the entire run — one
wasted slot per build, which on a small Jenkins is most of your capacity.

**`stash` and `unstash` are how files cross machines.** This is the other half of
the surprise: each `agent` block gets its own workspace on its own machine, so
`dist/` built on Linux simply does not exist on the Windows agent. Nothing warns
you; the next step just cannot find the files.

| For | Use |
| --- | --- |
| Small files between stages, same build | `stash` / `unstash` |
| Anything large, or needed after the build | `archiveArtifacts` |
| Build outputs other jobs consume | An artifact repository or registry |

**`stash` is not for large files.** It copies through the controller, so stashing
a few hundred megabytes puts that traffic and that disk usage on the one machine
you least want to load.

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
| `image` | Which image to run the steps in |
| `args` | Extra `docker run` arguments, usually a cache mount |
| `reuseNode true` | Run the container on the **same** agent and workspace as the stage before |
| `label` | Restrict which agents may host the container |

**`reuseNode true` is the one to remember.** Without it, the container stage can
land on a different agent with a fresh workspace, and your checked-out source is
not there. With it, the container mounts the existing workspace and the build
continues where it left off.

**A container agent still needs an agent underneath it.** `agent { docker { ... } }`
means "on some machine that can run containers" — so those machines still need a
label, and the container does not rescue you from a label expression that matches
nothing.

## The workspace

The workspace is a directory on the agent where your build runs — something like
`/var/lib/jenkins/workspace/shop-api_main`. Two things about it surprise people:

**It is reused.** The next build of the same job on the same agent gets the same
directory, with whatever the last build left in it. That is deliberate — it makes
incremental builds and warm caches possible — but it means a build can pass
because of a file that is no longer in the repository.

**It is per job and per agent.** The same job on a different agent has a
different, possibly empty workspace. This is why "it works on build-2 and fails on
build-3" happens.

| Step | What it does |
| --- | --- |
| `deleteDir()` | Empty the current workspace |
| `cleanWs()` | The same, from the Workspace Cleanup plugin, with options |
| `dir('subdir') { }` | Run the enclosed steps in a subdirectory |
| `ws('/tmp/other') { }` | Run them in a completely different directory |

```groovy
        stage('Build') {
            steps {
                deleteDir()                  // start from nothing
                checkout scm
                sh 'npm ci && npm run build'
            }
        }
```

**Do not reach for `deleteDir()` by default.** It throws away every cache and
makes each build slower. Add it when you have an actual contamination problem, or
in `post { cleanup { } }` to free disk after the build rather than before it.

## Real-world scenarios

**"My build has been queued for an hour and there is no error."**

A label expression matching no agent. Check `/queue/api/json` or hover the queued
item — Jenkins names the exact label it cannot satisfy. Then check the typo first;
it is usually a typo.

**"It worked until we took an agent down for maintenance."**

Your expression was satisfied by exactly one agent. The narrowing measured above
is why: three requirements on a six-agent pool often leaves one machine, and one
machine is not redundancy.

**"The build runs on Windows and the `sh` step fails."**

`agent any` picked it. Every pipeline with `sh` steps needs a label expression
that can only match machines with a shell.

**"Files from the build stage are missing in the test stage."**

Different `agent` blocks, different workspaces, possibly different machines. Use
`stash` and `unstash`, or give both stages the same agent.

**"This test passes on one agent and fails on another."**

The workspaces differ. One has a leftover file, a cached dependency, or a
different tool version. Reproduce it with `deleteDir()` before the checkout — if it
then fails everywhere, the build was depending on leftovers.

**"Our container stage cannot find the source code."**

`reuseNode true` is missing, so the container ran on a different agent with a
fresh workspace. Add it, and the container mounts the workspace that already has
your checkout.

## Common mistakes

**Assuming a bad label is an error.** It is a queue entry, forever.

**`agent any` with more than one kind of machine.** It will pick wrong eventually.

**Narrowing with `&&` until one agent qualifies.** That is a single point of
failure wearing a label expression.

**Expecting files to follow the build across agents.** They do not — `stash` them.

**`stash` for large artifacts.** It routes through the controller.

**Forgetting `reuseNode true` on a container stage.** Fresh workspace, missing
source.

**`deleteDir()` everywhere.** It makes every build slower to fix a problem you
probably do not have.

## Practice

A pipeline uses `agent { label 'linux && docker && gpu' }`. It ran fine for
months, then one morning every build sits in the queue. Nobody changed the
Jenkinsfile. What happened, and how do you confirm it in one command?

**An agent went away.** The Jenkinsfile did not change, so the expression did not
change — what changed is the set of agents that satisfies it. Check that
expression against the pool above and you will find it matches exactly one
machine, `gpu-1`, because `gpu` is the only label in that pool that a single
agent carries. The moment `gpu-1` goes offline, reboots, loses its Docker daemon,
or has a label edited by mistake, the expression matches nothing and every build
queues silently.

**Confirm it from the queue, not the logs**, because there are no logs — the build
never started:

```bash
$ curl -s -u bhargav:$TOKEN "$JENKINS_URL/queue/api/json" | grep '"why"'
```

Jenkins will say it has no nodes with that label.

**The real fix is not to bring the agent back.** That restores service, but the
pipeline is still one machine away from the same outage tomorrow.

And notice that here you cannot fix it by relaxing the expression. Dropping
`docker` still leaves `linux && gpu`, which is the same one machine — `gpu` is the
scarce label, and no amount of rewriting conjures a second graphics card. That is
the honest answer to give: this pipeline needs a second GPU agent, or it needs to
accept that GPU builds stop when that machine does.

The general lesson is worth more than the specific fix. **A label expression that
only one machine can satisfy is a single point of failure, and no part of Jenkins
will warn you about it** — not when you write it, not when it is one agent away
from unsatisfiable, and not when it finally matches nothing. Checking how many
agents each of your expressions matches, the way the model above does, is a
five-minute exercise that finds these before they find you.
