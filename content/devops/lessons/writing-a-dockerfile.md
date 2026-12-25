---
title: Writing a Dockerfile — instructions with examples
description: FROM, WORKDIR, COPY, RUN, ENV, EXPOSE, CMD and ENTRYPOINT — what each Dockerfile instruction does, with a real example and the order that matters.
kind: lesson
track: devops
block: C · Docker
order: 16
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A Dockerfile is a list of instructions that build an image. FROM picks the starting image, COPY brings your files in, RUN installs things at build time, and CMD says what to run when a container starts. Each instruction adds a layer, so their order decides how fast rebuilds are.
faq:
  - question: What is the difference between RUN and CMD?
    answer: RUN happens while the image is being built and its result is baked into a layer. CMD happens when a container starts and nothing is saved. Installing packages is RUN; starting your server is CMD.
  - question: What is the difference between CMD and ENTRYPOINT?
    answer: ENTRYPOINT sets the program that always runs and CMD supplies default arguments to it. If you only use CMD, anything you type after the image name replaces it entirely, which is usually what you want for a simple app.
  - question: Why copy package.json before the rest of the code?
    answer: Because Docker caches each layer, and a layer is rebuilt only when its inputs change. Copying the dependency list first means your dependencies are reinstalled only when that file changes, not every time you edit a line of code.
  - question: Does EXPOSE publish a port?
    answer: No. EXPOSE is documentation that records which port the program listens on. You still need -p on docker run, or ports in compose, to make the port reachable from outside the container.
  - question: Should my container run as root?
    answer: No. Containers run as root by default, which means a break-out has root on a mounted volume. Add a USER instruction near the end so the program runs unprivileged.
---

A Dockerfile is a plain text file of instructions. Docker reads it top to
bottom, runs each instruction, and saves the result of each one as a layer.

On this page you will learn how to:

- read every instruction in a working Dockerfile, line by line
- order the `COPY` lines so a one-line edit does not reinstall every dependency
- choose a base image, and when Alpine will cost you an afternoon
- avoid the four faults that ship silently in a green build

Here is a complete, working example first. Everything below explains one line
of it.

```bash
$ cat Dockerfile
FROM node:20-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
EXPOSE 8080
USER node

CMD ["node", "server.js"]
```

```bash
$ docker build -t shop-api:1.0 .
[+] Building 12.4s (11/11) FINISHED
 => [internal] load build definition from Dockerfile              0.0s
 => [internal] load metadata for docker.io/library/node:20-slim   1.1s
 => [1/5] FROM docker.io/library/node:20-slim                     0.0s
 => [internal] load build context                                 0.1s
 => [2/5] WORKDIR /app                                            0.1s
 => [3/5] COPY package.json package-lock.json ./                  0.0s
 => [4/5] RUN npm ci --omit=dev                                   9.8s
 => [5/5] COPY . .                                                0.1s
 => exporting to image                                            1.0s
 => => naming to docker.io/library/shop-api:1.0                    0.0s
```

:::note
Note the numbered steps — `[4/5]` took 9.8 seconds and everything else took
almost none. Remember that; it is the whole reason the `COPY` lines are split
in two.
:::

:::syntax
```bash
FROM <image>:<tag>
WORKDIR /app
COPY <src> <dest>
RUN <command at build time>
CMD ["<program>", "<arg>"]
```

One instruction per layer, top to bottom. `CMD` always in bracket form.
:::

## The instructions at a glance

| Instruction | What it does |
| --- | --- |
| `FROM <image>` | The image to start from. Always the first instruction. |
| `WORKDIR <path>` | Set the working directory for everything after it |
| `COPY <src> <dest>` | Copy files from your project into the image |
| `RUN <command>` | Run a command **at build time** and keep the result |
| `ENV KEY=value` | Set an environment variable inside the image |
| `ARG KEY=value` | A variable available only while building |
| `EXPOSE <port>` | Document which port the program listens on |
| `USER <name>` | Run as this user instead of root |
| `CMD ["prog", "arg"]` | The default command when a container starts |
| `ENTRYPOINT ["prog"]` | The program that always runs, with `CMD` as its arguments |

## FROM — choose the starting image

**What it does.** Every image is built on another one. `FROM` says which.

```bash
FROM node:20-slim
```

| Choice | Size | When to use it |
| --- | --- | --- |
| `node:20` | ~1.1 GB | Rarely — it includes build tools you do not need at runtime |
| `node:20-slim` | ~198 MB | The sensible default |
| `node:20-alpine` | ~135 MB | Smallest, but a different C library — see the warning below |
| `scratch` | 0 B | Completely empty, for a single static binary |

