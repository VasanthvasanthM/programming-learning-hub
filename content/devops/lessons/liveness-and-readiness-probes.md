---
title: Kubernetes liveness and readiness probes — with examples
description: Readiness decides whether a pod gets traffic; liveness decides whether it gets restarted. The manifest fields, the timing arithmetic, and the classic mistakes.
kind: lesson
track: devops
block: E · Kubernetes
order: 37
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A readiness probe decides whether a pod receives traffic, and a liveness probe decides whether it is restarted. Failing readiness removes the pod from its Service; failing liveness kills the container. Use a startup probe for slow starts so liveness does not kill the pod before it is up.
faq:
  - question: What is the difference between liveness and readiness?
    answer: Readiness controls traffic and liveness controls restarts. A pod failing readiness is left alone but removed from the Service; a pod failing liveness is killed and restarted. Mixing them up causes restart loops.
  - question: Should the two probes use the same endpoint?
    answer: No. Readiness may check dependencies such as the database, because without them the pod cannot serve. Liveness must only check that the process is alive, or a database outage will restart every pod in the cluster.
  - question: Why does my pod restart during startup?
    answer: The liveness probe started checking before the application finished booting, so it failed and the container was killed. Add a startup probe, which suspends liveness until the application is up.
  - question: What does a pod show when readiness fails?
    answer: Running with READY 0/1. The container is alive and the Service has removed it from its endpoints, so it receives no traffic. The restart count does not increase, which is how you tell it apart from a liveness failure.
  - question: How long does a failing pod keep getting traffic?
    answer: Up to periodSeconds times failureThreshold, plus the time for endpoints to update. With the defaults that is about 30 seconds, during which requests still arrive and fail.
---

Two probes, two completely different jobs:

- **Readiness** — "should this pod receive traffic?" Failing removes it from its
  Service. The container keeps running.
- **Liveness** — "is this container broken?" Failing **kills and restarts** it.

:::warning
Confusing them is the single most common way to turn a small problem into an
outage, because a liveness probe that checks a dependency will restart every pod
when that dependency has a bad minute.
:::

On this page you will learn how to:

- keep readiness and liveness apart, and why confusing them causes outages
- pick between `httpGet`, `tcpSocket` and `exec`
- compute how long a broken pod keeps receiving traffic
- fix a mystery `CrashLoopBackOff` with a `startupProbe`

:::syntax
```yaml
          readinessProbe:
            httpGet:
              path: /readyz
              port: 3000
            periodSeconds: 5
            failureThreshold: 2
```

Every setting is a number, and together they decide how fast Kubernetes reacts.
:::

## The fields at a glance

| Field | Default | What it does |
| --- | --- | --- |
| `initialDelaySeconds` | 0 | Wait this long before the first check |
| `periodSeconds` | 10 | How often to check |
| `timeoutSeconds` | 1 | How long to wait for a response |
| `failureThreshold` | 3 | Consecutive failures before acting |
| `successThreshold` | 1 | Consecutive successes to be considered healthy again |

:::warning
The `timeoutSeconds` default of 1 second is the one that catches people. An
endpoint that occasionally takes 1.2 seconds is a failing probe.
:::

## The manifest

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: shop-api
  template:
    metadata:
      labels:
        app: shop-api
    spec:
      containers:
        - name: api
          image: shop-api:1.0
          ports:
            - containerPort: 3000

          startupProbe:
            httpGet:
              path: /healthz
              port: 3000
            periodSeconds: 5
            failureThreshold: 30        # allows up to 150s to start

          readinessProbe:
            httpGet:
              path: /readyz
              port: 3000
            periodSeconds: 5
            timeoutSeconds: 3
            failureThreshold: 2

          livenessProbe:
            httpGet:
              path: /healthz
              port: 3000
            periodSeconds: 10
            timeoutSeconds: 3
            failureThreshold: 3
