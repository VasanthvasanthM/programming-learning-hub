---
title: Docker volumes and persistence — commands with examples
description: Why data vanishes when a container is removed, and how volumes and bind mounts keep it. Create, list, inspect and clean up volumes, with examples.
kind: lesson
track: devops
block: C · Docker
order: 18
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Anything written inside a container lives in its writable layer and is deleted with the container. A volume is storage managed by Docker that outlives any container, and a bind mount maps a folder from your machine straight in. Use volumes for data and bind mounts for source code in development.
faq:
  - question: What is the difference between a volume and a bind mount?
    answer: A volume is storage Docker creates and manages, identified by name, and is the right choice for database data. A bind mount maps an exact folder on your machine into the container, which is what you want for live-editing source code.
  - question: Why did my database lose everything when I recreated the container?
    answer: Because the data was in the container writable layer rather than in a volume. Removing the container removed the data with it. Mount a volume at the path the database writes to, and it survives.
  - question: Does docker rm delete the volume as well?
    answer: No, and that is the point of a volume. It stays until you remove it explicitly with docker volume rm, or until docker volume prune removes unused ones. Use docker rm -v if you do want the anonymous volumes removed too.
  - question: Why can the container not write to my mounted folder?
    answer: Because the user inside the container has a different numeric ID from the one that owns the folder on your machine. Either run the container as your own user ID, or change the ownership of the folder to match the container user.
  - question: Is a bind mount slow?
    answer: On Linux it is essentially native speed. On macOS and Windows it crosses a virtual machine boundary, so a large project with thousands of files can be noticeably slower, which is why volumes are preferred for dependency folders.
---

A container's filesystem is disposable by design. The moment you need to keep
something — a database, uploaded files, a cache — it has to live outside the
container.

Docker gives you two ways to do that, and choosing the right one is most of the
lesson.

On this page you will learn how to:

- see data vanish with a container, and the one flag that stops it
- choose between a named volume and a bind mount
- keep a container's own `node_modules` when you mount your source over it
- know exactly what each clean-up command destroys

:::syntax
```bash
docker run -v <name>:<path> <image>        # a named volume
docker run -v $(pwd):<path> <image>        # a bind mount
docker run -v <name>:<path>:ro <image>     # read-only
```

Source on the left of the colon, path inside the container on the right.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `docker volume create <name>` | Make a named volume |
| `docker volume ls` | List volumes |
| `docker volume inspect <name>` | Where it is stored, and what uses it |
| `docker volume rm <name>` | Delete one |
| `docker volume prune` | Delete every volume nothing is using |
| `docker run -v <name>:<path>` | Mount a volume into a container |
| `docker run -v $(pwd):<path>` | Bind-mount a folder from your machine |
| `docker run -v <name>:<path>:ro` | Mount it read-only |

## Seeing the problem first

**What happens by default.** Write a file inside a container, remove the
container, and the file is gone with it.

```bash
$ docker run --name db -d postgres:16
$ docker exec db psql -U postgres -c "CREATE TABLE orders (id int)"
CREATE TABLE
$ docker exec db psql -U postgres -c "\dt"
         List of relations
 Schema |  Name  | Type  |  Owner
--------+--------+-------+----------
 public | orders | table | postgres
$ docker rm -f db
db
$ docker run --name db -d postgres:16
$ docker exec db psql -U postgres -c "\dt"
Did not find any relations.
```

:::warning
The table is gone. Nothing failed — the writable layer was deleted along with
the container, exactly as the first lesson in this block described.
:::

## docker volume — storage Docker manages

**What it does.** Creates a named piece of storage that exists independently of
any container.

```bash
$ docker volume create shop-data
shop-data
$ docker volume ls
DRIVER    VOLUME NAME
local     shop-data
```

Mount it at the path the program writes to:

```bash
$ docker run --name db -d -v shop-data:/var/lib/postgresql/data postgres:16
$ docker exec db psql -U postgres -c "CREATE TABLE orders (id int)"
CREATE TABLE
$ docker rm -f db
db
$ docker run --name db -d -v shop-data:/var/lib/postgresql/data postgres:16
$ docker exec db psql -U postgres -c "\dt"
         List of relations
 Schema |  Name  | Type  |  Owner
--------+--------+-------+----------
 public | orders | table | postgres
```

