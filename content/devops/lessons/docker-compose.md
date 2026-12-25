---
title: Docker Compose — commands and file reference with examples
description: Run a whole stack from one YAML file. The compose file keys that matter, the commands you use daily, and why depends_on does not wait for readiness.
kind: lesson
track: devops
block: C · Docker
order: 20
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Compose describes several containers in one YAML file and starts them together with docker compose up. It creates a network for you, so services reach each other by service name. The trap is depends_on, which waits for a container to start, not for the program inside it to be ready.
faq:
  - question: What hostname do my services use for each other?
    answer: The service name from the compose file. A service called db is reachable at db on its container port, because Compose puts every service on one network with DNS. Container names and the project prefix do not matter for this.
  - question: Why does my app start before the database is ready?
    answer: Because depends_on only waits for the container to be created and started, not for the program inside to accept connections. Add a healthcheck to the database and condition service_healthy to depends_on, or retry the connection in your app.
  - question: What is the difference between docker compose up and up -d?
    answer: Plain up runs in the foreground and streams every service log, and Ctrl+C stops everything. The -d flag detaches and leaves them running in the background, which is what you want for anything but debugging.
  - question: Does docker compose down delete my database data?
    answer: Not by default. It removes containers and the network but leaves named volumes alone. Adding -v removes the volumes too, which is exactly how people wipe a development database by accident.
  - question: Do I still need the version key at the top of the file?
    answer: No. It is obsolete and current versions of Compose warn about it. Delete the line; the file format is now worked out from the keys you use.
---

A real application is several containers: an app, a database, a cache, maybe a
worker. Running each by hand with the right flags, in the right order, on the
right network, is tedious and easy to get wrong.

Compose puts the whole thing in one file.

On this page you will learn how to:

- describe a whole stack — app, database, cache — in one file
- make `depends_on` actually wait for a service to be *ready*
- use service names as hostnames, and quote your ports
- tell `down` from `down -v`, the flag that deletes your data

:::syntax
```bash
docker compose up -d           # create and start everything
docker compose ps              # what is running, and its health
docker compose down            # remove it all, keeping volumes
```

Run these from the directory holding `compose.yaml`.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `docker compose up -d` | Build if needed, create and start everything |
| `docker compose down` | Stop and remove containers and the network |
| `docker compose down -v` | The same, **and delete the volumes** |
| `docker compose ps` | What is running, and its health |
| `docker compose logs -f <service>` | Follow one service's logs |
| `docker compose exec <service> sh` | Shell into a running service |
| `docker compose build` | Rebuild images |
| `docker compose up -d --build` | Rebuild, then start |
| `docker compose restart <service>` | Restart one service |
| `docker compose config` | Show the file as Compose actually understands it |

## A complete compose file

Everything below explains one part of this.

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: shop
    volumes:
      - shop-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 5

  cache:
    image: redis:7-alpine

  api:
    build: .
    ports:
      - "8080:3000"
    environment:
      DATABASE_URL: postgres://postgres:secret@db:5432/shop
      REDIS_URL: redis://cache:6379
    depends_on:
      db:
        condition: service_healthy
      cache:
        condition: service_started
    restart: unless-stopped

volumes:
  shop-data:
```

```bash
$ docker compose up -d
[+] Running 5/5
 ✔ Network shop-site_default    Created      0.1s
 ✔ Volume "shop-site_shop-data" Created      0.0s
 ✔ Container shop-site-cache-1  Started      0.6s
 ✔ Container shop-site-db-1     Healthy      6.2s
 ✔ Container shop-site-api-1    Started      6.4s
