---
title: Docker networks and port mapping — commands with examples
description: What -p 8080:3000 really does, why containers reach each other by name, and how to fix port already allocated. Commands with real examples.
kind: lesson
track: devops
block: C · Docker
order: 19
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Containers on the same user-defined network reach each other by container name on the container port, with no -p at all. The -p flag is only for reaching a container from outside Docker, and it reads host port first, container port second.
faq:
  - question: Which way round is -p 8080:3000?
    answer: Host first, container second. Port 8080 on your machine forwards to port 3000 inside the container. Getting it backwards is the most common Docker mistake there is.
  - question: How does one container talk to another?
    answer: Put both on the same user-defined network and use the container name as the hostname. Docker runs a DNS server that resolves those names, so your app connects to db:5432 with no port mapping needed.
  - question: Why does localhost not work from inside a container?
    answer: Because localhost inside a container means that container, not your machine. To reach another container use its name; to reach your host from a container use host.docker.internal on macOS and Windows.
  - question: Do I need -p for my database?
    answer: No, and you should not. The application reaches it over the Docker network by name. Publishing a database port exposes it to your whole machine and sometimes the network beyond it.
  - question: What is the difference between the default bridge and a network I create?
    answer: The default bridge has no DNS, so containers can only reach each other by IP address. A user-defined network gives you name resolution, which is why every real setup creates its own network.
---

Two separate things get confused here, and keeping them apart solves most Docker
networking problems:

- **Container to container** — handled by a Docker network and container names.
  No `-p` involved.
- **Outside world to container** — handled by `-p`. Only needed for things
  people or other machines connect to.

A database needs the first and not the second.

On this page you will learn how to:

- keep "container to container" and "outside world to container" apart
- get `-p` the right way round, and confirm it with `docker port`
- use container names as hostnames, and why the default bridge cannot
- avoid publishing a database to the internet

:::syntax
```bash
docker run -p <host>:<container> <image>
docker network create <name>
docker run --network <name> --name <name-other-containers-use> <image>
```

Host port on the left, container port on the right. Containers find each other
by name, with no `-p` at all.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `docker network create <name>` | Make a network with DNS |
| `docker network ls` | List networks |
| `docker network inspect <name>` | Which containers are on it, and their IPs |
| `docker network connect <net> <container>` | Attach a running container |
| `docker run --network <name>` | Start a container on that network |
| `docker run -p 8080:3000` | Publish container port 3000 as host port 8080 |
| `docker run -p 127.0.0.1:8080:3000` | Publish it to this machine only |
| `docker port <container>` | Show what is published |

## -p — host first, container second

**What it does.** Forwards a port on your machine to a port inside the
container.

```bash
$ docker run --name web -d -p 8080:3000 shop-api:1.0
$ docker port web
3000/tcp -> 0.0.0.0:8080
$ curl -s localhost:8080/health
{"status":"ok"}
```

```text
   -p 8080:3000
      |    |
      |    +--- the port INSIDE the container (what your program listens on)
      +-------- the port on YOUR MACHINE (what you type in a browser)
```

:::warning
Get this backwards and nothing works. `-p 3000:8080` would forward host port
3000 to container port 8080, where nothing is listening.
:::

```bash
$ docker run --name web -d -p 3000:8080 shop-api:1.0
$ curl -s --max-time 3 localhost:3000/health
curl: (52) Empty reply from server
```

The container is running and healthy; you are knocking on the wrong door.
`docker port` is the quickest way to confirm which way round you have it.

| Form | What it does |
| --- | --- |
| `-p 8080:3000` | Host 8080 to container 3000, reachable from anywhere |
| `-p 127.0.0.1:8080:3000` | Same, but only from this machine |
| `-p 3000` | Container 3000 to a **random** free host port |
| `-P` | Publish every `EXPOSE`d port to random host ports |

:::warning
Use `127.0.0.1:` on anything that is not meant to be public. Plain
`-p 5432:5432` on a cloud server publishes your database to the internet, and
Docker's rules sit *below* most firewall configurations, so `ufw` will often not
save you.
:::

## docker network create — let containers find each other

**What it does.** Creates a network with a built-in DNS server, so containers
on it can use each other's names as hostnames.

```bash
$ docker network create shop-net
f4a8c2e6b1d93847a5c7e9f1b3d5a7c9e1f3b5d7a9c1e3f5b7d9a1c3e5f7b9d1
$ docker network ls
NETWORK ID     NAME       DRIVER    SCOPE
a1b2c3d4e5f6   bridge     bridge    local
f4a8c2e6b1d9   shop-net   bridge    local
b2c3d4e5f6a7   host       host      local
c3d4e5f6a7b8   none       null      local
```

Now run both services on it. **Note that the database publishes no ports at
all:**

```bash
$ docker run --name db -d --network shop-net \
    -e POSTGRES_PASSWORD=secret postgres:16
$ docker run --name api -d --network shop-net \
    -p 8080:3000 \
    -e DATABASE_URL=postgres://postgres:secret@db:5432/postgres \
    shop-api:1.0
```

