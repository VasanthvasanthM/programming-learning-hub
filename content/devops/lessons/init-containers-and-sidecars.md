---
title: Kubernetes init containers and sidecars — with examples
description: Init containers run to completion before your app starts; sidecars run alongside it. The manifest, the startup order, and how each one fails.
kind: lesson
track: devops
block: E · Kubernetes
order: 39
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An init container runs to completion before the main containers start, one after another, and is the right place to wait for a dependency or run a migration. A sidecar runs alongside the application for as long as it lives, sharing the pod network and volumes.
faq:
  - question: What is the difference between an init container and a sidecar?
    answer: An init container runs first and must exit successfully before the app starts, so it is for setup. A sidecar runs at the same time as the app for the pod's whole life, so it is for ongoing work like shipping logs or proxying traffic.
  - question: Do init containers run in parallel?
    answer: No, they run strictly one after another in the order written, and each must exit zero before the next begins. Main containers, by contrast, all start together once the init containers have finished.
  - question: What happens if an init container fails?
    answer: Kubernetes restarts it according to the pod restart policy and the main containers never start. The pod sits in Init with a count showing how far it got, which is how you tell an init failure from an application failure.
  - question: Why does my pod stay in Init forever?
    answer: Almost always an init container waiting for something that will never arrive, such as a service name that does not resolve. Check its logs with kubectl logs pod -c the-init-container-name.
  - question: Should I use an init container to run database migrations?
    answer: It works for a single replica, but with several replicas every pod runs it at once. A Job that runs before the rollout is usually the safer choice, with the init container only waiting for the migration to be finished.
---

A pod can hold more containers than just your application, and they come in two
shapes with completely different lifetimes:

- **Init containers** run **before** the app, one at a time, and must each exit
  successfully. For setup: wait for a dependency, fetch a config file, fix
  permissions.
- **Sidecars** run **alongside** the app for as long as the pod lives. For
  ongoing work: ship logs, proxy traffic, refresh a credential.

On this page you will learn how to:

- tell init containers from sidecars by their lifetime
- read `Init:0/2` and find which container you are waiting on
- use the native sidecar form, and why a plain one breaks a Job
- work out what an extra init container costs on every pod start

:::syntax
```yaml
  initContainers:
    - name: wait-for-db
      image: busybox:1.36
      command: ["sh", "-c", "until nc -z shop-db 5432; do sleep 2; done"]
```

Add `restartPolicy: Always` to the same block and it becomes a **sidecar**.
:::

## The fields at a glance

| Field | What it does |
| --- | --- |
| `spec.initContainers` | A list, run in order, each to completion |
| `spec.containers` | The main containers, all started together |
| `restartPolicy: Always` on an init container | Makes it a **sidecar** (native, since 1.29) |
| `spec.volumes` | Shared between every container in the pod |
| `kubectl logs <pod> -c <container>` | Logs of one named container |

## Init containers

**What they do.** Run to completion, in order, before any main container starts.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-api
spec:
  replicas: 1
  selector:
    matchLabels:
      app: shop-api
  template:
    metadata:
      labels:
        app: shop-api
    spec:
      initContainers:
        - name: wait-for-db
          image: busybox:1.36
          command: ["sh", "-c", "until nc -z shop-db 5432; do echo waiting; sleep 2; done"]

        - name: fix-permissions
          image: busybox:1.36
          command: ["sh", "-c", "chown -R 1000:1000 /data"]
          volumeMounts:
            - name: data
              mountPath: /data

      containers:
        - name: api
          image: shop-api:1.0
          ports:
            - containerPort: 3000
          volumeMounts:
            - name: data
              mountPath: /data

      volumes:
        - name: data
          emptyDir: {}