:::warning
Alpine uses musl instead of glibc. Anything with a compiled native dependency
may fail to load — sometimes only at runtime, sometimes only when a particular
feature is used. The 60 MB saving is real, and so is the afternoon you can lose
to it.
:::

:::tip
Pin the tag. `FROM node:latest` builds a different image next month. Pin
`node:20-slim`, or pin the digest for complete reproducibility.
:::

## WORKDIR — set the working directory

**What it does.** Creates the directory if needed and makes it the current
directory for every instruction after it.

```bash
WORKDIR /app
```

Use this rather than `RUN cd /app`, because **each `RUN` is a separate shell**.
A `cd` in one `RUN` is forgotten by the next:

```bash
RUN cd /app              # this shell ends here
RUN npm ci               # runs in / again, not /app
```

:::warning
`WORKDIR` persists; `cd` does not. This is a common first-day bug.
:::

## COPY — bring your files in

**What it does.** Copies files from your project into the image.

```bash
COPY package.json package-lock.json ./
COPY . .
```

The destination `./` is relative to `WORKDIR`, so these land in `/app`.

**Why two separate COPY lines?** This is the single most valuable idea in
Dockerfile writing. Docker caches each layer and reuses it when its inputs are
unchanged. Copying the dependency list first means the slow `npm ci` layer is
reused whenever you edit source code, because its inputs — the two package
files — did not change.

The naive version looks tidier and is far slower:

```bash
COPY . .
RUN npm ci --omit=dev
```

Now any change to any file invalidates the `COPY`, which invalidates the `RUN`,
and you reinstall every dependency to fix one typo. The next lesson measures
exactly what that costs.

:::tip
`COPY` or `ADD`? Use `COPY`. `ADD` also unpacks archives and fetches URLs, which
is surprising behaviour nobody wants by accident.
:::

## RUN — do something at build time

**What it does.** Runs a command while building, and saves the resulting
filesystem as a layer.

```bash
RUN npm ci --omit=dev
```

For system packages, chain the commands into **one** `RUN`:

```bash
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
```

Three reasons that is one instruction rather than three:

| Reason | What goes wrong otherwise |
| --- | --- |
| One layer instead of three | Each `RUN` is a layer, and layers add up |
| `update` must sit in the same layer as `install` | A cached `update` layer pairs with a later `install`, so you install from a stale package index |
| Cleanup only saves space in its own layer | Files deleted in a *later* layer remain in the earlier one, and the image keeps both |

:::warning
An image never gets smaller by deleting something in a later instruction.
:::

## ENV and ARG — variables

**What it does.** `ENV` sets a variable that exists in the running container.
`ARG` sets one available only while building.

```bash
ARG NODE_VERSION=20
FROM node:${NODE_VERSION}-slim

ENV NODE_ENV=production
```

| | `ARG` | `ENV` |
| --- | --- | --- |
| Available while building | Yes | Yes |
| Available in the running container | **No** | Yes |
| Set from the command line | `--build-arg KEY=value` | `-e KEY=value` on `run` |

:::warning
Never put a secret in either. Both are visible in `docker history`, which anyone
with the image can read. Build secrets use `RUN --mount=type=secret`; runtime
secrets come from the environment or a mounted file.
:::

## EXPOSE — document the port

**What it does.** Records which port the program listens on. That is all.

```bash
EXPOSE 8080
```

:::warning
`EXPOSE` publishes nothing. The container is not reachable on 8080 until you run
`docker run -p 8080:8080`. It is documentation for whoever reads the Dockerfile,
plus a hint to tooling: leaving it out breaks nothing, including it tells the
next person which port to map.
:::

## USER — stop running as root

**What it does.** Switches the user for everything after it, including `CMD`.

```bash
USER node
```

:::warning
Containers run as root unless you say otherwise. If a process is compromised it
is root inside the container — and root on any host directory you mounted. Put
`USER` after the instructions that need to install things, and before `CMD`.
:::

Many official images ship a ready-made unprivileged user (`node`, `nginx`). If
yours does not, create one:

```bash
RUN useradd --create-home --shell /bin/bash app
USER app
```

## CMD and ENTRYPOINT — what runs on start

**What it does.** `CMD` is the default command. `ENTRYPOINT` is the command that
always runs.

```bash
CMD ["node", "server.js"]
```

**Use the bracket form.** The two forms behave differently:

| Form | What happens |
| --- | --- |
| `CMD ["node", "server.js"]` | Runs your program directly as process 1 |
| `CMD node server.js` | Runs it via `/bin/sh -c`, so **shell** is process 1 |

