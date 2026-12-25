---
title: Kubernetes autoscaling — HPA manifest and commands
description: How the Horizontal Pod Autoscaler decides a replica count, the formula it uses, why requests must be set, and how to stop it flapping.
kind: lesson
track: devops
block: E · Kubernetes
order: 38
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: The Horizontal Pod Autoscaler changes the replica count to keep a metric near a target. It multiplies the current replicas by current usage over target usage and rounds up, within your min and max. CPU targets are a percentage of the request, so an HPA does nothing useful without resource requests set.
faq:
  - question: Why does my HPA show targets as unknown?
    answer: Either metrics-server is not installed, so there are no metrics at all, or the pods have no CPU request. A CPU target is a percentage of the request, so with no request there is nothing to take a percentage of.
  - question: What formula does the HPA use?
    answer: Desired replicas equals current replicas multiplied by current metric over target metric, rounded up, then clamped to minReplicas and maxReplicas. It ignores changes within a 10 percent tolerance to avoid reacting to noise.
  - question: Why does it scale up quickly but down slowly?
    answer: Because scaling down uses a five-minute stabilisation window by default, taking the highest recommendation in that period. Scaling up is cheap and scaling down risks removing capacity you are about to need.
  - question: Can it scale to zero?
    answer: Not with a standard HPA, whose minimum is one. Scaling to zero needs an event-driven autoscaler such as KEDA, or a serverless platform built on top of Kubernetes.
  - question: What is the difference between the HPA and the cluster autoscaler?
    answer: The HPA adds pods; the cluster autoscaler adds nodes. If the HPA asks for more pods than fit, they stay Pending until the cluster autoscaler adds a node, so the two are usually run together.
---

The Horizontal Pod Autoscaler changes `replicas` on your Deployment to keep a
metric near a target. "Horizontal" means more pods, not bigger ones.

It is mostly arithmetic, and knowing the formula explains every surprising thing
it does.

On this page you will learn how to:

- satisfy the two prerequisites, and diagnose `<unknown>/70%`
- see why the CPU **request** silently sets your scaling point
- apply the one formula that explains every decision the HPA makes
- tune `behavior`, and recognise flapping before you cause it

:::syntax
```yaml
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
```

`averageUtilization` is a percentage of the **request**, not of a core.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl apply -f hpa.yaml` | Create or update an autoscaler |
| `kubectl get hpa` | Current metric against target, and replica count |
| `kubectl describe hpa <name>` | The decisions it has made, with reasons |
| `kubectl top pods` | Current CPU and memory per pod |
| `kubectl autoscale deploy/<name> --min=2 --max=10 --cpu-percent=70` | Create one quickly |
| `kubectl get hpa <name> -o yaml` | The full object, including conditions |

## It needs two things before it works

**metrics-server must be installed**, because the HPA reads metrics from the
metrics API and nothing provides that by default:

```bash
$ kubectl top pods
error: Metrics API not available
$ kubectl get deploy metrics-server -n kube-system
Error from server (NotFound): deployments.apps "metrics-server" not found
```

**And your pods must have CPU requests.** A CPU target is a *percentage of the
request*, so with no request there is no denominator:

```bash
$ kubectl get hpa shop-api
NAME       REFERENCE             TARGETS              MINPODS   MAXPODS   REPLICAS
shop-api   Deployment/shop-api   <unknown>/70%        2         10        3
$ kubectl describe hpa shop-api | grep -A2 Warning
  Warning  FailedGetResourceMetric  12s  horizontal-pod-autoscaler
           failed to get cpu utilization: missing request for cpu in container api
```

:::tip
`<unknown>` is almost always one of those two causes. `kubectl top pods`
distinguishes them: an error means no metrics-server, working output means the
request is missing.
:::

## The manifest

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: shop-api
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: shop-api
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Percent
          value: 50
          periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
        - type: Percent
          value: 100
          periodSeconds: 30
```

```bash
$ kubectl apply -f hpa.yaml
horizontalpodautoscaler.autoscaling/shop-api created
$ kubectl get hpa
NAME       REFERENCE             TARGETS         MINPODS   MAXPODS   REPLICAS   AGE
shop-api   Deployment/shop-api   42%/70%         2         10        3          45s
```