```

Note that the three probes use **two different endpoints**, and that is
deliberate:

| Probe | Endpoint | What it should check |
| --- | --- | --- |
| `startupProbe` | `/healthz` | The process has finished booting |
| `readinessProbe` | `/readyz` | This pod can serve a request **right now** |
| `livenessProbe` | `/healthz` | The process is not wedged |

```bash
$ kubectl get pods
NAME                        READY   STATUS    RESTARTS   AGE
shop-api-7d4b8c9f5d-2xk9p   1/1     Running   0          2m
```

:::note
`READY 1/1` means readiness passes. `RESTARTS 0` means liveness has not failed.
Those are two independent facts in one line.
:::

## The three probe types

**What they do.** How the check is performed.

```yaml
# HTTP -- any 2xx or 3xx is a pass
livenessProbe:
  httpGet:
    path: /healthz
    port: 3000

# TCP -- can a connection be opened at all
readinessProbe:
  tcpSocket:
    port: 5432

# Command -- exit 0 is a pass
livenessProbe:
  exec:
    command: ["sh", "-c", "pg_isready -U postgres"]
```

| Type | Use it for |
| --- | --- |
| `httpGet` | Anything serving HTTP — the usual choice |
| `tcpSocket` | Databases and non-HTTP services |
| `exec` | When only a command can tell, such as `pg_isready` |

:::warning
`exec` is the expensive one. It starts a process inside the container on every
check, so a one-second period means a process a second forever.
:::

## What each failure looks like

**Readiness failing:**

```bash
$ kubectl get pods
NAME                        READY   STATUS    RESTARTS   AGE
shop-api-7d4b8c9f5d-2xk9p   0/1     Running   0          4m
$ kubectl get endpoints shop-api
NAME       ENDPOINTS                            AGE
shop-api   10.244.2.17:3000,10.244.2.18:3000    9m
$ kubectl describe pod shop-api-7d4b8c9f5d-2xk9p | tail -2
  Warning  Unhealthy  30s (x12 over 3m)  kubelet  Readiness probe failed:
           HTTP probe failed with statuscode: 503
```

:::note
`0/1` and `Running`, with zero restarts. The pod is alive and has been removed
from the Service's endpoints — note only two addresses are listed for three pods.
This is the system behaving correctly: a pod that cannot serve is not sent
traffic, and is not killed either.
:::

**Liveness failing:**

```bash
$ kubectl get pods
NAME                        READY   STATUS    RESTARTS      AGE
shop-api-7d4b8c9f5d-2xk9p   0/1     Running   4 (20s ago)   6m
$ kubectl describe pod shop-api-7d4b8c9f5d-2xk9p | tail -3
  Warning  Unhealthy  2m (x9 over 5m)  kubelet  Liveness probe failed:
           Get "http://10.244.1.21:3000/healthz": context deadline exceeded
  Normal   Killing    2m (x3 over 5m)  kubelet  Container api failed liveness
           probe, will be restarted
```

:::tip
The restart count is climbing, and the events say `Killing`. That is the
difference you look for: readiness failures never restart anything.
:::

## Why it works — the timing is arithmetic

Every probe setting is a number, and together they decide exactly how long a
broken pod keeps receiving traffic and how long a slow starter has before it is
killed. Both are worth computing rather than guessing.

```python
def probe_timeline(label, initial_delay, period, timeout, failures):
    """When a probe first acts, worst case."""
    # Worst case: the pod breaks just after a successful check, so a full
    # period elapses before the first failing check.
    detect = initial_delay + period
    for _ in range(failures - 1):
        detect += period
    return {"label": label, "first check": initial_delay,
            "acts after": detect, "worst wait": detect + timeout}

print("How long a broken pod keeps getting traffic (readiness):\n")
settings = [
    ("defaults (period 10, failures 3)",      0, 10, 1, 3),
    ("tuned   (period 5,  failures 2)",       0,  5, 3, 2),
    ("lax     (period 30, failures 3)",       0, 30, 5, 3),
]
for label, delay, period, timeout, failures in settings:
    t = probe_timeline(label, delay, period, timeout, failures)
    print(f"  {label:36} acts after {t['acts after']:>3}s "
          f"(up to {t['worst wait']:>3}s with the timeout)")

print("\nPlus endpoint propagation, typically 1-2s, during which requests")
print("still arrive at the broken pod and fail.\n")

