---
title: Shrinking a Docker image — techniques with examples
description: Six things that make an image smaller, measured one at a time — base image, dockerignore, layer hygiene, dev dependencies, multi-stage and distroless.
kind: lesson
track: devops
block: C · Docker
order: 22
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Start with the base image, because it is usually most of the size. Then add a .dockerignore, clean up inside the same RUN that created the files, drop dev dependencies, and use a multi-stage build. Measure with docker history, which shows what each layer added.
faq:
  - question: What is the single biggest win?
    answer: The base image. Moving from node:20 to node:20-slim removes about 900 MB before you change anything else, and most applications do not need anything the full image adds.
  - question: Why does my image not shrink when I delete files?
    answer: Because deleting in a later layer leaves the bytes in the earlier one, and an image contains every layer. Delete in the same RUN that created the files, or discard the whole stage with a multi-stage build.
  - question: Should I use Alpine?
    answer: Only if you have tested it. Alpine uses musl rather than glibc, so native modules can fail to load, sometimes only at runtime. The slim variants give most of the saving with none of that risk.
  - question: Does squashing layers help?
    answer: Rarely, and it costs you the layer cache and layer sharing between images. Fix what put the bytes there instead; a squashed image with a 1 GB base image is still 1 GB.
  - question: How do I see what is taking up the space?
    answer: docker history shows the size each layer added, newest first. Sort by that column and the culprit is usually obvious within a few seconds.
---

A smaller image is pulled faster on every deployment, by every replica, on every
node — and it carries less software that could be vulnerable. The techniques are
few and they stack.

This page applies six of them to the same application, measuring each.

On this page you will learn how to:

- find where the size actually is, before changing anything
- apply six techniques in the order that pays, biggest first
- avoid the Alpine trap and the squash trap
- recognise the point at which to stop optimising

:::syntax
```bash
docker history <image> --format "table {{.Size}}\t{{.CreatedBy}}"
```

Every size investigation starts here. Read the largest number first.
:::

## The techniques at a glance

| Technique | Typical saving |
| --- | --- |
| Pick a slim base image | **Largest** — often 900 MB or more |
| Add a `.dockerignore` | 10–200 MB, and faster builds |
| Clean up in the same `RUN` | 20–150 MB |
| Install production dependencies only | 50–300 MB |
| Multi-stage build | Everything the build needed |
| Distroless or `scratch` final stage | A further 100–200 MB |

## Measure first — docker history

**What it does.** Shows what each layer added, newest first. This is where every
size investigation starts.

```bash
$ docker images shop-api:1.0
REPOSITORY   TAG   IMAGE ID       CREATED         SIZE
shop-api     1.0   a7b8c9d0e1f2   2 minutes ago   1.42GB
$ docker history shop-api:1.0 --format "table {{.Size}}\t{{.CreatedBy}}" | head -8
SIZE      CREATED BY
0B        CMD ["node" "server.js"]
1.8MB     RUN npm run build # buildkit
14MB      COPY . . # buildkit
286MB     RUN npm ci # buildkit
2.1kB     COPY package.json package-lock.json ./ # buildkit
0B        WORKDIR /app
1.12GB    ADD file:... in /
```

:::note
The bottom line is the base image at 1.12 GB — 79% of the total before you wrote
a single instruction. That tells you where to start, and it is the answer
surprisingly often.
:::

## 1. The base image

**What it does.** Changing one word removes most of the size.

```bash
$ docker images | grep node
node   20          1.12GB
node   20-slim     198MB
node   20-alpine   135MB
```

| Variant | Size | What you give up |
| --- | --- | --- |
| `node:20` | 1.12 GB | Nothing — it has build tools you do not need |
| `node:20-slim` | 198 MB | Compilers, git, curl. Add back what you need. |
| `node:20-alpine` | 135 MB | glibc — see the warning |

Changing the one line:

```bash
FROM node:20-slim
```

```bash
$ docker images shop-api
REPOSITORY   TAG    SIZE
shop-api     slim   508MB
shop-api     1.0    1.42GB
```

:::warning
The extra 60 MB Alpine saves is real, and so is the risk: Alpine uses musl
instead of glibc, so native modules may fail to load — sometimes only at
runtime, sometimes only when one feature is used. For a Node or Python
application with compiled dependencies, `-slim` is the better trade. Use Alpine
when you have tested it, not by default.
:::

## 2. .dockerignore

**What it does.** Stops `COPY . .` copying things you never wanted in the image.

```bash
$ du -sh node_modules .git
312M    node_modules
48M     .git
$ cat .dockerignore
node_modules
.git
.env
*.log
coverage
dist
Dockerfile
compose.yaml
```

:::warning
Without this, `COPY . .` copies a `node_modules` built for **your** operating
system over the one installed inside the image, plus your whole git history.
That is both a size problem and the source of some genuinely baffling runtime
errors.
:::

