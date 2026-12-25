---
title: Docker image vs container — commands with examples
description: An image is the recipe and a container is the running meal. The commands to pull, run, list, stop and remove them, each with a real example.
kind: lesson
track: devops
block: C · Docker
order: 15
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An image is a read-only template built once and shared. A container is a running copy of that image with a thin writable layer on top. One image can run a hundred containers, and the image is stored only once, which is why starting a container is nearly instant.
faq:
  - question: What is the actual difference between an image and a container?
    answer: An image is a read-only stack of layers on disk, like a class in code. A container is one running instance of it with a small writable layer on top, like an object. You can make many containers from one image.
  - question: Why did my data disappear when I removed the container?
    answer: Because anything written inside a container lives in its writable layer, which is deleted with the container. Use a volume for anything you want to keep, which is the next lesson in this track.
  - question: Does each container copy the whole image?
    answer: No. All containers from one image share the same read-only layers, and each adds only its own writable layer. Ten containers from a 200 MB image use roughly 200 MB plus whatever each one writes.
  - question: What is the difference between docker stop and docker rm?
    answer: Stop ends the running process but keeps the container and its writable layer, so you can start it again. Remove deletes the container entirely. A stopped container still uses disk until you remove it.
  - question: Why does docker ps show nothing when my container exists?
    answer: Because docker ps lists only running containers. Add -a to see stopped ones too. A container that exited immediately will not appear without -a, which is why it seems to vanish.
---

The difference between an image and a container is the one idea that makes
everything else about Docker straightforward.

**An image is a recipe.** It is built once, stored on disk as read-only layers,
and can be copied to any machine. **A container is the meal.** It is one running
instance of that recipe, with a small writable scratch space of its own.

If you know a language with classes, it is exactly the class-and-object
relationship: one image, many containers.

On this page you will learn how to:

- hold the one idea that makes the rest of Docker easy: one image, many containers
- read `docker ps -a` and the `STATUS` column, including `Exited (137)`
- tell `stop`, `rm` and `rmi` apart, and what each one actually frees
- work out why ten containers of a 200 MB image do not use 2 GB

:::syntax
```bash
docker run --name <name> -d -p 8080:8080 <image>:<tag>
```

`-d` detaches, `-p host:container` maps a port, `--name` saves you typing an ID.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `docker pull <image>` | Download an image |
| `docker images` | List the images on this machine |
| `docker run <image>` | Create a container from an image and start it |
| `docker ps` | List **running** containers |
| `docker ps -a` | List all containers, including stopped ones |
| `docker logs <name>` | Show what a container printed |
| `docker exec -it <name> sh` | Open a shell inside a running container |
| `docker stop <name>` | Stop it, but keep it |
| `docker rm <name>` | Delete the container |
| `docker rmi <image>` | Delete the image |

## How the two relate

```text
   IMAGE  node:20-slim          read-only, shared, stored once
   +------------------------+
   |  layer 3  node binaries |
   |  layer 2  apt packages  |
   |  layer 1  debian base   |
   +------------------------+
         |        |        |          one image, three containers
    +----+----+   |   +----+----+
    v         v   v   v         v
 +-------+ +-------+ +-------+
 | write | | write | | write |       each container adds ONE thin
 | layer | | layer | | layer |       writable layer of its own
 +-------+ +-------+ +-------+
  shop-api  shop-api  worker
     (1)      (2)

  Remove a container -> its writable layer goes with it.
  The image layers stay, because the others are still using them.
```

## docker pull — download an image

**What it does.** Fetches an image from a registry (Docker Hub by default) and
stores its layers on your machine.

```bash
$ docker pull node:20-slim
20-slim: Pulling from library/node
a2abf6c4d29d: Pull complete
bc8f89fb7e32: Pull complete
0ea1a16bbe82: Pull complete
Digest: sha256:9f3b6c1e5a2d8046f7e1c4b93a5d2e8f0c1a7b4d6e9f2a3c5b8d1e4f7a0c3b6d
Status: Downloaded newer image for node:20-slim
docker.io/library/node:20-slim
```

:::note
Each `Pull complete` line is **one layer**. If you already have an image sharing
those layers, Docker says `Already exists` instead and downloads nothing.
:::