| Field | What it does |
| --- | --- |
| `scaleTargetRef` | Which Deployment to scale |
| `minReplicas` / `maxReplicas` | The bounds it may never leave |
| `metrics` | What to measure and the target value |
| `averageUtilization` | A **percentage of the CPU request**, averaged over pods |
| `behavior` | How fast it may move in each direction |

:::warning
Use `autoscaling/v2`. The older `v1` supports CPU only and has no `behavior`
section.
:::

## Why requests matter so much

`averageUtilization: 70` does not mean 70% of a core. It means **70% of what you
requested**.

```yaml
resources:
  requests:
    cpu: "200m"
```

With a 200m request, the target is 140m per pod. With a 1000m request and the
same HPA, the target is 700m — five times as much work before it scales.

:::warning
The request silently sets the scaling point, so a request copied from another
service gives you scaling behaviour nobody chose.
:::

## Reading what it decided

**What it does.** `describe` shows the recommendation history and why it acted.

```bash
$ kubectl describe hpa shop-api
Name:          shop-api
Reference:     Deployment/shop-api
Metrics:                               ( current / target )
  resource cpu on pods (as a percentage of request):  88% (176m) / 70%
Min replicas:  2
Max replicas:  10
Deployment pods:  4 current / 5 desired
Conditions:
  Type            Status  Reason            Message
  ----            ------  ------            -------
  AbleToScale     True    SucceededRescale  the HPA controller was able to update the target scale to 5
  ScalingActive   True    ValidMetricFound  the HPA was able to successfully calculate a replica count
  ScalingLimited  False   DesiredWithinRange
Events:
  Type    Reason             Age   From                       Message
  ----    ------             ----  ----                       -------
  Normal  SuccessfulRescale  18s   horizontal-pod-autoscaler  New size: 5; reason: cpu resource utilization above target
```

:::tip
Note `88% (176m) / 70%` — both the percentage and the absolute value, which makes
the request obvious. And `ScalingLimited: False` tells you it is not pinned at a
bound.
:::

When it **is** pinned, that is where you look:

```bash
$ kubectl describe hpa shop-api | grep ScalingLimited
  ScalingLimited  True    TooManyReplicas   the desired replica count is more than the maximum replica count
```

:::note
That is the HPA telling you it wants more pods than `maxReplicas` allows — the
signal that the maximum, not the metric, is the binding constraint.
:::

## Why it works — one formula

Everything the HPA does comes from this:

```text
   desired = ceil( current × ( currentMetric / targetMetric ) )
   then clamped to [minReplicas, maxReplicas]
   and ignored entirely if the ratio is within 10% of 1.0
```

That tolerance is why small fluctuations do not cause scaling, and the `ceil` is
why it tends to overshoot slightly rather than under-provision. Here it is run
over a load spike and recovery:

```python
import math

TARGET = 70          # averageUtilization
MIN, MAX = 2, 10
TOLERANCE = 0.10     # the HPA ignores ratios within 10% of 1.0

def desired(current_replicas, current_utilisation):
    ratio = current_utilisation / TARGET
    if abs(ratio - 1.0) <= TOLERANCE:
        return current_replicas, "within tolerance, no change"
    wanted = math.ceil(current_replicas * ratio)
    clamped = max(MIN, min(MAX, wanted))
    note = ""
    if clamped != wanted:
        note = f"clamped from {wanted}"
    return clamped, note

# A spike, then recovery. Utilisation is what the pods report each cycle.
timeline = [
    (" 0s", 3,  42),
    ("15s", 3,  68),
    ("30s", 3,  88),
    ("45s", 5,  95),
    ("60s", 7,  74),
    ("75s", 8,  66),
    ("90s", 8,  30),
    ("105s", 8, 18),
]

print(f"{'time':>5} {'replicas':>9} {'cpu':>5}   {'desired':>8}   note")
print("-" * 62)
for when, replicas, utilisation in timeline:
    want, note = desired(replicas, utilisation)
    arrow = "up" if want > replicas else ("down" if want < replicas else "--")
    print(f"{when:>5} {replicas:>9} {utilisation:>4}%   {want:>8} {arrow:>4}   {note}")

print()
print("Scaling DOWN is held back by the stabilisation window:")
window = 300
recommendations = [8, 8, 3, 2, 2]     # what each cycle recommended, newest last
print(f"  recent recommendations: {recommendations}")
print(f"  with a {window}s window the HPA takes the HIGHEST: "
      f"{max(recommendations)}")
print(f"  so it stays at {max(recommendations)} until the high values age out")
print()
print("That asymmetry is deliberate. Adding a pod is cheap and reversible;")
print("removing one you are about to need causes a second spike.")
```