```

:::note
Read that output closely. `db` says **Healthy**, not "Started" — because of the
healthcheck. And `api` started only after it, at 6.4 seconds. That ordering is
the single most valuable thing on this page.
:::

## The keys you will actually use

| Key | What it does |
| --- | --- |
| `image:` | Use a published image |
| `build:` | Build from a Dockerfile in this directory instead |
| `ports:` | Publish a port, `"host:container"` — quote it |
| `environment:` | Environment variables for the service |
| `env_file:` | Read them from a file instead |
| `volumes:` | Mount a named volume or a host folder |
| `depends_on:` | Start ordering, and optionally wait for health |
| `healthcheck:` | How to tell whether this service is actually ready |
| `restart:` | What to do when it exits |
| `command:` | Override the image's `CMD` |

:::warning
Quote your ports. `- 8080:3000` is fine and `- 5432:5432` is fine, but `- 22:22`
is read by YAML as the number 1342 — minutes and seconds. Always write
`- "5432:5432"` and the problem never exists.
:::

## Services talk by service name

**What it does.** Compose creates one network and puts every service on it, so
the service name is the hostname.

```bash
$ docker compose exec api getent hosts db
172.19.0.3       db
$ docker compose exec api sh -c "nc -z cache 6379 && echo cache reachable"
cache reachable
```

Note what the connection strings in the file say:

```yaml
DATABASE_URL: postgres://postgres:secret@db:5432/shop
REDIS_URL: redis://cache:6379
```

`db` and `cache` are **service names**, and `5432` and `6379` are **container
ports**. Neither service publishes a port, and neither needs to. Only `api` has
a `ports:` entry, because only `api` is reached from outside.

:::warning
The container is actually called `shop-site-db-1` — project name, service name,
number — but you never use that name for networking. The service name is what
DNS resolves.
:::

## depends_on — the trap

**What it does.** Controls start order. By default it does **not** wait for the
program inside to be ready.

```yaml
depends_on:
  - db
```

With just that, Compose starts `db`, then immediately starts `api`. Postgres
takes a few seconds to initialise, so:

```bash
$ docker compose logs api
api-1  | Error: connect ECONNREFUSED 172.19.0.3:5432
api-1  | Error: connect ECONNREFUSED 172.19.0.3:5432
```

:::warning
The database container *is* running — its process just is not accepting
connections yet. `depends_on` did exactly what it promises and nothing more.
:::

**The fix is a healthcheck plus a condition:**

```yaml
db:
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U postgres"]
    interval: 5s
    timeout: 3s
    retries: 5

api:
  depends_on:
    db:
      condition: service_healthy
```

| Condition | Waits until |
| --- | --- |
| `service_started` | The container is running (the default) |
| `service_healthy` | Its healthcheck passes |
| `service_completed_successfully` | It ran and exited 0 — for migrations |

```bash
$ docker compose ps
NAME                 IMAGE          STATUS                    PORTS
shop-site-api-1      shop-site-api  Up 2 minutes              0.0.0.0:8080->3000/tcp
shop-site-cache-1    redis:7-alpine Up 2 minutes              6379/tcp
shop-site-db-1       postgres:16    Up 2 minutes (healthy)    5432/tcp
```

`(healthy)` in the status is how you confirm the check is working.

:::tip
Even so, make your app retry. A healthcheck covers startup; it does nothing
about the database restarting at three in the morning. `depends_on` solves
ordering, not resilience.
:::

## Why it works — Compose resolves a dependency graph

`depends_on` describes a graph, and Compose starts services in an order that
respects it, in parallel where it can. Here is that order worked out, from the
file above plus a migration step:

```python
# service -> what it waits for, and how long it takes to become ready
services = {
    "db":      {"needs": {},                                  "ready_after": 6.2},
    "cache":   {"needs": {},                                  "ready_after": 0.6},
    "migrate": {"needs": {"db": "service_healthy"},           "ready_after": 2.1},
    "api":     {"needs": {"db": "service_healthy",
                          "cache": "service_started",
                          "migrate": "service_completed_successfully"},
                                                              "ready_after": 0.2},
    "worker":  {"needs": {"db": "service_healthy"},           "ready_after": 0.3},
}