```bash
$ docker build -t shop-api:ignored .
$ docker images shop-api:ignored --format "{{.Size}}"
214MB
```

It also makes builds faster, because the build context — everything Docker
uploads to the daemon before building — shrinks:

```bash
$ docker build -t shop-api:1.0 .
 => [internal] load build context                    8.4s
 => => transferring context: 361.82MB                8.3s
$ docker build -t shop-api:ignored .
 => [internal] load build context                    0.2s
 => => transferring context: 1.94MB                  0.1s
```

## 3. Clean up in the same RUN

**What it does.** Package managers leave caches behind. Removing them only helps
if it happens in the instruction that created them.

```bash
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
```

Three details in that one instruction:

| Detail | Why it is there |
| --- | --- |
| `--no-install-recommends` | Skips merely suggested packages, which on a slim base often outweigh the ones you asked for |
| `rm -rf /var/lib/apt/lists/*` | Removes the downloaded package index |
| All of it in one `RUN` | The deletion lands in the same layer; split across two it saves nothing at all |

The equivalents elsewhere:

```bash
RUN npm ci --omit=dev && npm cache clean --force
RUN pip install --no-cache-dir -r requirements.txt
RUN apk add --no-cache curl
```

:::tip
`--no-cache-dir` and `--no-cache` avoid writing the cache in the first place,
which is better than writing and deleting it.
:::

## 4. Production dependencies only

**What it does.** Your test framework and type checker do not need to be in the
image.

```bash
$ du -sh node_modules
312M    node_modules
$ npm ci --omit=dev && du -sh node_modules
14M     node_modules
```

312 MB to 14 MB. The same idea applies in other ecosystems: a separate
`requirements.txt` from `requirements-dev.txt`, or installing without the
development group.

## 5. Multi-stage

Covered in full in the previous lesson. The short version: build in a stage with
the tools, copy only the artefact into a clean final stage, and everything else
is discarded.

```bash
FROM node:20 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]
```

## 6. Distroless, for a compiled binary

**What it does.** Ships your binary with no shell, no package manager and no
userland at all.

```bash
FROM golang:1.23 AS build
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -o /bin/api ./cmd/api

FROM gcr.io/distroless/static-debian12
COPY --from=build /bin/api /bin/api
USER nonroot:nonroot
ENTRYPOINT ["/bin/api"]
```

```bash
$ docker images api
REPOSITORY   TAG          SIZE
api          distroless   14.2MB
api          slim         212MB
```

:::note
The security argument is as strong as the size one: an attacker who reaches
execution inside a distroless container has no shell, no `curl` and no package
manager to work with. The cost is that *you* have none of those either — so keep
a debug stage you build only when needed.
:::

## Why it works — each technique removes a different thing

They stack because they address different causes. Here is each applied in turn
to the same application:

```python
# Size in MB of each contributor. The labels are neutral, because each
# technique changes the SIZE of a contributor rather than removing a row.
# This starts from the worst case -- no .dockerignore at all -- so it is
# larger than the 1.42 GB measured earlier, which already had one.
start = {
    "base image":          1120.0,
    "dependencies":         286.0,   # including dev dependencies
    "copied project files": 374.0,   # node_modules and .git came along
    "apt package lists":     38.0,
    "build output":           1.8,
}

steps = [
    ("starting point",                   {}),
    ("base image -> node:20-slim",       {"base image": 198.0}),
    ("add a .dockerignore",              {"copied project files": 14.0}),
    ("rm apt lists in the same RUN",     {"apt package lists": 0.0}),
    ("npm ci --omit=dev",                {"dependencies": 14.0}),
    ("multi-stage: discard build stage", {"copied project files": 0.0}),
]

current, previous_total = dict(start), None
print(f"{'after':38} {'size':>9} {'saved':>9}")
print("-" * 60)
for label, changes in steps:
    current.update(changes)
    total = sum(current.values())
    saved = "" if previous_total is None else f"{previous_total - total:>7.0f}MB"
    print(f"{label:38} {total:>7.0f}MB {saved:>9}")
    previous_total = total

final = sum(current.values())
print("-" * 60)
print(f"{'total reduction':38} {sum(start.values()) - final:>7.0f}MB "
      f"({1 - final / sum(start.values()):.0%})")
print()

# What remains, so you know when to stop.
print("what is left in the final image:")
for name, size in sorted(current.items(), key=lambda kv: -kv[1]):
    if size:
        print(f"  {name:34} {size:>6.1f} MB  ({size / final:.0%})")
print()
print("The base image is the largest item again, which is the signal to")
print("stop: further savings mean distroless, and only if the app suits it.")
```

