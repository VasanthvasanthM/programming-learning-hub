---
title: Docker layers and the build cache — with examples
description: Why one instruction order rebuilds in two seconds and another takes two minutes. How the layer cache works, what busts it, and how to read a build log.
kind: lesson
track: devops
block: C · Docker
order: 17
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Each Dockerfile instruction becomes a layer, and Docker reuses a cached layer when its inputs have not changed. Once one layer is rebuilt, every layer below it is rebuilt too. So put the things that rarely change at the top and your source code at the bottom.
faq:
  - question: What makes Docker rebuild a layer instead of using the cache?
    answer: For RUN, any change to the instruction text. For COPY and ADD, any change to the contents of the files being copied. And for every instruction, any earlier layer having been rebuilt, because the cache is a chain.
  - question: Why does editing one source file reinstall all my dependencies?
    answer: Because COPY . . sits above the install step, so copying the changed file invalidates that layer, and everything below it rebuilds. Copy the dependency list first and install from it, then copy the rest of the code.
  - question: Does a COPY layer depend on file timestamps?
    answer: No, Docker hashes the file contents and permissions, not the modified time. Touching a file without changing it does not bust the cache, which is why a fresh git clone still hits the cache.
  - question: How do I force a rebuild without the cache?
    answer: Use docker build --no-cache. Do that when you suspect a stale layer, such as an apt index or a git clone baked into a RUN, but not routinely, because it throws away the speed the cache exists to give you.
  - question: Why does the build cache miss on my CI runner but not locally?
    answer: Because a fresh runner has no previous layers to reuse. Either persist the cache between runs or pull the last image and build with --cache-from so the earlier layers are available.
---

Every instruction in a Dockerfile produces a layer. Docker reuses a layer when
nothing it depends on has changed, and this is what makes the difference between
a two-second rebuild and a two-minute one.

The rule has only two parts, and the second is the one people miss:

1. A layer is reused when its **inputs are unchanged**.
2. Once one layer is rebuilt, **every layer below it is rebuilt too**.

On this page you will learn how to:

- read `CACHED` in a build log and find exactly where the cache stopped
- know what busts each kind of layer — and what does not
- see why `RUN apt-get update` is reused forever
- keep the cache on a CI runner that starts from nothing

:::syntax
```bash
docker build -t <name> .                       # uses the cache
docker build --no-cache -t <name> .            # reuses nothing
docker build --cache-from <image> -t <name> .  # look in a pulled image
```

The cache is a chain: once one layer rebuilds, everything below it rebuilds too.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `docker build -t <name> .` | Build an image, using the cache |
| `docker build --no-cache -t <name> .` | Build without reusing anything |
| `docker build --progress=plain .` | Show full output rather than a tidy summary |
| `docker history <image>` | List the layers and what each one added |
| `docker system df` | How much disk the build cache is using |
| `docker builder prune` | Delete the build cache |

## Reading a build log

**What it does.** The build log tells you exactly which layers were reused. The
word to look for is `CACHED`.

First build, nothing cached:

```bash
$ docker build -t shop-api:1.0 .
[+] Building 12.4s (11/11) FINISHED
 => [1/5] FROM docker.io/library/node:20-slim                     0.0s
 => [2/5] WORKDIR /app                                            0.1s
 => [3/5] COPY package.json package-lock.json ./                  0.0s
 => [4/5] RUN npm ci --omit=dev                                   9.8s
 => [5/5] COPY . .                                                0.1s
 => exporting to image                                            1.0s
```

Now edit one line of `server.js` and build again:

```bash
$ docker build -t shop-api:1.1 .
[+] Building 1.6s (11/11) FINISHED
 => CACHED [1/5] FROM docker.io/library/node:20-slim               0.0s
 => CACHED [2/5] WORKDIR /app                                      0.0s
 => CACHED [3/5] COPY package.json package-lock.json ./            0.0s
 => CACHED [4/5] RUN npm ci --omit=dev                             0.0s
 => [5/5] COPY . .                                                0.1s
 => exporting to image                                            1.2s
```