That matters for shutdown. In the shell form, `docker stop` sends SIGTERM to
the shell, which does not pass it on — so your program is never asked to stop
and gets killed 10 seconds later. In-flight requests die with it. The bracket
form makes your program process 1, so it receives the signal and can shut down
cleanly.

**How the two combine:**

```bash
ENTRYPOINT ["node", "server.js"]
CMD ["--port", "8080"]
```

```bash
$ docker run shop-api:1.0
# runs: node server.js --port 8080
$ docker run shop-api:1.0 --port 9090
# runs: node server.js --port 9090   (CMD replaced, ENTRYPOINT kept)
```

With `CMD` alone, anything you type replaces it completely:

```bash
$ docker run shop-api:1.0 sh
# runs: sh   -- your server never starts
```

:::tip
That is useful for debugging and a trap in production. Rule of thumb: `CMD`
alone for an ordinary application; `ENTRYPOINT` plus `CMD` when the image wraps
one tool that always runs.
:::

## .dockerignore — keep junk out

**What it does.** Lists what `COPY . .` should skip. Without it you copy
`node_modules`, your `.git` history and your `.env` into the image.

```bash
$ cat .dockerignore
node_modules
.git
.env
*.log
Dockerfile
```

:::note
This makes builds faster and images smaller, and it stops a local `node_modules`
built for your operating system overwriting the one installed inside the image —
a genuinely baffling bug when it happens.
:::

## Why it works — Docker checks your Dockerfile, but not for sense

Docker will happily build an image that works and is wrong in ways it never
mentions: running as root, an unpinned base image, a shell-form `CMD` that
breaks shutdown. Nothing warns you.

So here is the review, written out. The code reads a Dockerfile as text and
applies the rules from this page:

```python
dockerfile = """
FROM node:latest
RUN apt-get update
RUN apt-get install -y curl
COPY . .
RUN npm ci --omit=dev
ENV API_TOKEN=sk_live_4Dt0lF2xQaJ9
EXPOSE 8080
CMD node server.js
"""

# (instruction, argument) for every real line.
steps = []
for line in dockerfile.strip().split("\n"):
    line = line.strip()
    if not line or line.startswith("#"):
        continue
    instruction, _, argument = line.partition(" ")
    steps.append((instruction.upper(), argument.strip()))

names = [instruction for instruction, _ in steps]
problems = []

for position, (instruction, argument) in enumerate(steps):
    if instruction == "FROM" and (":" not in argument or argument.endswith(":latest")):
        problems.append(("FROM is not pinned",
                         "a different image every month -- use node:20-slim"))
    # apt-get install must be in the SAME RUN as apt-get update, not merely
    # after it: separated, a cached update layer pairs with a later install.
    if instruction == "RUN" and "apt-get install" in argument:
        if "apt-get update" not in argument:
            problems.append(("apt-get install is in a different layer from update",
                             "a cached update layer means a stale package index"))
    if instruction == "ENV" and any(
            word in argument.upper() for word in ("TOKEN", "SECRET", "PASSWORD", "KEY")):
        problems.append((f"ENV holds a secret: {argument.split('=')[0]}",
                         "visible to anyone via docker history"))
    if instruction == "CMD" and not argument.startswith("["):
        problems.append(("CMD is in shell form",
                         "sh becomes process 1 and swallows SIGTERM"))

# Order: the dependency list should be copied, and installed, before the
# whole project is copied in.
def first(predicate):
    for position, step in enumerate(steps):
        if predicate(*step):
            return position
    return None

copy_everything = first(lambda i, a: i == "COPY" and a.split()[0] == ".")
install = first(lambda i, a: i == "RUN" and ("npm ci" in a or "pip install" in a))
if copy_everything is not None and install is not None and copy_everything < install:
    problems.append(("COPY . . comes before the install step",
                     "every source edit reinstalls all dependencies"))

if "WORKDIR" not in names:
    problems.append(("no WORKDIR", "files land in / and paths get confusing"))
if "USER" not in names:
    problems.append(("no USER", "the container runs as root"))

print(f"{len(steps)} instructions, {len(problems)} problems\n")
for problem, why in problems:
    print(f"  {problem}")
    print(f"      {why}")
```

```output
8 instructions, 7 problems

  FROM is not pinned
      a different image every month -- use node:20-slim
  apt-get install is in a different layer from update
      a cached update layer means a stale package index
  ENV holds a secret: API_TOKEN
      visible to anyone via docker history
  CMD is in shell form
      sh becomes process 1 and swallows SIGTERM
  COPY . . comes before the install step
      every source edit reinstalls all dependencies
  no WORKDIR
      files land in / and paths get confusing
  no USER
      the container runs as root
```