# The startup problem: liveness killing a slow application.
boot_seconds = 45
liveness = {"initial_delay": 0, "period": 10, "failures": 3}
killed_at = liveness["initial_delay"] + liveness["period"] * liveness["failures"]

print("A pod that takes 45s to boot, with liveness period 10 / failures 3:\n")
print(f"  liveness first acts at   {killed_at}s")
print(f"  application is ready at  {boot_seconds}s")
if killed_at < boot_seconds:
    print(f"  -> KILLED at {killed_at}s, {boot_seconds - killed_at}s before it was ready.")
    print("     It restarts, boots again, is killed again: CrashLoopBackOff")
    print("     caused entirely by the probe, not by the application.")

# Two fixes, compared.
startup = {"period": 5, "failures": 30}
print(f"\nFix 1 -- startupProbe period {startup['period']} failures "
      f"{startup['failures']}:")
print(f"  allows up to {startup['period'] * startup['failures']}s to start, "
      f"and liveness does not run until it passes")
print(f"  once started, liveness still reacts within {killed_at}s")

print(f"\nFix 2 -- livenessProbe initialDelaySeconds {boot_seconds + 15}:")
print(f"  also avoids the early kill")
print(f"  but a pod that wedges after starting is not noticed for "
      f"{boot_seconds + 15 + killed_at}s, every restart, forever")
print("\nThat is why startupProbe exists: it buys slow starts time")
print("WITHOUT making liveness permanently slower to react.")
```

```output
How long a broken pod keeps getting traffic (readiness):

  defaults (period 10, failures 3)     acts after  30s (up to  31s with the timeout)
  tuned   (period 5,  failures 2)      acts after  10s (up to  13s with the timeout)
  lax     (period 30, failures 3)      acts after  90s (up to  95s with the timeout)

Plus endpoint propagation, typically 1-2s, during which requests
still arrive at the broken pod and fail.

A pod that takes 45s to boot, with liveness period 10 / failures 3:

  liveness first acts at   30s
  application is ready at  45s
  -> KILLED at 30s, 15s before it was ready.
     It restarts, boots again, is killed again: CrashLoopBackOff
     caused entirely by the probe, not by the application.

Fix 1 -- startupProbe period 5 failures 30:
  allows up to 150s to start, and liveness does not run until it passes
  once started, liveness still reacts within 30s

Fix 2 -- livenessProbe initialDelaySeconds 60:
  also avoids the early kill
  but a pod that wedges after starting is not noticed for 90s, every restart, forever

That is why startupProbe exists: it buys slow starts time
WITHOUT making liveness permanently slower to react.
```

Two conclusions from that output.

The default readiness settings leave a broken pod in rotation for about 30
seconds. For a service behind a load balancer that is often fine; for one
handling payments it is thousands of failed requests. Tightening `periodSeconds`
and `failureThreshold` is the lever, and the cost is more probe traffic and more
sensitivity to a slow response.

:::warning
The startup case is the one that produces mystery crash loops. An application
that takes longer to boot than `period × failureThreshold` is killed before it
can ever pass, restarts, and does the same thing again — a `CrashLoopBackOff`
with nothing wrong with the application at all.
:::

:::tip
`initialDelaySeconds` solves it badly, by making liveness permanently slow to
notice a real problem. `startupProbe` solves it properly: generous time to start,
then normal liveness sensitivity.
:::

## The mistake that causes outages

:::warning
Never check a dependency in a liveness probe.
:::

```yaml
# WRONG -- liveness depends on the database
livenessProbe:
  httpGet:
    path: /readyz          # this endpoint checks the database
    port: 3000
```

When the database has a bad thirty seconds, every pod fails liveness and is
restarted simultaneously. They all come back, all fail again, and you have turned
a brief dependency blip into a cluster-wide crash loop — while also losing every
in-flight request and any chance of serving cached responses.

The correct split:

```yaml
readinessProbe:
  httpGet:
    path: /readyz          # checks the database: cannot serve without it
    port: 3000
livenessProbe:
  httpGet:
    path: /healthz         # checks only that the process responds
    port: 3000
