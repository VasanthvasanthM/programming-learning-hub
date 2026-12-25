---
title: Kubernetes deployments and replicas — with examples
description: A Deployment keeps a set number of pods running and replaces them gradually on a new version. The manifest, the rollout commands, and how to roll back.
kind: lesson
track: devops
block: E · Kubernetes
order: 33
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A Deployment declares how many copies of a pod you want and which image they run. Changing the image makes it create a new ReplicaSet and shift pods across gradually, keeping the service up. kubectl rollout undo puts the previous version back.
faq:
  - question: What is a ReplicaSet and do I write one?
    answer: No. A Deployment creates a ReplicaSet for each version of the pod template, and the ReplicaSet keeps the pod count right. You manage the Deployment and let it manage the rest.
  - question: What do maxSurge and maxUnavailable do?
    answer: They control a rolling update. maxSurge is how many extra pods may exist above the replica count, and maxUnavailable is how many may be missing. Together they decide how fast the rollout goes and how much capacity you keep.
  - question: How do I undo a bad deploy?
    answer: kubectl rollout undo deployment/name puts the previous ReplicaSet back. It works because the old ReplicaSet is kept rather than deleted, so rolling back is just scaling one up and the other down.
  - question: Why is my rollout stuck halfway?
    answer: Usually the new pods never become ready, so Kubernetes correctly refuses to remove the old ones. Check kubectl get pods for the new pods and read their events and logs; a failing readiness probe or a bad image is the usual cause.
  - question: Does changing replicas cause a new rollout?
    answer: No. Scaling changes the count within the current ReplicaSet and does not touch the pod template. Only a change to the template, such as a new image, starts a rollout.
---

A Deployment is the object you will actually write. It says **how many copies of
a pod you want and what those pods look like**, and it manages the awkward part:
replacing them without dropping traffic when the template changes.

On this page you will learn how to:

- write the manifest, and see why the selector and the template labels must agree
- tell the three objects apart — Deployment, ReplicaSet, pods
- read `READY`, `UP-TO-DATE` and `AVAILABLE` during a rollout
- set `maxSurge` and `maxUnavailable` deliberately, instead of taking the default

:::syntax
```bash
kubectl set image deploy/<name> <container>=<image>
kubectl rollout status deploy/<name>
kubectl rollout undo deploy/<name>
```

Change the template, watch it roll, undo it if it is wrong.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl apply -f deployment.yaml` | Create or update it |
| `kubectl get deployments` | Desired, up-to-date and available counts |
| `kubectl rollout status deploy/<name>` | Wait for a rollout to finish |
| `kubectl rollout history deploy/<name>` | List the revisions |
| `kubectl rollout undo deploy/<name>` | Go back one revision |
| `kubectl rollout restart deploy/<name>` | Replace every pod, same image |
| `kubectl scale deploy/<name> --replicas=5` | Change the count |
| `kubectl set image deploy/<name> api=<image>` | Change the image directly |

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
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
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
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "256Mi"
```

| Field | What it does |
| --- | --- |
| `spec.replicas` | How many pods you want |
| `spec.selector.matchLabels` | Which pods this Deployment owns |
| `spec.template` | **A pod manifest** — the `metadata` and `spec` of each pod |
| `spec.strategy` | How to replace pods when the template changes |

**The selector must match the template's labels.** They are two separate places
and Kubernetes checks they agree:

```bash
$ kubectl apply -f deployment.yaml
The Deployment "shop-api" is invalid: spec.template.metadata.labels:
Invalid value: map[string]string{"app":"shop-api-v2"}: `selector` does not
match template `labels`
```

That is one of the few manifest mistakes Kubernetes catches immediately.

:::warning
The selector is also immutable once created. To change it you delete and recreate
the Deployment.
:::

## Three objects, not one

```bash
$ kubectl apply -f deployment.yaml
deployment.apps/shop-api created
$ kubectl get deploy,rs,pods
NAME                       READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/shop-api   3/3     3            3           25s

NAME                                  DESIRED   CURRENT   READY   AGE
replicaset.apps/shop-api-7d4b8c9f5d   3         3         3       25s

NAME                            READY   STATUS    RESTARTS   AGE
pod/shop-api-7d4b8c9f5d-2xk9p   1/1     Running   0          25s
pod/shop-api-7d4b8c9f5d-8mn4w   1/1     Running   0          25s
pod/shop-api-7d4b8c9f5d-qp7vz   1/1     Running   0          25s
```

One `apply` created three kinds of object:

