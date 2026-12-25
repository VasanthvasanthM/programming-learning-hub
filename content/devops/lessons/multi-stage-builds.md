---
title: Docker multi-stage builds — with examples
description: Build in one image and ship from another, so compilers and dev dependencies never reach production. COPY --from, build targets and real examples.
kind: lesson
track: devops
block: C · Docker
order: 21
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A multi-stage build uses several FROM instructions in one Dockerfile. You compile in a stage that has the build tools, then copy only the finished artefact into a clean final stage. Everything in the earlier stages is discarded, so the shipped image contains no compilers and no dev dependencies.
faq:
  - question: Why not just delete the build tools in a later RUN?
    answer: Because deleting files in a later layer does not remove them from the earlier one. The image keeps both layers, so it stays just as large. A multi-stage build discards the whole stage instead, which genuinely removes it.
  - question: What does COPY --from do?
    answer: It copies files from an earlier stage instead of from your project folder. COPY --from=build /app/dist ./dist takes the built output from the stage named build, leaving everything else in that stage behind.
  - question: How do I name a stage?
    answer: Write FROM node:20-slim AS build. The name is then usable in COPY --from=build and in docker build --target build, and it makes the file far easier to read than numeric stage indexes.
  - question: Can I stop at an earlier stage?
    answer: Yes, with docker build --target build. That is how one Dockerfile serves both development and production, and how you get a shell inside the build stage when something fails.
  - question: Does a multi-stage build take longer?
    answer: The first build is about the same, because the same work happens. Later builds are often faster, since Docker can skip stages whose inputs have not changed and build independent stages in parallel.
---

A build needs compilers, headers and dev dependencies. A running application
needs none of them. A multi-stage build is how you use the first set without
shipping it.

The mechanism is one Dockerfile with **several `FROM` instructions**. Only the
last one becomes your image; the rest are scaffolding.

On this page you will learn how to:

- see why `rm -rf` in a later layer saves nothing at all
- split a Dockerfile into a build stage and a ship stage
- stop at one stage with `--target`, for development and for debugging
- avoid the two traps: a fat final `FROM`, and copying too much across

:::syntax
```bash
FROM <image> AS build
...
FROM <smaller image>
COPY --from=build <src> <dest>
```

Several `FROM` instructions, one image: only the last stage is kept.
:::

## The instructions at a glance

| Instruction | What it does |
| --- | --- |
| `FROM <image> AS <name>` | Start a new stage and give it a name |
| `COPY --from=<name> <src> <dest>` | Copy files out of an earlier stage |
| `COPY --from=<image> <src> <dest>` | Copy straight out of a published image |
| `docker build --target <name>` | Stop after that stage |

## The problem, in one build

Here is a single-stage Dockerfile for a TypeScript application.

```bash
FROM node:20
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
CMD ["node", "dist/server.js"]
```

```bash
$ docker build -t shop-api:single .
$ docker images shop-api:single
REPOSITORY   TAG      IMAGE ID       CREATED          SIZE
shop-api     single   a7b8c9d0e1f2   30 seconds ago   1.42GB
```

:::warning
1.42 GB to run a few hundred kilobytes of JavaScript. Inside it are the full
Node image, every dev dependency including TypeScript and the test framework,
the complete source tree, and the build output.
:::

The obvious fix does not work:

```bash
RUN npm run build && npm prune --omit=dev && rm -rf src
```

```bash
$ docker images shop-api:pruned
REPOSITORY   TAG      IMAGE ID       CREATED         SIZE
shop-api     pruned   b8c9d0e1f2a3   20 seconds ago  1.42GB
```

:::warning
Exactly the same size. The files were added by an earlier layer and deleted by a
later one, and an image contains every layer. Deleting in a later instruction
hides files from the running container without removing a single byte from the
image — which is what makes multi-stage builds necessary rather than merely
tidy.
:::

## The multi-stage version

Two stages: one that builds, one that ships.

```bash
# ---- stage 1: build ----
FROM node:20 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- stage 2: the image you actually ship ----
FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist

USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

```bash
$ docker build -t shop-api:multi .
$ docker images shop-api
REPOSITORY   TAG      IMAGE ID       CREATED          SIZE
shop-api     multi    c9d0e1f2a3b4   15 seconds ago   214MB
shop-api     single   a7b8c9d0e1f2   4 minutes ago    1.42GB
```

1.42 GB to 214 MB, with no change to the application. The `build` stage still
exists during the build and is thrown away afterwards; only what
`COPY --from=build` pulled out survives.

Three things make that work:

- **`AS build`** names the first stage so the second can refer to it.
- **`FROM node:20-slim`** starts the final stage from a smaller base, because it
  no longer needs a compiler.
- **`COPY --from=build /app/dist ./dist`** takes the compiled output and nothing
  else — not `src`, not `node_modules`, not the test suite.

## A compiled language makes the point harder

With Go the final image needs no runtime at all:

```bash
FROM golang:1.23 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /bin/shop-api ./cmd/api