```bash
$ docker images
REPOSITORY   TAG       IMAGE ID       CREATED       SIZE
node         20-slim   a3f8e2b1c4d9   2 weeks ago   198MB
```

:::warning
Always name a tag. `docker pull node` means `node:latest`, which is whatever was
pushed most recently — so the same command gives you a different image next
month. `node:20-slim` is reproducible; `node:latest` is not.
:::

## docker run — make a container and start it

**What it does.** Creates a container from an image and runs its command. This
is `create` plus `start` in one step.

```bash
$ docker run --name shop-api -d -p 8080:8080 shop-api:1.0
b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3
$ docker ps
CONTAINER ID   IMAGE          COMMAND            CREATED          STATUS          PORTS                    NAMES
b2c3d4e5f6a7   shop-api:1.0   "node server.js"   10 seconds ago   Up 9 seconds    0.0.0.0:8080->8080/tcp   shop-api
```

The long string is the container ID; you rarely need it, because `--name` gives
you something to type instead.

| Option | What it does |
| --- | --- |
| `--name <name>` | Give the container a name you can refer to |
| `-d` | Detached: run in the background |
| `-p 8080:8080` | Map a port from your machine into the container |
| `-it` | Interactive, with a terminal — for shells |
| `--rm` | Delete the container automatically when it exits |
| `-e KEY=value` | Set an environment variable inside it |

**Run the same image again and you get a second, separate container:**

```bash
$ docker run --name shop-api-2 -d -p 8081:8080 shop-api:1.0
c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4
$ docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Ports}}"
NAMES        IMAGE          PORTS
shop-api-2   shop-api:1.0   0.0.0.0:8081->8080/tcp
shop-api     shop-api:1.0   0.0.0.0:8080->8080/tcp
```

Two containers, one image, different ports on your machine. The image was not
copied.

## docker ps — list containers

**What it does.** Shows running containers. The `-a` flag is the one people
forget.

```bash
$ docker run --name migrate node:20-slim node -e "console.log('done')"
done
$ docker ps
CONTAINER ID   IMAGE   COMMAND   CREATED   STATUS   PORTS   NAMES
$ docker ps -a
CONTAINER ID   IMAGE          COMMAND                  CREATED          STATUS                      NAMES
9f1a2b3c4d5e   node:20-slim   "node -e console.log…"   8 seconds ago    Exited (0) 7 seconds ago    migrate
```

Plain `docker ps` shows **nothing**, because the container finished. It has not
disappeared — `docker ps -a` finds it, still holding its writable layer and
still occupying the name `migrate`.

The `STATUS` column is where you look first:

| Status | What it means |
| --- | --- |
| `Up 9 seconds` | Running |
| `Exited (0)` | Finished successfully |
| `Exited (1)` | Crashed, or the program returned a failure |
| `Exited (137)` | Killed — usually out of memory, or a `docker kill` |
| `Restarting (1)` | Crashing in a loop, with a restart policy set |

:::tip
`Exited (137)` is worth memorising. 137 is 128 + 9, meaning the process was
killed by signal 9 — almost always because it exceeded its memory limit.
:::

## docker logs and docker exec — look inside

**What it does.** `logs` shows what the container printed. `exec` gets you a
shell inside a running one.

```bash
$ docker logs shop-api
Listening on port 8080
GET /products 200 42ms
$ docker logs --tail 20 -f shop-api
```

```bash
$ docker exec -it shop-api sh
# ls /app
node_modules  package.json  server.js
# exit
```

:::note
`exec` only works on a running container. If it has exited, there is nothing to
attach to.
:::

```bash
$ docker exec -it migrate sh
Error response from daemon: Container 9f1a2b3c4d5e is not running
```

To inspect a stopped container's filesystem instead, copy files out with
`docker cp`, or start it with a shell as its command.

## docker stop, rm and rmi — clean up

**What it does.** Three different levels of removal, and mixing them up is the
commonest Docker confusion after ports.

```bash
$ docker stop shop-api
shop-api
$ docker ps -a --format "table {{.Names}}\t{{.Status}}"
NAMES      STATUS
shop-api   Exited (0) 3 seconds ago
$ docker start shop-api
shop-api
```