# Start each service as soon as everything it waits for is ready. Services
# with nothing to wait for all start at once.
started_at, waves = {}, []
remaining = dict(services)
while remaining:
    ready_now = [name for name, s in remaining.items()
                 if all(dep in started_at for dep in s["needs"])]
    if not ready_now:
        raise SystemExit("circular depends_on -- Compose would refuse this file")
    wave = []
    for name in ready_now:
        begins = max((started_at[d] for d in remaining[name]["needs"]), default=0.0)
        started_at[name] = begins + remaining[name]["ready_after"]
        wave.append((name, begins, started_at[name]))
    waves.append(wave)
    for name in ready_now:
        del remaining[name]

for number, wave in enumerate(waves, 1):
    print(f"wave {number} -- starts in parallel:")
    for name, begins, ready in sorted(wave, key=lambda w: w[2]):
        waited = f"waits {begins:.1f}s, " if begins else ""
        print(f"  {name:8} {waited}ready at {ready:.1f}s")

print(f"\nwhole stack ready at {max(started_at.values()):.1f}s")
print(f"sum of every service's own time: "
      f"{sum(s['ready_after'] for s in services.values()):.1f}s")
print("-- less, because independent services start at the same time")
print()
print("Note api waits 8.3s: not for itself, but for migrate, which waited")
print("for db. A dependency chain is as slow as its slowest path.")
```

```output
wave 1 -- starts in parallel:
  cache    ready at 0.6s
  db       ready at 6.2s
wave 2 -- starts in parallel:
  worker   waits 6.2s, ready at 6.5s
  migrate  waits 6.2s, ready at 8.3s
wave 3 -- starts in parallel:
  api      waits 8.3s, ready at 8.5s

whole stack ready at 8.5s
sum of every service's own time: 9.4s
-- less, because independent services start at the same time

Note api waits 8.3s: not for itself, but for migrate, which waited
for db. A dependency chain is as slow as its slowest path.
```

Three things that output makes concrete. `db` and `cache` start simultaneously,
because neither waits for anything. The whole stack is ready sooner than the sum
of its parts, because Compose parallelises what it can. And `api` is held up by
a *chain* — `db`, then `migrate`, then itself — which is why adding a migration
step to a stack makes startup noticeably slower.

:::note
A circular `depends_on` has no valid order at all, and the loop above would hit
that case. Compose detects it and refuses the file rather than deadlocking.
:::

## up, down, and the destructive flag

**What it does.** `up` creates everything; `down` removes it. The difference
between `down` and `down -v` is the one to be careful about.

```bash
$ docker compose down
[+] Running 4/4
 ✔ Container shop-site-api-1    Removed    0.4s
 ✔ Container shop-site-db-1     Removed    0.3s
 ✔ Container shop-site-cache-1  Removed    0.2s
 ✔ Network shop-site_default    Removed    0.1s
$ docker volume ls
DRIVER    VOLUME NAME
local     shop-site_shop-data
```

The volume survived, so `docker compose up -d` brings the database back with its
data. Now the other version:

```bash
$ docker compose down -v
[+] Running 5/5
 ✔ Container shop-site-api-1    Removed    0.4s
 ✔ Container shop-site-db-1     Removed    0.3s
 ✔ Container shop-site-cache-1  Removed    0.2s
 ✔ Volume shop-site_shop-data   Removed    0.0s
 ✔ Network shop-site_default    Removed    0.1s
```

The volume is gone and so is the database. `-v` is genuinely useful for resetting a development environment, and it is
exactly how people destroy one by accident.

:::warning
Never type `down -v` without reading the line twice. The volume is deleted and
there is no recovery.
:::

## Overriding for development

**What it does.** Compose automatically merges `compose.override.yaml` on top of
`compose.yaml`, so local-only settings stay out of the file you commit.

```yaml
# compose.override.yaml -- not committed
services:
  api:
    build:
      target: development
    volumes:
      - .:/app
      - /app/node_modules
    command: npm run dev
    environment:
      LOG_LEVEL: debug
```

```bash
$ docker compose config --services
api
cache
db
$ docker compose config | grep -A2 "command:"
    command:
      - npm
      - run