:::note
12.4 seconds became 1.6. The expensive `npm ci` was reused because its inputs —
the two package files — did not change. Only the final `COPY` ran.
:::

Now change `package.json` instead:

```bash
$ docker build -t shop-api:1.2 .
[+] Building 11.9s (11/11) FINISHED
 => CACHED [1/5] FROM docker.io/library/node:20-slim               0.0s
 => CACHED [2/5] WORKDIR /app                                      0.0s
 => [3/5] COPY package.json package-lock.json ./                   0.0s
 => [4/5] RUN npm ci --omit=dev                                    9.6s
 => [5/5] COPY . .                                                 0.1s
```

:::warning
The `CACHED` labels stop at step 3. Everything from there down rebuilt —
including step 4, whose own instruction text never changed. That is rule two:
the cache is a chain, not a set of independent entries.
:::

## What busts a layer

| Instruction | Rebuilt when |
| --- | --- |
| `FROM` | The base image changes, or you pull a newer one |
| `COPY` / `ADD` | The **contents** of the copied files change |
| `RUN` | The instruction **text** changes |
| `ENV` / `ARG` | The value changes |
| anything | An earlier layer was rebuilt |

Two of those are worth dwelling on.

:::note
`COPY` hashes contents, not timestamps. Touching a file without editing it does
not bust the cache, which is why a fresh `git clone` on a CI runner still hits
the cache — even though every file has a brand-new modified time.
:::

`RUN` compares the text only. Docker does not know what your command does. So
this line is reused forever, however old the package index becomes:

```bash
RUN apt-get update
```

and so is this, long after the branch has moved on:

```bash
RUN git clone https://github.com/example/tool.git
```

Docker sees an unchanged string and reuses the layer.

:::warning
The cache is not wrong — it is doing exactly what you asked. The instruction is
the thing that was wrong. For anything that fetches from the network, either pin
a version in the command text so the text changes when the version does, or
accept that you will need `--no-cache` occasionally.
:::

## Why it works — the cache is a chain

Here is the cost of getting the order wrong, worked out. Two Dockerfiles, the
same application, and the everyday case of editing one source file:

```python
# Each step: (instruction, seconds to run, what its inputs are)
BAD = [
    ("FROM node:20-slim",            0.0, {"base"}),
    ("WORKDIR /app",                 0.1, set()),
    ("COPY . .",                     0.1, {"source", "package.json"}),
    ("RUN npm ci --omit=dev",        9.8, set()),
]
GOOD = [
    ("FROM node:20-slim",            0.0, {"base"}),
    ("WORKDIR /app",                 0.1, set()),
    ("COPY package.json ./",         0.0, {"package.json"}),
    ("RUN npm ci --omit=dev",        9.8, set()),
    ("COPY . .",                     0.1, {"source"}),
]

def rebuild(steps, changed):
    """Walk the layers. Once one is rebuilt, everything below it is too."""
    seconds, broken, report = 0.0, False, []
    for instruction, cost, inputs in steps:
        if inputs & changed:
            broken = True                 # this layer's own inputs changed
        if broken:
            seconds += cost
            report.append(("REBUILD", instruction, cost))
        else:
            report.append(("CACHED ", instruction, 0.0))
    return seconds, report

changed = {"source"}                      # you edited one line of server.js

for label, steps in [("COPY . . first", BAD), ("package.json first", GOOD)]:
    seconds, report = rebuild(steps, changed)
    print(f"{label}:")
    for state, instruction, cost in report:
        print(f"  {state} {instruction:28} {cost:>5.1f}s")
    print(f"  {'':8} {'total':28} {seconds:>5.1f}s\n")

bad_time, _ = rebuild(BAD, changed)
good_time, _ = rebuild(GOOD, changed)
builds_per_day = 30
wasted = (bad_time - good_time) * builds_per_day

print(f"one source edit costs {bad_time:.1f}s the wrong way "
      f"and {good_time:.1f}s the right way")
print(f"at {builds_per_day} builds a day that is "
      f"{wasted / 60:.0f} minutes wasted daily, "
      f"{wasted * 250 / 3600:.0f} hours a year")
```