Stopping keeps the container **and its writable layer**, so `docker start`
brings it back with its files intact.

```bash
$ docker stop shop-api && docker rm shop-api
shop-api
shop-api
$ docker ps -a --format "table {{.Names}}\t{{.Status}}"
NAMES   STATUS
```

Now it is gone, and so is anything it had written. The image is untouched:

```bash
$ docker images
REPOSITORY   TAG       IMAGE ID       CREATED       SIZE
shop-api     1.0       d4e5f6a7b8c9   1 hour ago    212MB
node         20-slim   a3f8e2b1c4d9   2 weeks ago   198MB
```

Removing the image is a separate command again, and Docker refuses while a
container still uses it:

```bash
$ docker rmi node:20-slim
Error response from daemon: conflict: unable to remove repository reference
"node:20-slim" (must force) - container 9f1a2b3c4d5e is using its referenced
image a3f8e2b1c4d9
```

:::note
Remove the container first, then the image. That error is Docker protecting you
from deleting the layers something still depends on.
:::

## Why it works — layers are shared, writable layers are not

Every container from an image shares the image's read-only layers. Only the
thin writable layer on top belongs to the container. That is why running ten
copies of a 200 MB image does not use 2 GB.

Here is the arithmetic, which is worth seeing because people routinely
overestimate what containers cost:

```python
# An image is a stack of read-only layers, shared by every container made
# from it. Each container adds only its own writable layer.
image_layers = {
    "debian base":   74 * 1024 * 1024,
    "apt packages":  38 * 1024 * 1024,
    "node binaries": 86 * 1024 * 1024,
}
image_size = sum(image_layers.values())

# What each running container has actually written: logs, a temp file, a cache.
containers = {
    "shop-api-1": 4 * 1024 * 1024,
    "shop-api-2": 6 * 1024 * 1024,
    "shop-api-3": 2 * 1024 * 1024,
    "worker-1":  11 * 1024 * 1024,
}

mb = 1024 * 1024
written = sum(containers.values())
shared_total = image_size + written
naive_total = image_size * len(containers) + written

print(f"image on disk, stored once       {image_size / mb:>8.0f} MB")
for name, size in containers.items():
    print(f"  {name:12} writable layer   {size / mb:>6.0f} MB")
print(f"{'':33}{'-' * 11}")
print(f"actual disk used                 {shared_total / mb:>8.0f} MB")
print()
print(f"if each container copied the image {naive_total / mb:>6.0f} MB")
print(f"saved by sharing                   {(naive_total - shared_total) / mb:>6.0f} MB"
      f"  ({1 - shared_total / naive_total:.0%})")
print()

# And this is why starting a container is fast: nothing is copied.
print("to start one more container, Docker must create:")
print("  the read-only layers : 0 bytes, they already exist")
print("  a writable layer     : empty, a few kilobytes of metadata")
print("  so startup is limited by your program, not by Docker")
```

```output
image on disk, stored once            198 MB
  shop-api-1   writable layer        4 MB
  shop-api-2   writable layer        6 MB
  shop-api-3   writable layer        2 MB
  worker-1     writable layer       11 MB
                                 -----------
actual disk used                      221 MB

if each container copied the image    815 MB
saved by sharing                      594 MB  (73%)

to start one more container, Docker must create:
  the read-only layers : 0 bytes, they already exist
  a writable layer     : empty, a few kilobytes of metadata
  so startup is limited by your program, not by Docker
```

The saving is almost the whole of it. This is also the answer to "why is a
container so much faster to start than a virtual machine?" — there is nothing to
copy and nothing to boot. Docker creates an empty writable layer and runs your
process.

:::warning
It also explains the data question directly: your files live in the writable
layer, so `docker rm` deletes them. Keeping data means putting it somewhere that
is not the container, which is what volumes are for.
:::

## Real-world scenarios

**"The container exits immediately and `docker ps` shows nothing."**

```bash
$ docker run -d --name api shop-api:1.0
e5f6a7b8c9d0...
$ docker ps
CONTAINER ID   IMAGE   COMMAND   CREATED   STATUS   PORTS   NAMES
$ docker ps -a
CONTAINER ID   IMAGE          COMMAND            CREATED         STATUS                     NAMES
e5f6a7b8c9d0   shop-api:1.0   "node server.js"   5 seconds ago   Exited (1) 4 seconds ago   api
```