The API reaches the database at the hostname **`db`** — the container's name —
on port **5432**, the port inside the container. No `-p` was needed for that,
because both containers are on the same network.

```bash
$ docker exec api getent hosts db
172.18.0.2       db
$ docker exec api sh -c "nc -z db 5432 && echo reachable"
reachable
```

:::note
Docker's DNS resolved `db` to its address on that network. That address is
assigned by Docker and can change when a container restarts — which is exactly
why you use the name rather than the IP.
:::

## The default bridge has no DNS

**What it does.** Containers started without `--network` land on a network
called `bridge`, which does **not** resolve names.

```bash
$ docker run --name db2 -d -e POSTGRES_PASSWORD=secret postgres:16
$ docker run --name api2 -d shop-api:1.0
$ docker exec api2 getent hosts db2
$ docker exec api2 ping -c1 db2
ping: db2: Name or service not known
```

Empty output and a failed lookup. The containers can reach each other by IP
address, but IPs change, so this is never what you want.

:::tip
Always create a network. It is one command, and it is the difference between
`db:5432` working and not.
:::

## docker network inspect — see who is on it

**What it does.** Shows the containers attached to a network and their
addresses.

```bash
$ docker network inspect shop-net --format '{{json .Containers}}' | python -m json.tool
{
    "b2c3d4e5f6a7": {
        "Name": "api",
        "IPv4Address": "172.18.0.3/16"
    },
    "a1b2c3d4e5f6": {
        "Name": "db",
        "IPv4Address": "172.18.0.2/16"
    }
}
```

:::tip
This is the first command to run when one container cannot reach another: if the
other container is not listed, they are on different networks and no amount of
hostname fiddling will help.
:::

```bash
$ docker network connect shop-net api2
$ docker exec api2 getent hosts db
172.18.0.2       db
```

`network connect` attaches a running container without restarting it, which is
useful for debugging.

## Why it works — two ports, two audiences

The thing to hold on to is that the container port and the host port serve
different audiences, and mixing them up produces every error on this page.

```text
   your machine                     Docker network "shop-net"
   ------------                     -------------------------

   browser -> localhost:8080 --+
                               |
                            [ -p 8080:3000 ]
                               |
                               v
                        +-------------+          +-------------+
                        |  api        |  db:5432 |  db         |
                        |  listens    |--------->|  listens    |
                        |  on 3000    |          |  on 5432    |
                        +-------------+          +-------------+
                                                  no -p at all

   From OUTSIDE: use the host port.      8080
   From ANOTHER CONTAINER: use the
   container name and container port.    db:5432
```

Now the part that actually bites — **host ports are a shared, finite resource
and container ports are not.** Here are four services checked for conflicts:

```python
# Each service: the port it listens on inside its container, and the host
# port it asks to publish (None means it publishes nothing).
services = {
    "api":      {"container": 3000, "host": 8080},
    "admin":    {"container": 3000, "host": 8081},
    "db":       {"container": 5432, "host": None},
    "cache":    {"container": 6379, "host": None},
    "reports":  {"container": 3000, "host": 8080},   # clashes with api
}

taken, conflicts = {}, []
for name, ports in services.items():
    host = ports["host"]
    if host is None:
        continue
    if host in taken:
        conflicts.append((name, host, taken[host]))
    else:
        taken[host] = name

print("container ports -- private to each container, so duplicates are fine:")
for name, ports in services.items():
    sharers = [n for n, p in services.items()
               if p["container"] == ports["container"] and n != name]
    note = f"also used by {', '.join(sharers)}" if sharers else "unique"
    print(f"  {name:9} :{ports['container']:<5} {note}")

print("\nhost ports -- shared by the whole machine:")
for name, ports in services.items():
    host = ports["host"]
    print(f"  {name:9} {('-> ' + str(host)) if host else 'not published':<16}"
          f"{'reachable from outside' if host else 'reachable only by container name'}")

print(f"\n{len(conflicts)} conflict(s):")
for name, host, holder in conflicts:
    print(f"  {name} wants host port {host}, already held by {holder}")
    print(f"      -> Error: port is already allocated")

free = next(p for p in range(8080, 8200) if p not in taken)
print(f"\nthree services listen on 3000 with no problem at all,")
print(f"because a container port is private. The only scarce thing is the")
print(f"host port -- give reports {free} and the conflict is gone.")
```

```output
container ports -- private to each container, so duplicates are fine:
  api       :3000  also used by admin, reports
  admin     :3000  also used by api, reports
  db        :5432  unique
  cache     :6379  unique
  reports   :3000  also used by api, admin

host ports -- shared by the whole machine:
  api       -> 8080         reachable from outside
  admin     -> 8081         reachable from outside
  db        not published   reachable only by container name
  cache     not published   reachable only by container name
  reports   -> 8080         reachable from outside

1 conflict(s):
  reports wants host port 8080, already held by api
      -> Error: port is already allocated

three services listen on 3000 with no problem at all,
because a container port is private. The only scarce thing is the
host port -- give reports 8082 and the conflict is gone.
```