Same commands as before, one extra flag, and the data survived the container
being destroyed and rebuilt. **This is the whole mechanism.**

```bash
$ docker volume inspect shop-data
[
    {
        "CreatedAt": "2026-03-01T09:14:22Z",
        "Driver": "local",
        "Labels": null,
        "Mountpoint": "/var/lib/docker/volumes/shop-data/_data",
        "Name": "shop-data",
        "Options": null,
        "Scope": "local"
    }
]
```

:::note
`Mountpoint` is where it really lives on the host. You *can* look in there, but
treat it as Docker's business — the point of a named volume is that you refer to
it by name and let Docker handle the location.
:::

## Bind mounts — map a folder from your machine

**What it does.** Mounts an exact directory from your machine into the
container. Changes are visible both ways, immediately.

```bash
$ docker run --name dev -d \
    -v $(pwd):/app \
    -v /app/node_modules \
    -p 8080:8080 \
    node:20-slim npm run dev
```

This is the development pattern: edit a file in your editor and the process
inside the container sees it at once, with no rebuild.

:::tip
The second `-v` is the trick worth knowing. `-v $(pwd):/app` would hide the
`node_modules` installed *inside* the image, replacing it with whatever is on
your machine — built for your operating system, possibly missing entirely.
Adding `-v /app/node_modules` creates an anonymous volume at that path which
masks the bind mount, so the container keeps its own dependencies.
:::

| | Volume | Bind mount |
| --- | --- | --- |
| Created by | Docker, by name | You, by path |
| Lives at | Docker's storage area | Exactly where you said |
| Survives `docker rm` | Yes | Yes, it is your folder |
| Good for | Databases, uploads, caches | Source code in development |
| Portable between machines | Yes | No, the path must exist |
| Speed on macOS and Windows | Fast | Slower, it crosses a VM boundary |

:::tip
Rule of thumb: data the application owns goes in a volume; code you are editing
goes in a bind mount; nothing in production uses a bind mount for source.
:::

## The --mount form

**What it does.** The same job with explicit, readable options. Newer, and
clearer in a script.

```bash
$ docker run --name db -d \
    --mount type=volume,source=shop-data,target=/var/lib/postgresql/data \
    postgres:16
```

```bash
$ docker run --name docs -d \
    --mount type=bind,source=$(pwd)/public,target=/usr/share/nginx/html,readonly \
    -p 8080:80 nginx:1.27-alpine
```

:::warning
`-v` is shorter and far more common; `--mount` fails loudly if the source path
does not exist, whereas `-v` silently creates an empty directory — which is the
cause of "my mounted config is empty".
:::

## Read-only mounts

**What it does.** Mounts something the container must not change.

```bash
$ docker run --name web -d \
    -v $(pwd)/nginx.conf:/etc/nginx/nginx.conf:ro \
    -p 8080:80 nginx:1.27-alpine
$ docker exec web sh -c "echo broken >> /etc/nginx/nginx.conf"
sh: can't create /etc/nginx/nginx.conf: Read-only file system
```

:::tip
Use `:ro` for every configuration file you mount. A compromised process cannot
rewrite its own configuration, and you cannot corrupt it by accident either.
:::

## Why it works — three places data can live

A container sees one filesystem, but it is assembled from three kinds of
storage with completely different lifetimes. Nearly every data-loss story is a
file in the wrong one.

```text
   +-------------------------------------------------+
   |  container's view of /                          |
   |                                                 |
   |  /usr /lib /bin     <- IMAGE layers, read-only  |
   |  /tmp /var/log      <- WRITABLE layer           |
   |  /var/lib/postgres  <- VOLUME                   |
   |  /app               <- BIND MOUNT               |
   +-------------------------------------------------+

   docker rm       removes the writable layer only
   docker volume rm  removes the volume
   nothing in docker removes your bind-mounted folder
```

Here is what each command actually destroys, worked through:

```python
# Where the files of one running service live.
locations = {
    "/tmp/upload-cache":        ("writable layer", 240),
    "/var/log/app.log":         ("writable layer",  18),
    "/var/lib/postgresql/data": ("volume",         4100),
    "/srv/uploads":             ("volume",         1850),
    "/app":                     ("bind mount",       12),
    "/usr/lib/node_modules":    ("image layer",     198),
}

# What each clean-up command removes.
REMOVES = {
    "docker stop db":        set(),
    "docker rm db":          {"writable layer"},
    "docker rm -v db":       {"writable layer"},      # also anonymous volumes
    "docker volume rm ...":  {"volume"},
    "docker rmi postgres":   {"image layer"},
    "docker system prune -a": {"writable layer", "image layer"},
}

print(f"{'command':26} {'destroys':>9}   what is lost")
print("-" * 72)
for command, kinds in REMOVES.items():
    lost = [(path, size) for path, (kind, size) in locations.items() if kind in kinds]
    total = sum(size for _, size in lost)
    print(f"{command:26} {total:>6} MB   {', '.join(p for p, _ in lost) or 'nothing'}")

print()
survives_everything = [
    path for path, (kind, _) in locations.items()
    if not any(kind in kinds for kinds in REMOVES.values())
]
print("survives every command above:", *survives_everything)
print()
print("Note that 'docker system prune -a' -- the one people run when the")
print("disk is full -- leaves named volumes alone. That is deliberate:")
print("it is the only storage Docker treats as yours rather than its own.")
```

```output
command                     destroys   what is lost
------------------------------------------------------------------------
docker stop db                  0 MB   nothing
docker rm db                  258 MB   /tmp/upload-cache, /var/log/app.log
docker rm -v db               258 MB   /tmp/upload-cache, /var/log/app.log
docker volume rm ...         5950 MB   /var/lib/postgresql/data, /srv/uploads
docker rmi postgres           198 MB   /usr/lib/node_modules
docker system prune -a        456 MB   /tmp/upload-cache, /var/log/app.log, /usr/lib/node_modules

survives every command above: /app

Note that 'docker system prune -a' -- the one people run when the
disk is full -- leaves named volumes alone. That is deliberate:
it is the only storage Docker treats as yours rather than its own.
```

The two useful conclusions. **Named volumes survive even `system prune -a`**,
because Docker treats them as your data rather than its cache — so the command
people run in a panic is safe for databases. And the bind mount survives
everything, because it was never Docker's to delete.

What does *not* survive is the 258 MB in the writable layer, which is where logs
and caches go by default. That is usually fine — but if anything important is
being written to `/tmp` or `/var/log` inside a container, it is one `docker rm`
from gone.

## Cleaning up

**What it does.** Volumes are not removed with their containers, so they
accumulate — and they are usually the largest thing on the disk.

```bash
$ docker system df
TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE
Images          12        3         4.8GB     3.1GB (64%)
Containers      47        2         1.9GB     1.9GB (99%)
Local Volumes   9         1         12.4GB    11.2GB (90%)
```

Twelve gigabytes of volumes, one in use. Anonymous volumes left behind by
removed containers are the usual culprit:

```bash
$ docker volume ls
DRIVER    VOLUME NAME
local     0f8a1c3e5b7d9241a6c8e0f2b4d6a8c0e2f4b6d8a0c2e4f6b8d0a2c4e6f8b0d2
local     3b5d7f9a1c3e5078b0d2f4a6c8e0b2d4f6a8c0e2b4d6f8a0c2e4b6d8f0a2c4e6
local     shop-data
$ docker volume prune
WARNING! This will remove anonymous local volumes not used by at least one container.
Are you sure you want to continue? [y/N] y
Deleted Volumes:
0f8a1c3e5b7d9241a6c8e0f2b4d6a8c0e2f4b6d8a0c2e4f6b8d0a2c4e6f8b0d2
3b5d7f9a1c3e5078b0d2f4a6c8e0b2d4f6a8c0e2b4d6f8a0c2e4b6d8f0a2c4e6

Total reclaimed space: 11.2GB
```

:::warning
Those hex names are anonymous volumes, created by images that declare a `VOLUME`
instruction when you did not supply a name. Always name your volumes — an
anonymous one is impossible to identify later and is exactly what fills a disk.
:::