```

```bash
$ kubectl apply -f deployment.yaml
deployment.apps/shop-api created
$ kubectl get pods -w
NAME                        READY   STATUS     RESTARTS   AGE
shop-api-7d4b8c9f5d-2xk9p   0/1     Init:0/2   0          2s
shop-api-7d4b8c9f5d-2xk9p   0/1     Init:1/2   0          9s
shop-api-7d4b8c9f5d-2xk9p   0/1     PodInitializing   0    11s
shop-api-7d4b8c9f5d-2xk9p   1/1     Running    0          13s
```

:::tip
`Init:0/2` then `Init:1/2` is the status to read — it counts how many init
containers have finished. That alone tells you which one you are waiting on.
:::

```bash
$ kubectl logs shop-api-7d4b8c9f5d-2xk9p -c wait-for-db
waiting
waiting
waiting
```

:::warning
`-c` is required for init containers, because plain `kubectl logs` looks at the
main container, which has not started.
:::

:::note
Why use one at all? Because the setup work does not belong in your application
image. The `busybox` container that waits for the database has `nc` in it; your
application image does not need to, and should not grow a shell and a netcat just
for startup.
:::

## The classic uses

| Task | Why an init container |
| --- | --- |
| Wait for a dependency | Keeps retry logic out of the application |
| Run a schema migration | Happens once, before any app container serves |
| Fetch configuration or secrets | Writes into a shared `emptyDir` |
| Fix volume ownership | Needs root; the app then runs unprivileged |
| Clone a git repository | Tools stay out of the runtime image |

The ownership one is worth seeing, because it is the standard way to run as
non-root while still owning a mounted volume:

```yaml
initContainers:
  - name: fix-permissions
    image: busybox:1.36
    command: ["sh", "-c", "chown -R 1000:1000 /data"]
    securityContext:
      runAsUser: 0            # root, briefly, for this one job
    volumeMounts:
      - name: data
        mountPath: /data
containers:
  - name: api
    image: shop-api:1.0
    securityContext:
      runAsUser: 1000         # the app itself is never root
      runAsNonRoot: true
```

## Sidecars

**What they do.** Run for the pod's whole life, sharing its network and volumes.

The old way was simply a second entry in `containers:`. Since Kubernetes 1.29
there is a proper form — an **init container with `restartPolicy: Always`** —
which starts before the app and keeps running:

```yaml
spec:
  initContainers:
    - name: log-shipper
      image: fluent-bit:3.1
      restartPolicy: Always        # this makes it a sidecar
      volumeMounts:
        - name: logs
          mountPath: /var/log/app
  containers:
    - name: api
      image: shop-api:1.0
      volumeMounts:
        - name: logs
          mountPath: /var/log/app
  volumes:
    - name: logs
      emptyDir: {}