FROM gcr.io/distroless/static-debian12
COPY --from=build /bin/shop-api /bin/shop-api
USER nonroot:nonroot
ENTRYPOINT ["/bin/shop-api"]
```

```bash
$ docker images shop-api
REPOSITORY   TAG   IMAGE ID       CREATED         SIZE
shop-api     go    d0e1f2a3b4c5   10 seconds ago  14.2MB
```

14.2 MB, down from a `golang:1.23` base of about 840 MB. The final image has no
shell, no package manager and no compiler — which also means an attacker who
gets in has no tools to use.

:::warning
`CGO_ENABLED=0` is load-bearing here. Without it the binary links against the
system C library, which `distroless/static` does not have, and the container
fails at startup with "no such file or directory" — an error that is confusing
precisely because the file obviously exists.
:::

## --target — stop at a stage

**What it does.** Builds only up to the named stage. One Dockerfile then serves
development and production.

```bash
FROM node:20 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

FROM build AS development
CMD ["npm", "run", "dev"]

FROM build AS compile
RUN npm run build

FROM node:20-slim AS production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=compile /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]
```

```bash
$ docker build --target development -t shop-api:dev .
$ docker build -t shop-api:prod .
$ docker images shop-api
REPOSITORY   TAG    IMAGE ID       CREATED          SIZE
shop-api     prod   e1f2a3b4c5d6   20 seconds ago   214MB
shop-api     dev    f2a3b4c5d6e7   50 seconds ago   1.38GB
```

The development image keeps the dev dependencies on purpose; production does
not. Note `FROM build AS development` — a stage can start from another stage,
which is how both share the installed dependencies without repeating the work.

:::tip
`--target` is also the debugging tool. When a build fails in a later stage, stop
at the earlier one and look around.
:::

```bash
$ docker build --target build -t debug .
$ docker run --rm -it debug sh
# ls /app/dist
ls: cannot access '/app/dist': No such file or directory
```

That immediately tells you the build step produced nothing, rather than the
`COPY --from` being wrong.

## COPY --from an image

**What it does.** `--from` also accepts a published image, which is a neat way
to get one tool without installing it.

```bash
FROM node:20-slim
COPY --from=ghcr.io/astral-sh/uv:0.5.11 /uv /usr/local/bin/uv
```

:::tip
No `apt-get`, no download step in a `RUN`, no cache to go stale — just a file
copied out of someone else's image at a pinned version.
:::

## Why it works — a layer is never unwritten

The rule that explains both the failure and the fix: **an image is the sum of
its layers, and nothing removes bytes from a layer that has already been
written.**

Here is the arithmetic for all three approaches:

```python
# What each instruction adds, in MB.
single_stage = [
    ("FROM node:20",              1120),
    ("COPY package files",           0.1),
    ("RUN npm ci",                 286),    # includes dev dependencies
    ("COPY . .",                    14),    # source, tests, fixtures
    ("RUN npm run build",            1.8),  # the output we actually want
]

# The "just delete it afterwards" attempt adds a layer, it does not remove one.
pruned = single_stage + [
    ("RUN npm prune && rm -rf src", 0.2),   # a layer recording deletions
]

# Multi-stage: the build stage is discarded entirely.
build_stage = [
    ("FROM node:20",              1120),
    ("RUN npm ci",                 286),
    ("COPY . .",                    14),
    ("RUN npm run build",            1.8),
]
final_stage = [
    ("FROM node:20-slim",          198),
    ("RUN npm ci --omit=dev",       14),    # production dependencies only
    ("COPY --from=build dist",       1.8),
]

def total(layers):
    return sum(size for _, size in layers)

print(f"single stage              {total(single_stage):>8.1f} MB")
print(f"single stage + cleanup    {total(pruned):>8.1f} MB"
      f"   <- the cleanup layer ADDED {total(pruned) - total(single_stage):.1f} MB")
print(f"multi-stage, final image  {total(final_stage):>8.1f} MB")
print()
print(f"discarded with the build stage   {total(build_stage):>8.1f} MB")
print(f"saved against single stage       "
      f"{total(single_stage) - total(final_stage):>8.1f} MB"
      f"  ({1 - total(final_stage) / total(single_stage):.0%})")
print()