Note what `docker volume prune` spared: `shop-data`, because a container is
using it. To remove a named volume you have to ask:

```bash
$ docker volume rm shop-data
Error response from daemon: remove shop-data: volume is in use - [b2c3d4e5f6a7]
```

Even then it refuses while a container references it, which is one more guard
against deleting a database by accident.

## Real-world scenarios

**"My database is empty every time I redeploy."**

The data path has no volume mounted. Find where the image writes — for Postgres
it is `/var/lib/postgresql/data`, for MySQL `/var/lib/mysql` — and mount a named
volume there. Check with `docker inspect db --format '{{json .Mounts}}'`; if
that prints `[]`, there is your answer.

**"Permission denied writing to my mounted folder."**

```bash
$ docker run -v $(pwd)/data:/data node:20-slim touch /data/test
touch: cannot touch '/data/test': Permission denied
```

The container's user has a different numeric ID from the folder's owner. Run as
yourself:

```bash
$ docker run --user $(id -u):$(id -g) -v $(pwd)/data:/data node:20-slim touch /data/test
```

That is the development fix. In production, make the image's user own the path
instead.

**"My mounted config file is an empty directory."**

You used `-v` with a path that does not exist, and Docker helpfully created a
directory of that name. Check your path, and prefer `--mount`, which errors
rather than inventing something.

**"`node_modules` disappeared after I added a bind mount."**

Your folder replaced the one inside the image. Add an anonymous volume to mask
it: `-v $(pwd):/app -v /app/node_modules`.

**"I need to back up a volume."**

A volume is not a file you can copy, so run a throwaway container that can see
both it and your machine:

```bash
$ docker run --rm \
    -v shop-data:/data:ro \
    -v $(pwd):/backup \
    alpine:3.20 tar czf /backup/shop-data.tar.gz -C /data .
```

Mount the volume read-only, mount your folder, and let `tar` do the work.
Restoring is the same command with the arguments reversed.

**"Two containers need the same files."**

Mount the same named volume into both. That works and is normal for a shared
upload directory — but note that a volume gives you no locking, so two writers
to the same file behave exactly as they would on any shared disk.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming data in a container is safe | It is in the writable layer and goes with the container | Mount a named volume at the path the program writes to |
| Anonymous volumes | They accumulate under unreadable hex names and fill the disk | Always pass a name |
| A bind mount in production | The container is tied to one machine's directory layout | Named volumes, and ship code in the image |
| Mounting a config file writable | A compromised process can rewrite its own configuration | Append `:ro` |
| Expecting `docker rm` to free volume space | It removes the writable layer only | `docker volume prune`, or `docker volume rm <name>` |
| A typo in a `-v` path | Docker creates an empty directory and the container sees nothing | Use `--mount`, which errors rather than inventing something |

## Practice

You run this, write some data, then remove the container. What survives?

```bash
$ docker run --name api -d \
    -v shop-data:/srv/uploads \
    -v $(pwd)/config:/etc/app:ro \
    shop-api:1.0
$ docker exec api sh -c "echo hello > /srv/uploads/a.txt"
$ docker exec api sh -c "echo hello > /tmp/b.txt"
$ docker rm -f api
```

`/srv/uploads/a.txt` survives — it is in the named volume `shop-data`, which
`docker rm` does not touch. Your `./config` folder survives too, because it was
never Docker's. `/tmp/b.txt` is gone, because `/tmp` is in the container's
writable layer.

The subtlety worth noticing is `docker rm -f api` rather than `docker rm -v -f
api`. With `-v`, Docker would also remove **anonymous** volumes the container
owned — but still not `shop-data`, because a named volume is never removed
implicitly. Naming your volumes is what makes that guarantee available to you.

:::keypoints
- A container's writable layer dies with the container. Anything you want to keep lives outside it.
- Named volumes are for data the application owns; bind mounts are for source code you are editing.
- A named volume survives `docker rm` and even `docker system prune -a` — Docker treats it as your data.
- `-v` silently creates an empty directory for a path that does not exist; `--mount` fails loudly instead.
- Mount every configuration file `:ro`, so nothing can rewrite its own settings.
- Always name your volumes. Anonymous ones have unreadable names and are what fills a disk.
:::