```output
after                                       size     saved
------------------------------------------------------------
starting point                            1820MB
base image -> node:20-slim                 898MB     922MB
add a .dockerignore                        538MB     360MB
rm apt lists in the same RUN               500MB      38MB
npm ci --omit=dev                          228MB     272MB
multi-stage: discard build stage           214MB      14MB
------------------------------------------------------------
total reduction                           1606MB (88%)

what is left in the final image:
  base image                          198.0 MB  (93%)
  dependencies                         14.0 MB  (7%)
  build output                          1.8 MB  (1%)

The base image is the largest item again, which is the signal to
stop: further savings mean distroless, and only if the app suits it.
```

Note the shape of that table. The first step does most of the work, each later
one does less, and at the end the base image is once again the biggest single
item — which is the point at which to stop optimising unless the application can
move to distroless.

The starting figure is larger than the 1.42 GB measured by `docker history`
earlier on this page, and deliberately so: that build already had a
`.dockerignore`, so its `COPY . .` was 14 MB rather than 374 MB. The model above
starts from the genuine worst case, which is what a project looks like before
anyone has thought about any of this.

:::tip
Knowing when to stop matters. An image under about 250 MB is pulled in a few
seconds and cached on every node afterwards. Going from 214 MB to 180 MB by
fighting with Alpine is usually not worth the compatibility risk.
:::

## Real-world scenarios

**"Where do I even start?"**

`docker history <image> --format "table {{.Size}}\t{{.CreatedBy}}"`. Read the
largest number. It is the base image about four times in five.

**"The build context takes 30 seconds to transfer."**

No `.dockerignore`, so Docker is uploading `node_modules` and `.git` before the
build even begins. Adding one file usually takes that to under a second.

**"We use Alpine and a native module crashes in production only."**

The musl and glibc difference. It is usually a prebuilt binary that silently
fell back to compiling, or failed to load a shared library. Move to `-slim` and
see whether the problem disappears; that is a five-minute test that saves a long
investigation.

**"Can I just squash the layers?"**

You can, and you lose layer caching and layer sharing between images — so
rebuilds get slower and your registry stores more, not less. It also does nothing
about a large base image, which is usually the real problem. Fix the cause.

**"Our registry transfer bill is large."**

Count the pulls, not the images. A 1.4 GB image pulled by 20 replicas on every
deploy, ten deploys a day, is around 280 GB of transfer daily; at 214 MB it is
about 43 GB. That arithmetic is usually more persuasive than any argument about
tidiness.

**"I need a shell in a distroless image to debug."**

Keep a sibling stage:

```bash
FROM gcr.io/distroless/static-debian12:debug AS debug
COPY --from=build /bin/api /bin/api
```

Build it with `--target debug` when you need it. The `:debug` tag includes
BusyBox, so you get a shell without changing what you deploy.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Optimising layers before the base image | Effort spent saving three layers while sitting on 1.1 GB | Read `docker history` and fix the biggest number first |
| Deleting files in a later layer | The image does not shrink at all | Delete in the same `RUN`, or use a second stage |
| Cleanup in its own instruction | `rm -rf /var/lib/apt/lists/*` saves nothing from a separate `RUN` | Chain it onto the install |
| No `.dockerignore` | Slow builds, a bigger image, and a `node_modules` built for the wrong platform | Ignore `node_modules`, `.git`, `.env`, `dist` |
| Choosing Alpine by default | A native module fails in production only | Test it; `-slim` gives most of the benefit with none of the musl risk |
| Squashing instead of fixing | You trade layer caching and sharing for a saving you could get properly | Fix the cause — usually the base image |

## Practice

An image is 980 MB. `docker history` shows this. Which two changes would you
make first, and roughly what size would you expect?

```text
SIZE      CREATED BY
0B        CMD ["python" "app.py"]
2.1MB     COPY . . # buildkit
198MB     RUN pip install -r requirements.txt # buildkit
41MB      RUN apt-get update && apt-get install -y build-essential
738MB     ADD file:... in /
```

The base image is 738 MB, so **switch to `python:3.13-slim`** (about 125 MB)
first — that alone removes roughly 610 MB. Second, `build-essential` is a
compiler toolchain needed only while installing packages, so move the install
into a **build stage** and copy the installed packages into a clean final stage,
removing another 41 MB and whatever `pip` cached.

That gives roughly 125 MB base plus about 198 MB of packages plus 2 MB of
source, so around **325 MB** — from 980 MB with two changes and no application
edits. Adding `--no-cache-dir` to the `pip install` would trim more, and at that
point the packages themselves are the largest item, which is the signal to stop.

:::keypoints
- Measure first. Four times in five the base image is the largest single item.
- The techniques stack because each removes a different thing — base, context, caches, dev dependencies, build tools.
- A cleanup only saves space inside the `RUN` that created the files.
- `--no-cache-dir` and `--no-cache` avoid writing a cache at all, which beats writing and deleting one.
- Choose `-slim` over Alpine unless you have tested it: musl and glibc differ, and native modules can fail only at runtime.
- Under about 250 MB an image pulls in seconds. Fighting for another 30 MB is rarely worth the compatibility risk.
:::