```

```bash
$ kubectl get pod shop-api-7d4b8c9f5d-2xk9p
NAME                        READY   STATUS    RESTARTS   AGE
shop-api-7d4b8c9f5d-2xk9p   2/2     Running   0          1m
$ kubectl logs shop-api-7d4b8c9f5d-2xk9p -c log-shipper | head -2
[info] [fluent-bit] version=3.1.4
[info] [input:tail] watching /var/log/app/*.log
```

The new form solves a real and annoying problem: with a plain second container a
sidecar never exits, so a Job with a sidecar never completes and
`kubectl get pods` shows it running forever. A native sidecar is terminated
automatically when the main containers finish.

| | Plain second container | Native sidecar |
| --- | --- | --- |
| Starts before the app | No, all together | Yes |
| Terminated when the app finishes | No | Yes |
| Works in a Job | Blocks completion | Yes |
| Shutdown order guaranteed | No | Yes, after the app |

## Why it works — init is sequential, containers are parallel

The startup arithmetic follows from one rule: **init containers run one at a
time to completion; main containers all start at once.** That makes pod startup
the *sum* of the init containers plus the *slowest* main container.

```python
# The deployment above, plus a third init container that fetches config --
# so the effect of adding one is visible.
init_containers = [
    ("wait-for-db",      8.0),
    ("fix-permissions",  1.2),
    ("fetch-config",     2.4),
]
main_containers = [
    ("api",              3.0),
    ("log-shipper",      0.8),
    ("metrics-exporter", 1.1),
]

print("init containers run IN ORDER, each to completion:")
elapsed = 0.0
for name, seconds in init_containers:
    start = elapsed
    elapsed += seconds
    print(f"  {name:18} starts {start:>5.1f}s  finishes {elapsed:>5.1f}s")

init_total = elapsed
print(f"\n  all init containers done at {init_total:.1f}s\n")

print("main containers all start together at that moment:")
for name, seconds in main_containers:
    print(f"  {name:18} starts {init_total:>5.1f}s  ready at {init_total + seconds:>5.1f}s")

slowest = max(seconds for _, seconds in main_containers)
print(f"\npod is Running at {init_total + slowest:.1f}s")
print()
print(f"  sum of init containers      {init_total:>5.1f}s   (sequential)")
print(f"  slowest main container      {slowest:>5.1f}s   (parallel)")
print(f"  sum of ALL containers       "
      f"{init_total + sum(s for _, s in main_containers):>5.1f}s   "
      f"<- what it would be if nothing overlapped")
print()
print("So an extra init container always costs its full time, while an")
print("extra sidecar costs nothing unless it is the slowest one.")
print()

# And the reason a hung init container is so visible.
print("If wait-for-db never succeeds:")
print("  status stays Init:0/3 forever")
print("  fix-permissions and fetch-config never run")
print("  the api container is never created, so kubectl logs shows nothing")
print("  -> always pass -c <init-container> to see why")
```

```output
init containers run IN ORDER, each to completion:
  wait-for-db        starts   0.0s  finishes   8.0s
  fix-permissions    starts   8.0s  finishes   9.2s
  fetch-config       starts   9.2s  finishes  11.6s

  all init containers done at 11.6s

main containers all start together at that moment:
  api                starts  11.6s  ready at  14.6s
  log-shipper        starts  11.6s  ready at  12.4s
  metrics-exporter   starts  11.6s  ready at  12.7s

pod is Running at 14.6s

  sum of init containers       11.6s   (sequential)
  slowest main container        3.0s   (parallel)
  sum of ALL containers        16.5s   <- what it would be if nothing overlapped

So an extra init container always costs its full time, while an
extra sidecar costs nothing unless it is the slowest one.

If wait-for-db never succeeds:
  status stays Init:0/3 forever
  fix-permissions and fetch-config never run
  the api container is never created, so kubectl logs shows nothing
  -> always pass -c <init-container> to see why
```

:::warning
Init containers are pure added latency, because they are sequential and nothing
overlaps them — so one that waits eight seconds adds eight seconds to every pod
start, on every rollout and every scale-up. A sidecar costs nothing unless it is
slower than your application.
:::

:::tip
That is the argument for keeping init containers short, and for not using one
where a readiness probe would do: a readiness probe lets the pod start and simply
withholds traffic, which is cheaper than refusing to start at all.
:::

## What this looks like when it breaks

**Stuck in `Init`.**

```bash
$ kubectl get pods
NAME                        READY   STATUS     RESTARTS   AGE
shop-api-7d4b8c9f5d-2xk9p   0/1     Init:0/2   0          8m
$ kubectl logs shop-api-7d4b8c9f5d-2xk9p -c wait-for-db | tail -2
waiting
waiting
```

The first init container is waiting for something that is not coming. Check the
name it is waiting on — `shop-db` here — against `kubectl get svc`.

:::warning
A Service that does not exist, or one with no endpoints, produces exactly this
and will wait forever.
:::

**`Init:Error` or `Init:CrashLoopBackOff`.**

```bash
$ kubectl get pods
NAME                        READY   STATUS                  RESTARTS   AGE
shop-api-7d4b8c9f5d-2xk9p   0/1     Init:CrashLoopBackOff   4          3m
$ kubectl logs shop-api-7d4b8c9f5d-2xk9p -c fix-permissions --previous
chown: /data: Operation not permitted
```

The init container ran and failed. Here it needs root and the pod's
`securityContext` forbids it — so the container needs its own
`securityContext: {runAsUser: 0}`, as in the example above.

**`kubectl logs` shows nothing at all** because the main container was never
created. Always name the init container with `-c`.

## Real-world scenarios

**"Every pod takes 40 seconds to start since we added the migration."**

The init container runs on **every** pod, including every scale-up, and it is
sequential. If the migration is already applied it still pays the startup cost
of the container and the connection. Move the migration to a Job that runs once
before the rollout, and leave only a fast "is the schema at the right version?"
check in the init container.

**"Three replicas all ran the migration at once and two failed."**

Expected — an init container runs per pod, not per deployment. Database
migrations need exactly-once semantics, which a Job with `completions: 1`
provides and an init container cannot.

**"Our Job never completes."**

A plain sidecar container that never exits keeps the pod alive, so the Job waits
forever. Convert it to a native sidecar with `restartPolicy: Always` under
`initContainers`, and Kubernetes terminates it when the main container finishes.

**"The sidecar started after the app and missed the first logs."**

That is the ordering problem the native sidecar form fixes. As a plain
`containers` entry there is no guaranteed order; as an init container with
`restartPolicy: Always` it is running before the application starts.

**"Can an init container talk to the main container?"**

No — the main container is not running yet. They share volumes and the network
namespace, so the usual pattern is for the init container to write a file into an
`emptyDir` that the app then reads.

**"We need to wait for three services, not one."**

Either one init container that loops over all three, or three init containers.
Prefer one: three containers means three image pulls and three container
startups, and they run sequentially anyway.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A migration in an init container with several replicas | Every pod runs it simultaneously and most fail | A Job with `completions: 1`, before the rollout |
| A long wait in an init container | Sequential and unavoidable, paid on every pod start and every scale-up | A readiness probe, which lets the pod start and withholds traffic |
| Forgetting `-c` with `kubectl logs` | You get nothing at all, because the main container was never created | Name the init container |
| A plain sidecar in a Job | The sidecar never exits, so the Job never finishes | `restartPolicy: Always` under `initContainers` |
| Setup tools in the application image | A shell and a netcat ship to production for the sake of startup | An init container with `busybox` |
| Assuming init containers run in parallel | Three five-second waits take fifteen seconds | They are strictly sequential; loop inside one instead |

## Practice

A pod has two init containers taking 5s and 3s, and two main containers taking
4s and 1s. How long until the pod is `Running`, and what would adding a third
sidecar taking 2s change?

The init containers are sequential, so 5 + 3 = **8 seconds**. The main
containers then start together, so the pod is `Running` at 8 + 4 = **12
seconds**, limited by the slower of the two.

Adding a sidecar that takes 2 seconds changes **nothing** — it starts alongside
the others and is ready at 10 seconds, well before the 4-second container. But
adding a third *init* container taking 2 seconds would push everything to 14
seconds, because it is pure sequential cost.

:::tip
That asymmetry is the thing to carry: moving work from an init container into a
sidecar, or into a readiness probe, is usually free, while adding init containers
is never free.
:::

:::keypoints
- Init containers run **before** the app, one at a time, each to completion. Sidecars run alongside it for the pod's whole life.
- `Init:0/2` counts how many have finished, which tells you which one you are waiting on.
- `kubectl logs` needs `-c <container>` for an init container — the main one does not exist yet.
- Pod startup is the **sum** of the init containers plus the **slowest** main container, so an init container is pure added latency.
- A native sidecar is an init container with `restartPolicy: Always`: it starts first and is terminated when the app finishes.
- A migration in an init container runs once per **pod**, not per deployment. Use a Job for exactly-once work.
:::