# What it costs to pull, which is what the saving is really about.
pull_mbps = 40
for label, size in [("single stage", total(single_stage)),
                    ("multi-stage", total(final_stage))]:
    seconds = size * 8 / pull_mbps
    print(f"pulling the {label:13} on a 40 Mbit link: {seconds:>5.0f}s")

replicas = 20
saved = (total(single_stage) - total(final_stage)) * replicas / 1024
print(f"\nacross {replicas} replicas pulling it, that is {saved:.1f} GB less transfer")
```

```output
single stage                1421.9 MB
single stage + cleanup      1422.1 MB   <- the cleanup layer ADDED 0.2 MB
multi-stage, final image     213.8 MB

discarded with the build stage     1421.8 MB
saved against single stage         1208.1 MB  (85%)

pulling the single stage  on a 40 Mbit link:   284s
pulling the multi-stage   on a 40 Mbit link:    43s

across 20 replicas pulling it, that is 23.6 GB less transfer
```

:::warning
The middle line is the one to remember: the cleanup attempt made the image
bigger. It added a layer recording deletions while every original byte stayed
exactly where it was.
:::

The transfer figures are why this matters beyond tidiness. An image is pulled
on every deployment, by every replica, on every node — so a gigabyte of
unnecessary layers is paid for repeatedly, not once.

## Real-world scenarios

**"My image is over a gigabyte and the app is tiny."**

Check for a single-stage build with dev dependencies. The pattern above
typically takes a Node image from 1.4 GB to about 210 MB and a Go image to under
20 MB, with no application changes at all.

**"I added `rm -rf` and the size did not change."**

Expected. Deleting in a later layer never shrinks an image. Either delete in the
*same* `RUN` that created the files, or use a multi-stage build.

**"`COPY --from=build /app/dist` says not found."**

The build stage did not produce that path. Check with
`docker build --target build -t debug . && docker run --rm -it debug sh`, then
`ls` where you expect the output. Nine times in ten the build wrote somewhere
else, or failed without failing the build.

**"My Go binary will not start in the final image."**

```bash
$ docker run --rm shop-api:go
exec /bin/shop-api: no such file or directory
```

The file is there; the **dynamic linker** it needs is not. Build with
`CGO_ENABLED=0` for a static binary, or use a base image that has a C library,
such as `distroless/base` rather than `distroless/static`.

**"I cannot debug the production image — there is no shell."**

That is the point of a distroless image, and it is a real trade-off. Keep a
debug variant as a separate stage with a shell, build it only when needed, and
never deploy it.

**"Does the build stage end up in the registry?"**

No. Only the final stage is tagged and pushed. The intermediate stages stay in
your local build cache, which is why `docker system df` shows build cache
growing while your images stay small.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Deleting files in a later layer | The image is the same size, or marginally larger | Delete in the same `RUN`, or use a second stage |
| A fat final `FROM` | The 1.1 GB base is still there however little you copy in | Start the final stage from a slim or distroless base |
| `COPY --from=build /app .` | The whole build stage comes across and the benefit is gone | Copy the build output only |
| No `AS` name | Numeric stage indexes work and are unreadable | Name every stage |
| A secret in a build stage | It leaves the image but stays in a build-cache layer | `RUN --mount=type=secret` |
| No `CGO_ENABLED=0` with a static base | The binary builds, then fails with "no such file or directory" | Build statically, or use a base with a C library |

## Practice

This Dockerfile produces a 1.1 GB image even though it is multi-stage. Why, and
what is the one-line fix?

```bash
FROM node:20 AS build
WORKDIR /app
COPY . .
RUN npm ci && npm run build

FROM node:20
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
CMD ["node", "dist/server.js"]
```

The second `FROM` is `node:20`, the full 1.1 GB image, so the final stage starts
enormous before anything is copied into it. Changing it to `node:20-slim` is the
one-line fix and removes about 900 MB.

There is a second, subtler problem worth seeing: `COPY --from=build
/app/node_modules` brings across **all** the dependencies, including TypeScript
and the test framework, because the build stage ran a plain `npm ci`. Running
`npm ci --omit=dev` in the final stage instead — as the earlier example does —
copies only what production needs. The two fixes together are what turns 1.1 GB
into roughly 214 MB.

:::keypoints
- An image is the sum of its layers, and nothing ever removes bytes from a layer already written.
- Deleting files in a later instruction hides them from the container and makes the image slightly **bigger**.
- Only the final stage is tagged and pushed; earlier stages are scaffolding kept in the build cache.
- Switch the final `FROM` to a slim base too — copying one file into `node:20` saves nothing.
- `COPY --from` the artefact only. Copying the whole build stage undoes the benefit.
- `--target` builds a development variant from the same file, and is the fastest way to debug a failing stage.
:::