```output
 time  replicas   cpu    desired   note
--------------------------------------------------------------
   0s         3   42%          2 down
  15s         3   68%          3   --   within tolerance, no change
  30s         3   88%          4   up
  45s         5   95%          7   up
  60s         7   74%          7   --   within tolerance, no change
  75s         8   66%          8   --   within tolerance, no change
  90s         8   30%          4 down
 105s         8   18%          3 down

Scaling DOWN is held back by the stabilisation window:
  recent recommendations: [8, 8, 3, 2, 2]
  with a 300s window the HPA takes the HIGHEST: 8
  so it stays at 8 until the high values age out

That asymmetry is deliberate. Adding a pod is cheap and reversible;
removing one you are about to need causes a second spike.
```

:::note
The `desired` column is the raw recommendation from the formula. Scale-up acts on
it immediately; scale-down does not, which the block underneath shows.
:::

Three things that output makes concrete.

**At 15 seconds nothing happens.** 68% against a 70% target is a ratio of 0.97,
inside the 10% tolerance, so the HPA does not react to noise. The same at 60 and
75 seconds — three of the eight cycles are no-ops by design.

**It overshoots slightly on the way up**, because `ceil` rounds up and the ratio
is computed from the current, already-overloaded pods. That is the safe
direction to be wrong in.

:::warning
The recommendation falls long before the replica count does. At 90 seconds the
formula asks for 4 and at 105 seconds for 3 — but the stabilisation window takes
the *highest* recommendation from the last five minutes, which is still 8. So the
pods stay until those high values age out. People report this as a bug; it is the
setting working exactly as configured.
:::

## behavior — controlling the speed

**What it does.** Caps how fast the count may change in each direction.

```yaml
behavior:
  scaleDown:
    stabilizationWindowSeconds: 300    # consider the last 5 minutes
    policies:
      - type: Percent
        value: 50                      # at most halve, per minute
        periodSeconds: 60
  scaleUp:
    stabilizationWindowSeconds: 0      # react immediately
    policies:
      - type: Percent
        value: 100                     # at most double, per 30s
        periodSeconds: 30
      - type: Pods
        value: 4                       # or add 4 pods, whichever is more
        periodSeconds: 30
```

| Setting | Effect |
| --- | --- |
| `stabilizationWindowSeconds` | How far back to look when choosing a recommendation |
| `policies[].type: Percent` | Change by at most this percentage per period |
| `policies[].type: Pods` | Change by at most this many pods per period |

:::note
With several policies, scale-up takes the most permissive and scale-down the most
restrictive — the bias toward safety again.
:::

:::warning
Shorten the scale-down window if your load is genuinely spiky and you are paying
for idle pods. Do not set it to zero: that is how you get flapping, where the HPA
removes pods, utilisation rises, it adds them back, and the cycle repeats every
minute.
:::

## Scaling on memory and other metrics

```yaml
metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

:::note
With several metrics the HPA computes a desired count for each and takes the
highest.
:::

:::warning
Memory is usually the wrong metric. Most applications allocate and hold memory — a
cache, a connection pool, a runtime heap — so usage does not fall when load falls,
and adding pods does not reduce per-pod memory. The result is an autoscaler that
scales up and never comes down. Queue length or requests per second are far
better signals, and both need custom metrics.
:::

## Real-world scenarios

**"`TARGETS` shows `<unknown>/70%`."**

Either metrics-server is missing or the pods have no CPU request.
`kubectl top pods` distinguishes them: an error means no metrics-server, working
output means the request is missing.

**"The HPA scaled to max and the pods are `Pending`."**

```bash
$ kubectl get pods | grep Pending | wc -l
4
$ kubectl describe pod shop-api-6b9c4d7f8e-n8k3p | tail -2
  Warning  FailedScheduling  2m  default-scheduler  0/3 nodes are available: 3 Insufficient cpu.