Eight instructions, and every one of those problems ships silently in a green
build. The corrected version reorders two lines and adds two:

```bash
FROM node:20-slim

WORKDIR /app

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .

ENV NODE_ENV=production
EXPOSE 8080
USER node

CMD ["node", "server.js"]
```

The token is gone — it belongs in `docker run -e` or a mounted secret, not in
the image.

## Real-world scenarios

**"Every build reinstalls all my dependencies, even for a one-line change."**

Your `COPY . .` sits above the install step, so editing any file invalidates the
cache for everything below. Split it:

```bash
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
```

Rebuild after a source edit and you will see `CACHED` on the install line.

**"`docker stop` takes exactly 10 seconds and drops requests."**

That is the shell-form `CMD`. Ten seconds is Docker's grace period before it
gives up and sends SIGKILL, which means your program never received SIGTERM at
all. Change `CMD node server.js` to `CMD ["node", "server.js"]` and it will stop
in milliseconds, having finished what it was doing.

**"The image is 1.1 GB and the app is 4 MB."**

Check three things in order: the base image (`node:20` instead of
`node:20-slim`), a missing `.dockerignore` letting `node_modules` and `.git` in,
and build tools installed with `RUN` and never removed. Two later lessons in
this block deal with this in full.

**"A colleague's build works and mine does not, from the same Dockerfile."**

Almost always `FROM ...:latest`. You pulled on different days. Confirm with
`docker images --digests` on both machines, then pin the tag.

**"I put a password in an ENV and then removed it. Is it gone?"**

No. Every instruction is a layer, and the layer that held the value is still in
the image:

```bash
$ docker history shop-api:1.0 --no-trunc | grep -i token
<missing>  3 hours ago  ENV API_TOKEN=sk_live_4Dt0lF2xQaJ9
```

Treat that secret as public, rotate it, and rebuild without it.

**"Does the order of instructions really matter that much?"**

For correctness, only a little — `FROM` must come first, and `USER` must come
after anything needing privileges. For build speed it matters enormously: put
the things that rarely change at the top and the things that change constantly
at the bottom.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `RUN cd /app` | Each `RUN` is a new shell, so the directory change is forgotten | `WORKDIR /app` |
| `COPY . .` before installing dependencies | Every source edit reinstalls everything | Copy the lock file, install, then `COPY . .` |
| Shell-form `CMD node server.js` | `sh` becomes process 1 and swallows SIGTERM; `docker stop` takes ten seconds and drops requests | `CMD ["node", "server.js"]` |
| A secret in `ENV` or `ARG` | Readable by anyone via `docker history`, even after you remove the line | Rotate it; pass secrets at run time or with `RUN --mount=type=secret` |
| `apt-get update` in its own layer | A cached update layer pairs with a later install, so you install from a stale index | Chain them in one `RUN` |
| Deleting files in a later layer | The bytes stay in the earlier layer and the image keeps both | Delete in the same `RUN` that created them |
| No `.dockerignore` | `.git`, `node_modules` and `.env` all go into the image | List them; it also stops a host `node_modules` overwriting the container's |
| No `USER` | The container runs as root for no reason | `USER node`, after anything that needs privileges |

## Practice

What is wrong with this Dockerfile, and which problem would you notice first?

```bash
FROM python:3.13
COPY . /app
RUN pip install -r /app/requirements.txt
RUN cd /app
CMD python app.py
```

Four faults. `RUN cd /app` does nothing, because the shell ends with the
instruction — `WORKDIR /app` is what was meant. `COPY . /app` before the install
means every code change reinstalls every dependency. The shell-form `CMD` makes
`sh` process 1, so `docker stop` will take ten seconds and kill the app. And
`python:3.13` is around 1 GB when `python:3.13-slim` would do.

The one you notice first is none of those: it is `CMD python app.py` failing
with "can't open file '/app.py'", because without `WORKDIR` you are in `/` and
the file is in `/app`. The slow rebuilds and the broken shutdown you only notice
later, which is exactly why they survive so long in real projects.

:::keypoints
- Each instruction is a layer, and Docker reuses a layer whenever its inputs are unchanged.
- Copy the dependency list and install it **before** `COPY . .`, so source edits keep the slow layer cached.
- Each `RUN` is a fresh shell: `cd` is forgotten, `WORKDIR` persists.
- `apt-get update` must be in the same `RUN` as `install`, and cleanup only saves space in the same layer.
- Bracket-form `CMD` makes your program process 1, so it receives SIGTERM and shuts down cleanly.
- `EXPOSE` publishes nothing, `ARG` and `ENV` are both readable in `docker history`, and without `USER` you run as root.
:::