Three containers listening on port 3000 is completely fine, because each one has
its own network namespace.

:::tip
The host port is the only thing that can clash — so when you hit "port is
already allocated", the fix is always on the left of the colon.
:::

## What this looks like when it breaks

**The host port is taken.**

```bash
$ docker run -d -p 8080:3000 shop-api:1.0
docker: Error response from daemon: driver failed programming external
connectivity on endpoint busy_curie: Bind for 0.0.0.0:8080 failed:
port is already allocated.
```

Find the holder, which is usually a container you forgot:

```bash
$ docker ps --filter publish=8080
CONTAINER ID   IMAGE          PORTS                    NAMES
e5f6a7b8c9d0   shop-api:1.0   0.0.0.0:8080->3000/tcp   old-api
```

**The container cannot reach the database.**

```bash
$ docker logs api
Error: getaddrinfo ENOTFOUND db
```

The name did not resolve. Either they are on different networks, or they are on
the default bridge which has no DNS. `docker network inspect shop-net` tells you
which.

**`localhost` from inside the container.**

```bash
$ docker exec api curl -s --max-time 3 http://localhost:5432
curl: (7) Failed to connect to localhost port 5432: Connection refused
```

:::warning
Inside a container, `localhost` means *that container*. The database is a
different container, so it is `db:5432`. This is the second most common
networking mistake after the port order.
:::

**Reaching your own machine from a container.**

```bash
$ docker exec api curl -s http://host.docker.internal:5000/health
{"status":"ok"}
```

`host.docker.internal` works on Docker Desktop for macOS and Windows. On Linux
you must add it yourself:

```bash
$ docker run --add-host=host.docker.internal:host-gateway ...
```

## Real-world scenarios

**"It works with `docker run -p` but not in compose."**

Compose creates a network for you and puts every service on it, so services
reach each other by **service name** — which is usually what the `db` hostname
in your connection string should be. Check that the name in your connection
string matches the service key in the compose file, not the container name.

**"My database is on the internet."**

You published it with `-p 5432:5432` on a public server. Remove the mapping
entirely — the application reaches it over the Docker network — or bind it to
loopback with `-p 127.0.0.1:5432:5432` if you need it for a local tool. Do not
rely on `ufw`: Docker writes its own firewall rules and commonly bypasses it.

**"Two projects both want port 8080."**

Give them different host ports and leave the container ports alone:
`-p 8080:3000` and `-p 8081:3000`. The applications inside need no changes at
all.

**"A container got a different IP after a restart and my config broke."**

Never put a container IP in configuration. Use the name; Docker's DNS follows
the container wherever it moves.

**"How do I completely isolate a container from the network?"**

```bash
$ docker run --network none --name sandbox -d alpine:3.20 sleep 3600
$ docker exec sandbox ping -c1 1.1.1.1
ping: sendto: Network unreachable
```

`--network none` gives it no networking at all, which is a sensible default for
anything that only processes files.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reversing `-p` | The container is healthy and you get "Empty reply from server" | Host first, container second. `docker port <name>` confirms it |
| Relying on the default bridge | Names do not resolve: `getaddrinfo ENOTFOUND db` | `docker network create`, and run both containers on it |
| `localhost` to reach another container | It means the container itself, so the connection is refused | Use the other container's name: `db:5432` |
| Publishing a database port | `-p 5432:5432` on a public server exposes it to the internet | Remove the mapping, or bind to `127.0.0.1:` |
| Container IPs in configuration | They change on restart and the config breaks | Use names |
| Trusting your firewall over a published port | Docker writes its own rules and usually bypasses `ufw` | Do not publish it in the first place |

## Practice

An application container cannot reach its database. You run:

```bash
$ docker ps --format "table {{.Names}}\t{{.Ports}}"
NAMES   PORTS
api     0.0.0.0:8080->3000/tcp
db      5432/tcp
$ docker exec api getent hosts db
$
```

What is wrong, and which command confirms it?

The empty `getent hosts` output means the name `db` did not resolve. Note what
is *not* the problem: `db` showing `5432/tcp` without a `0.0.0.0->` mapping is
correct and expected — a database should not publish a port.

The cause is that the two containers are not on the same user-defined network.
Confirm it with `docker inspect api --format '{{json .NetworkSettings.Networks}}'`
and the same for `db`; if one says `bridge` and the other says `shop-net`, or
both say `bridge`, there is your answer. The fix is to create a network and run
both on it, or attach the stray one with `docker network connect shop-net db`.

:::keypoints
- `-p host:container`. Reverse it and you knock on a door nothing is listening behind.
- A container port is private, so three containers can all listen on 3000. Only the **host** port can clash.
- A user-defined network gives you DNS, so `db:5432` works. The default `bridge` does not resolve names.
- Inside a container, `localhost` means *that container* — the second most common networking mistake.
- A database needs no `-p` when the application is on the same network. Publishing it is a real exposure.
- Never put a container IP in configuration; Docker's DNS follows the container wherever it moves.
:::