```output
COPY . . first:
  CACHED  FROM node:20-slim              0.0s
  CACHED  WORKDIR /app                   0.0s
  REBUILD COPY . .                       0.1s
  REBUILD RUN npm ci --omit=dev          9.8s
           total                          9.9s

package.json first:
  CACHED  FROM node:20-slim              0.0s
  CACHED  WORKDIR /app                   0.0s
  CACHED  COPY package.json ./           0.0s
  CACHED  RUN npm ci --omit=dev          0.0s
  REBUILD COPY . .                       0.1s
           total                          0.1s

one source edit costs 9.9s the wrong way and 0.1s the right way
at 30 builds a day that is 5 minutes wasted daily, 20 hours a year
```

Two lines swapped, and a ten-second wait becomes a tenth of a second. The
annual figure is the one worth showing a sceptical colleague.

:::note
Note what the model does **not** do: it never checks whether `npm ci` itself
changed. It did not. It rebuilt because the layer above it did, and that is the
entire lesson.
:::

## docker history — see the layers

**What it does.** Lists the layers in an image, newest first, with the size each
one added.

```bash
$ docker history shop-api:1.0
IMAGE          CREATED         CREATED BY                                      SIZE
d4e5f6a7b8c9   2 minutes ago   CMD ["node" "server.js"]                        0B
<missing>      2 minutes ago   USER node                                       0B
<missing>      2 minutes ago   EXPOSE map[8080/tcp:{}]                         0B
<missing>      2 minutes ago   ENV NODE_ENV=production                         0B
<missing>      2 minutes ago   COPY . . # buildkit                             1.8MB
<missing>      2 minutes ago   RUN npm ci --omit=dev # buildkit                12.4MB
<missing>      2 minutes ago   COPY package.json package-lock.json ./          2.1kB
<missing>      2 minutes ago   WORKDIR /app                                    0B
<missing>      2 weeks ago     /bin/sh -c #(nop) CMD ["node"]                  0B
<missing>      2 weeks ago     /bin/sh -c #(nop) ADD file:... in /             198MB
```

Three things to read from it:

| In the output | What it means |
| --- | --- |
| `ENV`, `EXPOSE`, `USER`, `CMD`, `WORKDIR` at `0B` | Metadata costs nothing, so there is no space to save by combining them |
| `<missing>` in the IMAGE column | Normal — only the final image gets an ID; intermediate layers are referenced by content |
| `ADD file:... in /` at 198 MB | The base image dominates the 212 MB total, so shrinking has to start there |

`docker history` is also how a secret is found: every instruction's text is
recorded, so an `ENV` or `ARG` that held a token is readable by anyone with the
image.

## Keeping the cache in CI

**The problem.** A CI runner is usually a fresh machine with no previous layers,
so every build is a first build and nothing is ever cached.

```bash
$ docker build -t shop-api:$GIT_SHA .
[+] Building 94.2s (11/11) FINISHED
```

**The fix** is to give the builder somewhere to look. Pull the last image and
tell Docker it may be used as a cache source:

```bash
$ docker pull registry.example.com/shop-api:cache || true
$ docker build \
    --cache-from registry.example.com/shop-api:cache \
    --tag registry.example.com/shop-api:$GIT_SHA \
    --tag registry.example.com/shop-api:cache \
    .
[+] Building 14.8s (11/11) FINISHED
```

:::tip
The `|| true` matters: on the very first run there is no cache image, and the
pull must be allowed to fail without failing the build.
:::

## Real-world scenarios

**"The build takes two minutes for a one-character change."**