```

:::tip
`docker compose config` is the command to reach for when something is not
behaving as the file seems to say. It prints the merged, fully resolved
configuration — every override applied, every variable substituted — which is
what Compose is actually acting on.
:::

## Real-world scenarios

**"The app cannot connect to the database, but both containers are up."**

Check the hostname in your connection string against the **service name**, not
the container name. `postgres://...@shop-site-db-1:5432` looks plausible and is
wrong; it should be `@db:5432`. Confirm with
`docker compose exec api getent hosts db`.

**"It works after I restart the app container, but not on first `up`."**

Classic `depends_on` without a healthcheck. The app started before Postgres was
accepting connections, crashed, and by the time you restarted it the database
was ready. Add the healthcheck and `condition: service_healthy`.

**"My changes do not appear after editing the Dockerfile."**

`docker compose up -d` reuses an existing image. Rebuild explicitly:

```bash
$ docker compose up -d --build
```

**"I ran `down -v` and lost my development data."**

There is no recovery; the volume is deleted. Prevent a repeat by taking a dump
before resets, or by using `docker compose stop` when you only want things to
stop running.

**"Compose warns about the `version` key."**

```bash
$ docker compose up -d
WARN[0000] /home/ada/shop-site/compose.yaml: the attribute `version` is obsolete,
it will be ignored, please remove it to avoid potential confusion
```

Delete the line. It has not been needed for years.

**"Two projects conflict with each other."**

Compose prefixes everything with the directory name, so two projects in
differently named folders do not clash — except on **host ports**, which are
shared by the whole machine. Give the second project different left-hand port
numbers.

**"How do I run a one-off command, like a migration?"**

```bash
$ docker compose run --rm api npm run migrate
```

`run` starts a new container for that command; `exec` uses the one already
running. Use `run --rm` for tasks and `exec` for poking at a live service.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Relying on `depends_on` for readiness | The app connects seconds too early and logs `ECONNREFUSED` | A `healthcheck` plus `condition: service_healthy` — and retries in the app |
| Using the container name as a hostname | `shop-site-db-1` looks plausible and does not resolve | Use the service name: `db` |
| Unquoted ports | YAML reads `22:22` as the number 1342 | Always `- "22:22"` |
| `down -v` out of habit | Your volumes, and the data in them, are deleted | `docker compose stop` when you only want things to stop |
| Forgetting `--build` | `up` reuses a stale image and your change does not appear | `docker compose up -d --build` |
| Keeping the `version:` key | Compose warns and ignores it | Delete the line |
| Committing `compose.override.yaml` | Local-only settings reach everyone else | Add it to `.gitignore` |

## Practice

This file starts, but the API logs `ECONNREFUSED` for about ten seconds before
it settles. What is wrong, and what are the two fixes?

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: secret
  api:
    build: .
    ports:
      - "8080:3000"
    environment:
      DATABASE_URL: postgres://postgres:secret@db:5432/postgres
    depends_on:
      - db
```

`depends_on: [db]` waits only for the database **container** to start, not for
Postgres to accept connections — so `api` begins connecting several seconds too
early. The hostname and ports are all correct.

The first fix is in the file: give `db` a healthcheck using `pg_isready` and
change `api` to `depends_on: {db: {condition: service_healthy}}`. The second fix
is in the application: retry the connection with a short backoff. You want both,
because the healthcheck only helps at startup — if the database restarts later,
nothing re-runs `depends_on`, and only the retry logic saves you.

:::keypoints
- Compose creates one network and puts every service on it, so the **service name** is the hostname.
- Only the service reached from outside needs `ports:`. A database needs none.
- `depends_on` waits for the container, not the program. Add a `healthcheck` and `condition: service_healthy`.
- A healthcheck covers startup only — make the application retry as well.
- Quote every port: unquoted `22:22` is read by YAML as a number.
- `down` keeps volumes; `down -v` deletes them, and there is no recovery.
:::