```text
   Deployment  shop-api
        |  owns, one per version of the pod template
        v
   ReplicaSet  shop-api-7d4b8c9f5d
        |  owns, keeps the count at 3
        v
   Pods        shop-api-7d4b8c9f5d-2xk9p, -8mn4w, -qp7vz
```

:::note
The hash in the ReplicaSet name is derived from the pod template, which is why
changing the template produces a new ReplicaSet and changing only `replicas` does
not.
:::

The three columns on a Deployment are worth reading precisely:

| Column | Meaning |
| --- | --- |
| `READY` | How many pods pass their readiness probe, out of how many wanted |
| `UP-TO-DATE` | How many run the **current** template |
| `AVAILABLE` | How many have been ready long enough to count |

:::tip
During a rollout these disagree, and the pattern of disagreement tells you what
is happening.
:::

## A rolling update

**What it does.** Changing the image starts a rollout: a new ReplicaSet scales
up while the old one scales down.

```bash
$ kubectl set image deploy/shop-api api=shop-api:1.1
deployment.apps/shop-api image updated
$ kubectl rollout status deploy/shop-api
Waiting for deployment "shop-api" rollout to finish: 1 out of 3 new replicas have been updated...
Waiting for deployment "shop-api" rollout to finish: 2 out of 3 new replicas have been updated...
Waiting for deployment "shop-api" rollout to finish: 1 old replicas are pending termination...
deployment "shop-api" successfully rolled out
$ kubectl get rs
NAME                  DESIRED   CURRENT   READY   AGE
shop-api-6b9c4d7f8e   3         3         3       48s
shop-api-7d4b8c9f5d   0         0         0       6m
```

:::note
The old ReplicaSet is still there, scaled to zero. That is deliberate — it is what
makes a rollback instant, because the old pod template is still recorded.
:::

```bash
$ kubectl rollout history deploy/shop-api
deployment.apps/shop-api
REVISION  CHANGE-CAUSE
1         <none>
2         <none>
```

`CHANGE-CAUSE` is empty unless you record one:

```bash
$ kubectl annotate deploy/shop-api kubernetes.io/change-cause="upgrade to 1.1"
```

## Rolling back

**What it does.** Scales the previous ReplicaSet back up and the current one
down. It is a rollout in the other direction, and just as gradual.

```bash
$ kubectl rollout undo deploy/shop-api
deployment.apps/shop-api rolled back
$ kubectl rollout status deploy/shop-api
deployment "shop-api" successfully rolled out
$ kubectl get rs
NAME                  DESIRED   CURRENT   READY   AGE
shop-api-6b9c4d7f8e   0         0         0       3m
shop-api-7d4b8c9f5d   3         3         3       9m
```

The counts have swapped. No image was pulled and nothing was rebuilt — the old
pods' template was already known.

:::tip
`kubectl rollout restart` is the other one worth knowing. It replaces every pod
with the same image, which is how you pick up a changed ConfigMap or Secret, or
clear a bad in-memory state.
:::

```bash
$ kubectl rollout restart deploy/shop-api
deployment.apps/shop-api restarted
```

## maxSurge and maxUnavailable

**What they do.** Control how fast the rollout moves and how much capacity you
keep while it happens.

```yaml
strategy:
  type: RollingUpdate
  rollingUpdate:
    maxSurge: 1
    maxUnavailable: 0
```

| Setting | Meaning |
| --- | --- |
| `maxSurge` | How many pods may exist **above** `replicas` |
| `maxUnavailable` | How many of `replicas` may be **missing** |

Both accept a number or a percentage. The defaults are 25% each.

:::tip
`maxUnavailable: 0` is the setting you usually want, because it guarantees full
capacity throughout — a new pod must become ready before an old one is removed.
The cost is room for one extra pod and one more step in the rollout.
:::

The combination `maxSurge: 0, maxUnavailable: 0` is rejected, because it
describes a rollout that cannot move:

```bash
$ kubectl apply -f deployment.yaml
The Deployment "shop-api" is invalid: spec.strategy.rollingUpdate.maxUnavailable:
Invalid value: intstr.IntOrString{Type:0, IntVal:0}: may not be 0 when `maxSurge` is 0
```

## Why it works — the rollout is arithmetic

A rolling update is a loop with two constraints. At every step Kubernetes keeps
`total <= replicas + maxSurge` and `available >= replicas - maxUnavailable`, and
moves one batch at a time within that room.

Here is that run for three settings on the same deployment:

```python
def rollout(replicas, max_surge, max_unavailable, startup_seconds=6):
    """Step a rolling update, honouring both constraints."""
    old, new, steps, elapsed, lowest = replicas, 0, [], 0.0, replicas

    while new < replicas:
        # Room to add a new pod, without exceeding replicas + maxSurge.
        room_to_add = (replicas + max_surge) - (old + new)
        # Room to remove an old pod, without dropping below the floor.
        floor = replicas - max_unavailable
        room_to_remove = (old + new) - floor

        if room_to_add > 0:
            new += room_to_add
            elapsed += startup_seconds          # wait for readiness
            steps.append((old, new, "started a new pod"))
        elif room_to_remove > 0:
            old -= room_to_remove
            steps.append((old, new, "removed an old pod"))
        else:
            steps.append((old, new, "STUCK -- no room either way"))
            break
        lowest = min(lowest, old + new if new else old)

    while old > 0:                               # drain the remainder
        old -= 1
        steps.append((old, new, "removed an old pod"))

    return steps, elapsed, lowest

settings = [
    ("maxSurge 1, maxUnavailable 0", 1, 0),
    ("maxSurge 0, maxUnavailable 1", 0, 1),
    ("maxSurge 1, maxUnavailable 1", 1, 1),
]

for label, surge, unavailable in settings:
    steps, elapsed, lowest = rollout(3, surge, unavailable)
    print(f"{label}")
    for old, new, what in steps:
        print(f"    old={old} new={new}  total={old + new}   {what}")
    print(f"    -> {len(steps)} steps, about {elapsed:.0f}s waiting, "
          f"capacity never below {lowest} of 3")
    print()

print("maxUnavailable 0 never drops below full capacity but needs room")
print("for an extra pod. maxUnavailable 1 needs no spare room and serves")
print("a third of the rollout at two thirds capacity.")
```

```output
maxSurge 1, maxUnavailable 0
    old=3 new=1  total=4   started a new pod
    old=2 new=1  total=3   removed an old pod
    old=2 new=2  total=4   started a new pod
    old=1 new=2  total=3   removed an old pod
    old=1 new=3  total=4   started a new pod
    old=0 new=3  total=3   removed an old pod
    -> 6 steps, about 18s waiting, capacity never below 3 of 3

maxSurge 0, maxUnavailable 1
    old=2 new=0  total=2   removed an old pod
    old=2 new=1  total=3   started a new pod
    old=1 new=1  total=2   removed an old pod
    old=1 new=2  total=3   started a new pod
    old=0 new=2  total=2   removed an old pod
    old=0 new=3  total=3   started a new pod
    -> 6 steps, about 18s waiting, capacity never below 2 of 3

maxSurge 1, maxUnavailable 1
    old=3 new=1  total=4   started a new pod
    old=1 new=1  total=2   removed an old pod
    old=1 new=3  total=4   started a new pod
    old=0 new=3  total=3   removed an old pod
    -> 4 steps, about 12s waiting, capacity never below 2 of 3

maxUnavailable 0 never drops below full capacity but needs room
for an extra pod. maxUnavailable 1 needs no spare room and serves
a third of the rollout at two thirds capacity.
```

Read the `total` column. With `maxUnavailable: 0` it goes *up* before it comes
down — you are briefly paying for a fourth pod. With `maxSurge: 0` it goes down
first, so you serve part of the rollout with two pods instead of three.

Neither is wrong; they are different trades. Full capacity costs spare headroom.
No headroom costs capacity during the deploy.

:::warning
The dangerous combination is the default 25% on a small deployment. On three
replicas that rounds to one unavailable, so a third of your capacity disappears
during every deploy, quietly.
:::

## What this looks like when it breaks

**The rollout hangs.**

```bash
$ kubectl rollout status deploy/shop-api
Waiting for deployment "shop-api" rollout to finish: 1 out of 3 new replicas have been updated...
$ kubectl get pods
NAME                        READY   STATUS             RESTARTS      AGE
shop-api-6b9c4d7f8e-k4m2x   0/1     CrashLoopBackOff   4 (31s ago)   2m
shop-api-7d4b8c9f5d-2xk9p   1/1     Running            0             14m
shop-api-7d4b8c9f5d-8mn4w   1/1     Running            0             14m
shop-api-7d4b8c9f5d-qp7vz   1/1     Running            0             14m
```

:::note
This is Kubernetes working correctly. The new pod never became ready, so with
`maxUnavailable: 0` it refuses to remove any old pod. Your users are still being
served by version 1.0 while the broken 1.1 sits there failing.
:::

Read the new pod's logs, then roll back:

```bash
$ kubectl logs shop-api-6b9c4d7f8e-k4m2x --previous | tail -2
Error: DATABASE_URL is not set
$ kubectl rollout undo deploy/shop-api
deployment.apps/shop-api rolled back
```

**It will not hang forever.** After `progressDeadlineSeconds`, 600 by default,
the Deployment is marked failed:

```bash
$ kubectl describe deploy shop-api | grep -A2 Conditions
Conditions:
  Type             Status  Reason
  Progressing      False   ProgressDeadlineExceeded
```

:::warning
Note it stops *reporting progress* — it does not roll back on its own. Automatic
rollback is something your pipeline has to do.
:::

## Real-world scenarios

**"We deployed and the site went down for 30 seconds."**

Check `maxUnavailable`. On the 25% default with few replicas, pods are removed
before replacements are ready. Set `maxUnavailable: 0` and `maxSurge: 1`. If it
still drops, the readiness probe is reporting ready too early — the probes lesson
covers that.

**"`kubectl get pods` shows six pods and I asked for three."**

A rollout is in progress, or a stuck one never finished. `kubectl get rs` shows
two ReplicaSets with non-zero counts. `kubectl rollout status` tells you whether
it is still moving.

**"I changed the ConfigMap but nothing picked it up."**

Changing a ConfigMap does not change the pod template, so nothing rolls out.
Mounted-file ConfigMaps update inside the pod eventually; environment variables
never do. `kubectl rollout restart deploy/<name>` is the reliable answer.

**"Rolling back did nothing."**

`kubectl rollout history` shows whether there is a previous revision to go back
to. If there is only revision 1, there is nothing to undo. Also check
`revisionHistoryLimit` — it defaults to 10, and setting it to 0 removes your
ability to roll back at all.

**"Two deployments are fighting over the same pods."**

Their selectors overlap, so both believe they own the same pods and each keeps
correcting the other. Selectors must be disjoint; give each Deployment a label
nothing else matches.

**"How do I deploy with no capacity loss and no spare room?"**

You cannot — that is the trade the arithmetic above makes explicit. Either allow
one extra pod briefly, or accept reduced capacity briefly.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Leaving `maxUnavailable` at the default on a small deployment | 25% of four is one, so a quarter of capacity goes during every deploy | Set both values explicitly: `maxSurge: 1`, `maxUnavailable: 0` |
| Expecting an automatic rollback | Kubernetes stops reporting progress; it never reverses | `kubectl rollout undo`, driven by your pipeline |
| Editing pods instead of the Deployment | The ReplicaSet reverts your change within seconds | Edit the Deployment's template |
| Changing the selector | It is immutable and the apply is rejected | Delete and recreate the Deployment |
| `latest` as the image tag | Nothing in the template changes, so no rollout starts, and new pods may differ from old ones | Use real tags |
| `revisionHistoryLimit: 0` | You save a little storage and lose rollback entirely | Leave the default of 10 |
| Two Deployments with overlapping selectors | Both believe they own the same pods and keep correcting each other | Give each one a label nothing else matches |

## Practice

A Deployment has `replicas: 4`, `maxSurge: 25%` and `maxUnavailable: 25%`. How
many pods exist at most during a rollout, and how few serve traffic at worst?

25% of 4 is exactly 1 for both. So at most **5 pods exist** (4 plus one surge)
and at worst **3 serve traffic** (4 minus one unavailable). You lose a quarter of
your capacity during every deploy, and if the remaining three cannot carry peak
load, deploys cause latency that looks like an application problem.

The subtlety is the rounding. With `replicas: 3`, `maxSurge: 25%` rounds **up**
to 1 and `maxUnavailable: 25%` rounds **down** to 0 — so three replicas
accidentally get the safe behaviour and four do not. That is a surprising place
for a capacity decision to live, which is why setting both explicitly is worth
the two lines.

:::keypoints
- One `apply` creates three objects: a Deployment owns a ReplicaSet per pod template, which owns the pods.
- The ReplicaSet's name hash comes from the pod template, so changing the template makes a new one and changing `replicas` does not.
- The old ReplicaSet stays at zero on purpose — that is what makes a rollback instant.
- `maxUnavailable: 0` keeps full capacity but needs room for an extra pod. `maxSurge: 0` needs no room and costs capacity during the deploy.
- The 25% defaults round to one unavailable on four replicas, so a quarter of capacity quietly disappears on every deploy.
- A hung rollout is Kubernetes protecting you — but it never rolls back on its own. Your pipeline must.
:::