```

`/healthz` should be close to `return 200`. It answers "is this process wedged?"
and nothing else. If the database is down, readiness takes the pods out of
rotation, they stay alive, and when the database returns they are serving again
within one probe period — with no restarts at all.

## Real-world scenarios

**"Pods restart every few minutes with no application errors."**

Liveness is failing. Check `timeoutSeconds` first — the default is 1 second, and
an endpoint that sometimes takes longer under load will fail intermittently. The
events say `context deadline exceeded` when it is a timeout rather than a bad
status code.

**"A deploy causes 30 seconds of errors even with `maxUnavailable: 0`."**

The readiness probe is passing before the application can really serve, so
Kubernetes considers the new pod ready and sends traffic it cannot handle. Make
`/readyz` check what it actually needs — database pool connected, caches warm,
migrations applied — rather than returning 200 unconditionally.

**"`CrashLoopBackOff`, and the application logs look fine."**

Compare boot time with `periodSeconds × failureThreshold` on the liveness probe.
If boot takes longer, the probe is the cause. Add a `startupProbe`.

**"One pod is `0/1` and the others are fine."**

Readiness failing on one pod only, so it is specific to that instance — a lost
database connection, a full disk on that node, or a stuck worker.
`kubectl logs` on that pod, and compare with a healthy one.

**"Rolling restarts never finish."**

New pods never reach ready, so the rollout correctly refuses to continue.
`kubectl describe pod` on a new pod and read the `Unhealthy` events; the
statuscode or the timeout message says which.

**"Should a worker with no HTTP server have probes?"**

Yes, and `exec` is the usual way — a command that checks the queue connection or
a heartbeat file. Without any probe, a wedged worker stays `Running` forever and
nothing notices.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Checking a dependency in liveness | One dependency blip restarts every pod at once, turning 40 seconds into a multi-minute outage | Liveness on `/healthz`, readiness on `/readyz` |
| Leaving `timeoutSeconds` at 1 | Any endpoint that is occasionally slow fails intermittently — events say `context deadline exceeded` | Raise it to about 3 seconds |
| `initialDelaySeconds` for a slow start | Liveness becomes permanently slow to notice a real wedge | A `startupProbe`, which buys time only at boot |
| A readiness endpoint that always returns 200 | The pod reports ready before it can serve, defeating a zero-downtime rollout | Check the pool, the caches, the migrations |
| No probes at all | The pod is ready the instant the process starts, and a wedged process is never restarted | Add at least readiness; `exec` works for a worker |
| An `exec` probe with a short period | A new process inside the container every second, forever | Lengthen `periodSeconds`, or use `httpGet` |

## Practice

A pod's `/readyz` checks the database, and the team has used the same path for
both liveness and readiness. The database is briefly unreachable for 40 seconds.
With `periodSeconds: 10` and `failureThreshold: 3` on both, what happens — and
what should have happened?

**What happens:** at about 30 seconds both probes have failed three times.
Readiness removes every pod from the Service, which is correct. Liveness kills
every container at the same moment, which is not — so when the database returns
at 40 seconds, the pods are mid-restart rather than ready to serve. They boot,
and if boot takes longer than 30 seconds the liveness probe kills them again. A
40-second dependency blip becomes a multi-minute outage.

**What should have happened:** liveness points at `/healthz`, which only confirms
the process responds. Readiness takes the pods out of rotation at 30 seconds, the
containers keep running, and within one probe period of the database returning
they are serving again. Zero restarts, and the outage lasts exactly as long as
the dependency problem did.

:::tip
The general rule worth carrying: readiness may depend on the world; liveness may
only depend on the process.
:::

:::keypoints
- Readiness asks "should this pod get traffic?" and removes it from the Service. Liveness asks "is this container broken?" and restarts it.
- Readiness may depend on the world; liveness may only depend on the process.
- A liveness probe that checks a dependency restarts **every** pod when that dependency has a bad minute.
- `timeoutSeconds` defaults to **1 second** — an endpoint that occasionally takes 1.2 seconds is a failing probe.
- The defaults leave a broken pod in rotation for about 30 seconds; tighten `periodSeconds` and `failureThreshold` when that matters.
- Use `startupProbe` for a slow boot, not `initialDelaySeconds` — the latter makes liveness permanently slow to react.
:::