Read the log and find where `CACHED` stops. Whatever is at that line is what you
edited, and everything below it is being rebuilt. Almost always the answer is a
`COPY . .` sitting above the dependency install. Move it down.

**"I updated a system package but the container still has the old one."**

```bash
RUN apt-get update
RUN apt-get install -y curl
```

Both lines are unchanged text, so both layers are reused and you keep getting
whatever the index said on the day they were first built. Combine them into one
`RUN`, and when you genuinely need fresh packages, `--no-cache`.

**"The build works locally and fails in CI with a missing dependency."**

Your local build reused a cached layer from before the dependency was removed
from `package.json`; CI built from nothing and got the truth. Reproduce it with
`docker build --no-cache`, which is also the right thing to run before any
release build.

**"`docker system df` says the build cache is 18 GB."**

That is normal after a few months and is safe to delete:

```bash
$ docker builder prune --filter until=168h
Total reclaimed space: 11.3GB
```

The filter keeps anything used in the last week, so your everyday rebuilds stay
fast while the old entries go. Plain `docker builder prune` removes everything
and makes the next build slow.

**"Two developers get different images from the same commit."**

Check `FROM`. If it is not pinned, you each have whatever `latest` meant on the
day you pulled. Pin the tag, and pin the digest if it really must be identical.

**"I need to force just one layer to rebuild, not the whole image."**

Change its instruction text in a way that matters. A conventional trick is a
build argument used in the command:

```bash
ARG CACHE_BUST=0
RUN echo "$CACHE_BUST" && git clone https://github.com/example/tool.git
```

```bash
$ docker build --build-arg CACHE_BUST=$(date +%s) -t tool:latest .
```

The argument changes, so that `RUN`'s text changes, so it and everything below
rebuild while the layers above stay cached.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `COPY . .` above the install step | Every source edit reinstalls every dependency — the most expensive Dockerfile mistake | Copy the lock file, install, then `COPY . .` |
| Expecting `RUN` to notice the world changed | Docker compares the command text, so `apt-get update` and `git clone` are reused forever | Pin a version in the text, or use `--no-cache` deliberately |
| Separate `apt-get update` and `install` | You install from an index cached months ago | Chain them in one `RUN` |
| `--no-cache` by habit | Every build becomes a first build | Use it when you suspect staleness, and before a release build |
| Combining `ENV`, `EXPOSE` and `USER` to save layers | They are `0B`, so nothing is saved and it reads worse | Leave them on separate lines |
| Assuming CI has your cache | A fresh runner has nothing and every build is cold | `docker pull ...:cache \|\| true` then `--cache-from` |

## Practice

Your Dockerfile is below, and the only thing you changed was a line in
`src/handlers.js`. Which steps rebuild, and how long will it take if `npm ci`
takes 30 seconds and `npm run build` takes 20?

```bash
FROM node:20-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
CMD ["node", "dist/server.js"]
```

`FROM`, `WORKDIR`, the first `COPY` and `npm ci` are all cached, because none of
their inputs changed. `COPY . .` rebuilds because a copied file changed, and
`npm run build` rebuilds because the layer above it did — so about **20
seconds**, not 50.

That is the correct order and there is nothing to fix. The thing to notice is
*why* `npm run build` reruns: not because you changed it, but because it sits
below something that changed. Which is also the reason you cannot cache your way
out of a slow build step that depends on your source — only out of ones that do
not.

:::keypoints
- A layer is reused when its inputs are unchanged, and **everything below a rebuilt layer rebuilds too**.
- `COPY` hashes file contents, not timestamps — which is why a fresh `git clone` on CI still hits the cache.
- `RUN` compares only the instruction text, so `apt-get update` and `git clone` are reused forever.
- `ENV`, `EXPOSE`, `USER`, `WORKDIR` and `CMD` are all `0B`; there is nothing to save by combining them.
- The base image usually dominates the size, so that is where shrinking has to start.
- A fresh CI runner has no cache. Pull a cache image and pass `--cache-from`, with `|| true` on the first run.
:::