It did not fail to start — it started, crashed and exited with code 1.
`docker logs api` shows why, and the logs survive until you `docker rm` it.
**Always check `docker ps -a` and `docker logs` before re-running.**

**"I cannot reuse the container name."**

```bash
$ docker run -d --name api shop-api:1.1
docker: Error response from daemon: Conflict. The container name "/api" is
already in use by container "e5f6a7b8c9d0". You have to remove (or rename)
that container to be able to reuse that name.
```

A stopped container still owns its name. `docker rm api` first, or use `--rm` on
short-lived containers so they clean up after themselves.

**"The disk is full but I have only a few images."**

```bash
$ docker system df
TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE
Images          12        3         4.8GB     3.1GB (64%)
Containers      47        2         1.9GB     1.9GB (99%)
Local Volumes   9         1         12.4GB    11.2GB (90%)
Build Cache     214       0         6.2GB     6.2GB
```

Forty-seven containers, only two running — the other forty-five are exited
containers still holding writable layers, and the build cache is another 6 GB.
`docker container prune` removes stopped containers and
`docker system prune -a` goes further. Check `docker system df` before
assuming images are to blame; they usually are not.

**"It works on my machine but not on the server."**

Nearly always a tag. If the Dockerfile says `FROM node:latest`, your machine and
the server pulled `latest` on different days and have different images. Pin the
tag, or better, pin the digest:

```bash
$ docker images --digests node
REPOSITORY   TAG       DIGEST                                                                    IMAGE ID
node         20-slim   sha256:9f3b6c1e5a2d8046f7e1c4b93a5d2e8f0c1a7b4d6e9f2a3c5b8d1e4f7a0c3b6d   a3f8e2b1c4d9
```

`FROM node:20-slim@sha256:9f3b...` is byte-identical everywhere, forever.

**"How do I get a file out of a container that already exited?"**

```bash
$ docker cp migrate:/app/report.csv ./report.csv
Successfully copied 4.1kB to /home/ada/report.csv
```

`docker cp` works on stopped containers, because the writable layer is still
there. This is the reason not to `docker rm` a failed container until you have
taken what you need from it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using `latest` | You and the server pulled it on different days and have different images | Pin a real tag, or a digest: `node:20-slim@sha256:...` |
| Expecting `docker ps` to show everything | A crashed container is invisible and looks like it never started | `docker ps -a` |
| Removing a failed container before reading it | The logs and the files go with it | `docker logs`, then `docker cp`, then `rm` |
| Thinking `docker stop` frees disk | A stopped container keeps its whole writable layer | Only `docker rm` releases it |
| Writing data inside the container | It is deleted with the container | Use a volume |
| Leaving hundreds of exited containers | The commonest cause of a mysteriously full disk | `docker container prune`, or `--rm` on short-lived runs |

## Practice

You run these three commands. How many images and how many containers exist at
the end, and how much disk have you used if the image is 198 MB?

```bash
$ docker pull node:20-slim
$ docker run --name a -d node:20-slim sleep 3600
$ docker run --name b -d node:20-slim sleep 3600
```

**One image and two containers.** Disk used is roughly 198 MB plus a few
kilobytes, not 396 MB — both containers share the image's read-only layers and
have written essentially nothing of their own.

Now run `docker rm -f a`. You are left with one image and one container, and the
198 MB is untouched: container `b` is still using those layers, and even if it
were not, `docker rm` never removes image layers. Freeing the 198 MB needs
`docker rmi node:20-slim`, which will refuse until no container references it.

:::keypoints
- An image is a read-only recipe; a container is one running instance with a thin writable layer of its own.
- `docker ps` shows only running containers. A finished one still exists, still holds its layer and still owns its name.
- `stop` keeps the writable layer, `rm` deletes it, `rmi` deletes the image — three separate levels.
- `Exited (137)` is 128 + 9: killed by signal 9, almost always for exceeding a memory limit.
- Containers share the image's layers, so starting one copies nothing — which is why it is fast.
- Files written inside a container die with it. Use a volume for anything you want to keep.
:::