```

:::warning
The HPA did its job and the cluster has nowhere to put the pods. The HPA adds
pods; the cluster autoscaler adds nodes. Without the latter, `maxReplicas` is
effectively capped by your current nodes.
:::

**"It keeps flapping between 4 and 7 pods."**

The scale-down window is too short for your traffic pattern, or the target sits
right at your normal utilisation. Raise `stabilizationWindowSeconds`, or move
the target further from where the service normally runs.

**"We scaled up but response times did not improve."**

The bottleneck is not the pods. A shared database, a lock, or a rate-limited
third party does not care how many copies of your application exist — and more
pods can make a database bottleneck worse by opening more connections.

**"Can I autoscale on queue length?"**

Not with CPU and memory alone. You need custom or external metrics, usually via
Prometheus Adapter or KEDA. KEDA is also the answer for scaling to zero, which a
standard HPA cannot do because `minReplicas` is at least 1.

**"The HPA and our deploy pipeline are fighting over `replicas`."**

:::warning
They will. If your manifest sets `replicas: 3` and you re-apply it, you reset
whatever the HPA chose. Remove `replicas` from the Deployment entirely once an
HPA manages it, or exclude that field from your tooling.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No CPU requests | `TARGETS` shows `<unknown>` — there is no denominator for a percentage | Set `resources.requests.cpu` on the container |
| Copying requests between services | The request sets the scaling point, so you inherit behaviour nobody chose | Size the request from measurement |
| Scaling on memory | Most applications allocate and hold, so it scales up and never comes down | Use CPU, or a custom metric such as queue length |
| A scale-down window of zero | Pods are removed, utilisation rises, they come back — flapping by construction | Keep a window of a few minutes |
| Expecting the HPA to add nodes | It adds pods, which then sit `Pending` | Pair it with a cluster autoscaler |
| Keeping `replicas` in an HPA-managed Deployment | Every `apply` resets whatever the autoscaler chose | Remove the field, or exclude it from your tooling |
| `minReplicas: 1` | A rollout or a node failure becomes a full outage | Two is the sensible floor for anything serving traffic |

## Practice

An HPA targets 50% CPU with 4 replicas currently at 90% utilisation, `minReplicas
2` and `maxReplicas 6`. How many replicas does it ask for, and what happens?

The ratio is 90/50 = 1.8, which is well outside the tolerance, so it acts.
4 × 1.8 = 7.2, and `ceil` gives **8**. That exceeds `maxReplicas: 6`, so it is
clamped to **6** and `describe` reports
`ScalingLimited: True, TooManyReplicas`.

Now the part worth thinking about: at 6 pods, utilisation should settle around
90% × 4/6 = **60%**, still above the 50% target. The HPA will keep wanting more
pods and will stay pinned at the maximum, with `ScalingLimited` permanently true.
That condition is the signal that `maxReplicas` is the binding constraint rather
than the metric — and the fix is either a higher maximum with the nodes to back
it, or accepting that this service runs hot at peak.

:::keypoints
- The HPA needs metrics-server installed **and** CPU requests on the pods. `<unknown>` is almost always one of those two.
- `averageUtilization: 70` means 70% of the CPU request, so the request chooses the scaling point.
- `desired = ceil(current × currentMetric / target)`, clamped to the bounds, and ignored within 10% of target.
- Scale-up acts immediately; scale-down takes the **highest** recommendation in the stabilisation window, so pods linger on purpose.
- With several metrics the HPA takes the highest desired count. Memory is usually the wrong one — most apps never give it back.
- The HPA adds pods; a cluster autoscaler adds nodes. Without one, `maxReplicas` is capped by your current nodes.
:::
