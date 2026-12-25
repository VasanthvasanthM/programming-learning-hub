---
title: Kubernetes StatefulSets and DaemonSets — with examples
description: A StatefulSet gives each pod a stable name and its own storage; a DaemonSet runs one pod per node. When each is right, and what a Deployment cannot do.
kind: lesson
track: devops
block: E · Kubernetes
order: 43
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A StatefulSet gives each pod a fixed ordinal name, its own PersistentVolumeClaim and a stable DNS record, which is what databases need. A DaemonSet runs exactly one pod on every node, which is what log collectors and node agents need.
faq:
  - question: When do I need a StatefulSet instead of a Deployment?
    answer: When each replica must keep its own identity and its own storage. A database cluster where members are not interchangeable is the main case. Anything stateless and interchangeable should stay a Deployment.
  - question: Why are StatefulSet pods named with numbers?
    answer: Because the identity is the point. Pod zero is always pod zero, keeps the same name across restarts, and reattaches to the same volume, so clients and the cluster itself can address a specific member.
  - question: Does each StatefulSet replica get its own volume?
    answer: Yes, through volumeClaimTemplates, which creates one PersistentVolumeClaim per pod. That is the main difference from a Deployment, where every replica shares whatever claim you named.
  - question: What happens to the volumes when I delete a StatefulSet?
    answer: They are kept. The claims are deliberately not deleted, so the data survives and a recreated StatefulSet reattaches to it. You must remove them by hand when you really want the data gone.
  - question: How does a DaemonSet know how many pods to run?
    answer: It does not take a replica count. It runs one pod on every node that it is allowed to run on, so adding a node automatically adds a pod and removing a node removes one.
---

A Deployment assumes its pods are **interchangeable** — any replica can serve any
request, and replacing one with a fresh copy loses nothing. That is right for
most applications and wrong for two cases:

- **StatefulSet** — each pod needs a stable identity and its own storage. A
  database replica is not interchangeable with another.
- **DaemonSet** — you need exactly one pod per *node*, not a count. A log
  collector must be wherever the logs are.

On this page you will learn how to:

- tell when pods are genuinely not interchangeable
- give each pod a stable name, its own DNS record and its own volume
- run exactly one pod per node, with no `replicas` field at all
- choose between a Deployment, a StatefulSet and a DaemonSet

:::syntax
```yaml
  serviceName: shop-db
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
```

`serviceName` names a headless Service. `volumeClaimTemplates` gives each pod
its own claim.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl get statefulset` | Ready count |
| `kubectl get pods -l app=<name>` | The ordinal-named pods |
| `kubectl get pvc` | **One claim per StatefulSet pod** |
| `kubectl delete pod <name>-0` | Replaced with the same name and volume |
| `kubectl get daemonset` | Desired, current and ready, per node |
| `kubectl get pods -o wide` | Which node each pod is on |
| `kubectl rollout status statefulset/<name>` | Watch an ordered rollout |

## What a StatefulSet gives you

Three guarantees a Deployment does not make:

```text
   DEPLOYMENT                       STATEFULSET

   shop-api-7d4b8c9f5d-2xk9p        shop-db-0
   shop-api-7d4b8c9f5d-8mn4w        shop-db-1
   shop-api-7d4b8c9f5d-qp7vz        shop-db-2
   random suffix, new every time    fixed ordinals, stable forever

   one shared PVC (if any)          one PVC per pod:
                                      data-shop-db-0
                                      data-shop-db-1
                                      data-shop-db-2

   no per-pod DNS                   shop-db-0.shop-db.default.svc.cluster.local

   all pods start at once           0, then 1, then 2, in order
```

## The StatefulSet manifest

```yaml
apiVersion: v1
kind: Service
metadata:
  name: shop-db
spec:
  clusterIP: None          # headless: per-pod DNS instead of one virtual IP
  selector:
    app: shop-db
  ports:
    - port: 5432
      name: postgres
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: shop-db
spec:
  serviceName: shop-db     # must name the headless Service above
  replicas: 3
  selector:
    matchLabels:
      app: shop-db
  template:
    metadata:
      labels:
        app: shop-db
    spec:
      containers:
        - name: postgres
          image: postgres:16
          ports:
            - containerPort: 5432
              name: postgres
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgresql/data
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
        storageClassName: standard
        resources:
          requests:
            storage: 20Gi
```

```bash
$ kubectl apply -f statefulset.yaml
service/shop-db created
statefulset.apps/shop-db created
$ kubectl get pods -l app=shop-db -w
NAME        READY   STATUS    RESTARTS   AGE
shop-db-0   0/1     Pending   0          0s
shop-db-0   1/1     Running   0          12s
shop-db-1   0/1     Pending   0          12s
shop-db-1   1/1     Running   0          25s
shop-db-2   1/1     Running   0          38s
```

:::note
Watch the order. Pod 0 reaches `Running` before pod 1 is even created. A
Deployment starts all three at once; a StatefulSet starts them one at a time, in
ordinal order, and waits for each to be ready.
:::

```bash
$ kubectl get pvc
NAME             STATUS   VOLUME                   CAPACITY   ACCESS MODES   STORAGECLASS
data-shop-db-0   Bound    pvc-3a7f2c81-9d4e        20Gi       RWO            standard
data-shop-db-1   Bound    pvc-5c9e4a13-2b8f        20Gi       RWO            standard
data-shop-db-2   Bound    pvc-7e1b6d35-4f2a        20Gi       RWO            standard
```

:::note
Three claims, named `<template>-<statefulset>-<ordinal>`. This is what
`volumeClaimTemplates` does and what a Deployment cannot do — in a Deployment every
replica mounts the *same* claim, which is why scaling one with RWO storage gives
the `Multi-Attach` error from the storage lesson.
:::

| Field | What it does |
| --- | --- |
| `serviceName` | The headless Service providing per-pod DNS |
| `volumeClaimTemplates` | One PVC per pod, created automatically |
| `podManagementPolicy` | `OrderedReady` (default) or `Parallel` |
| `updateStrategy` | `RollingUpdate` (default, reverse order) or `OnDelete` |

## Stable identity, proved

**What it does.** Delete a pod and it comes back with the *same* name and the
*same* volume.

```bash
$ kubectl exec shop-db-1 -- sh -c "echo 'member one' > /var/lib/postgresql/data/who.txt"
$ kubectl delete pod shop-db-1
pod "shop-db-1" deleted
$ kubectl get pods -l app=shop-db
NAME        READY   STATUS    RESTARTS   AGE
shop-db-0   1/1     Running   0          6m
shop-db-1   1/1     Running   0          14s
shop-db-2   1/1     Running   0          5m
$ kubectl exec shop-db-1 -- cat /var/lib/postgresql/data/who.txt
member one
```

Same name, fresh pod, its own data intact. With a Deployment you would get
`shop-api-7d4b8c9f5d-vv81q` and an empty volume.

Each pod also gets its own DNS name:

```bash
$ kubectl exec shop-db-0 -- nslookup shop-db-1.shop-db
Name:      shop-db-1.shop-db.default.svc.cluster.local
Address:   10.244.2.31
```

:::warning
That is why the Service must be headless (`clusterIP: None`): a normal Service
gives one virtual IP that load-balances, which is the opposite of what you want
when a client must reach *a specific member*.
:::

## The DaemonSet manifest

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: log-collector
spec:
  selector:
    matchLabels:
      app: log-collector
  template:
    metadata:
      labels:
        app: log-collector
    spec:
      tolerations:
        - operator: Exists          # run on every node, taints included
      containers:
        - name: fluent-bit
          image: fluent-bit:3.1
          resources:
            requests:
              cpu: "50m"
              memory: "64Mi"
            limits:
              memory: "128Mi"
          volumeMounts:
            - name: varlog
              mountPath: /var/log
              readOnly: true
      volumes:
        - name: varlog
          hostPath:
            path: /var/log
```

```bash
$ kubectl apply -f daemonset.yaml
daemonset.apps/log-collector created
$ kubectl get daemonset
NAME            DESIRED   CURRENT   READY   UP-TO-DATE   AVAILABLE   NODE SELECTOR   AGE
log-collector   4         4         4       4            4           <none>          30s
$ kubectl get pods -l app=log-collector -o wide
NAME                  READY   STATUS    NODE
log-collector-2k4mx   1/1     Running   control-1
log-collector-7p9wn   1/1     Running   worker-1
log-collector-j3x8q   1/1     Running   worker-2
log-collector-r6t2v   1/1     Running   worker-3
```

:::note
There is no `replicas` field. `DESIRED 4` is the node count, worked out by the
controller. Add a node and a fifth pod appears on it within seconds; drain a node
and its pod goes.
:::

Note the `tolerations: [{operator: Exists}]` — that is what gets the agent onto the
control-plane node too, and it is the legitimate use of tolerating everything from
the taints lesson.

:::note
The `hostPath` mount is the other characteristic feature. A DaemonSet usually
exists precisely because it needs something *on the node*: the log directory, the
container runtime socket, the network stack.
:::

## Why it works — identity per pod, or one per node

The two objects answer different questions about *how many and which*. Running
both scaling models side by side makes the difference concrete:

```python
# --- StatefulSet: ordinals and per-pod claims ---
def statefulset(name, replicas, claim_template="data"):
    pods, claims = [], []
    for ordinal in range(replicas):
        pods.append(f"{name}-{ordinal}")
        claims.append(f"{claim_template}-{name}-{ordinal}")
    return pods, claims

pods, claims = statefulset("shop-db", 3)
print("StatefulSet shop-db, replicas 3")
for pod, claim in zip(pods, claims):
    dns = f"{pod}.shop-db.default.svc.cluster.local"
    print(f"  {pod:12} claim {claim:18} dns {dns}")

# Scaling down removes the HIGHEST ordinals, and keeps their claims.
scaled_pods, _ = statefulset("shop-db", 1)
removed = [p for p in pods if p not in scaled_pods]
print(f"\n  scale to 1 -> removes {', '.join(removed)} (highest ordinals first)")
print(f"  claims kept: {', '.join(c for c in claims if c.split('-')[-1] != '0')}")
print("  so scaling back to 3 reattaches the SAME data")

# --- DaemonSet: one per eligible node ---
nodes = {
    "control-1": {"taints": [("node-role.kubernetes.io/control-plane", "NoSchedule")]},
    "worker-1":  {"taints": []},
    "worker-2":  {"taints": []},
    "worker-3":  {"taints": [("workload", "NoSchedule")]},
}

def daemonset_pods(tolerates_everything):
    eligible = []
    for node, spec in nodes.items():
        if spec["taints"] and not tolerates_everything:
            continue
        eligible.append(node)
    return eligible

print("\nDaemonSet log-collector")
for label, tolerant in [("tolerations: Exists", True), ("no tolerations", False)]:
    placed = daemonset_pods(tolerant)
    print(f"  {label:22} DESIRED {len(placed)}  -> {', '.join(placed)}")
    missed = [n for n in nodes if n not in placed]
    if missed:
        print(f"{'':24} misses {', '.join(missed)} -- no logs collected there")

print(f"\n  add a node -> DESIRED becomes {len(nodes) + 1}, with no manifest change")
print("  there is no replicas field to update, which is the whole point")

# --- what a Deployment would do with the same storage ---
print("\nA Deployment with replicas 3 and one RWO claim:")
print("  all 3 pods reference the SAME claim 'data'")
print("  1 pod attaches it; the other 2 fail with Multi-Attach")
print("  -> which is exactly why volumeClaimTemplates exists")
```

```output
StatefulSet shop-db, replicas 3
  shop-db-0    claim data-shop-db-0     dns shop-db-0.shop-db.default.svc.cluster.local
  shop-db-1    claim data-shop-db-1     dns shop-db-1.shop-db.default.svc.cluster.local
  shop-db-2    claim data-shop-db-2     dns shop-db-2.shop-db.default.svc.cluster.local

  scale to 1 -> removes shop-db-1, shop-db-2 (highest ordinals first)
  claims kept: data-shop-db-1, data-shop-db-2
  so scaling back to 3 reattaches the SAME data

DaemonSet log-collector
  tolerations: Exists    DESIRED 4  -> control-1, worker-1, worker-2, worker-3
  no tolerations         DESIRED 2  -> worker-1, worker-2
                         misses control-1, worker-3 -- no logs collected there

  add a node -> DESIRED becomes 5, with no manifest change
  there is no replicas field to update, which is the whole point

A Deployment with replicas 3 and one RWO claim:
  all 3 pods reference the SAME claim 'data'
  1 pod attaches it; the other 2 fail with Multi-Attach
  -> which is exactly why volumeClaimTemplates exists
```

Three conclusions worth keeping.

**Scaling a StatefulSet down removes the highest ordinals and keeps their
claims.** Going from 3 to 1 deletes `shop-db-2` and `shop-db-1`, but
`data-shop-db-1` and `data-shop-db-2` remain — so scaling back up reattaches the
same data to the same member. That is deliberate, and it is also a cost: those
volumes are still being billed.

:::warning
A DaemonSet without tolerations silently misses tainted nodes. It will report
`DESIRED 2` and look healthy while collecting no logs from two of your four
machines, which is the kind of gap you only find during an incident.
:::

**A Deployment cannot do per-pod storage at all.** Every replica names the same
claim, so with RWO storage only one pod can run — which is the real answer to
"why can I not just scale my database Deployment?"

## Choosing between the three

| | Deployment | StatefulSet | DaemonSet |
| --- | --- | --- | --- |
| Pod names | Random suffix | `name-0`, `name-1`, … | Random suffix |
| How many | `replicas` | `replicas` | One per node |
| Storage per pod | Shared claim | **Own claim** | Usually `hostPath` |
| Start order | All at once | Ordinal order | All at once |
| Rolling update order | Any | Reverse ordinal | Any |
| Use it for | Stateless apps | Databases, queues, anything with identity | Node agents, log collectors, CNI |

:::tip
Most things are a Deployment. Reach for a StatefulSet only when the pods are
genuinely not interchangeable, because the ordered startup and per-pod volumes
make everything slower and more fragile. A StatefulSet used for a stateless app is
pure cost.
:::

## Real-world scenarios

**"We used a StatefulSet because our app writes files."**

Writing files is not enough of a reason. The question is whether *this specific
replica* must keep *its own* files — a database member, yes; an upload cache, no.
If any replica can serve any request, a Deployment with a shared RWX volume or
object storage is simpler.

**"Scaling the StatefulSet down did not free any disk."**

By design. The claims are kept so that scaling back up restores the same data.
Delete them by hand when you are sure:

```bash
$ kubectl delete pvc data-shop-db-2
```

**"A StatefulSet rollout is stuck on pod 1 and pods 0 and 2 are fine."**

Rolling updates go in **reverse** ordinal order — 2, then 1, then 0 — and stop if
a pod does not become ready. So pod 2 is already updated, pod 1 is failing, and
pod 0 has not been touched. Read pod 1's logs; the rollout correctly refuses to
continue to pod 0.

**"A new node has no log collector."**

Check the DaemonSet's tolerations against the node's taints, and its
`nodeSelector` against the node's labels. A new node pool with a taint nobody
tolerated is the usual cause.

**"The DaemonSet pod uses too much memory on big nodes."**

:::warning
A DaemonSet's resource requests are paid on *every* node, so the cost scales with
cluster size. Keep requests small, and remember that on a 100-node cluster a 64 MB
request is 6.4 GB reserved cluster-wide.
:::

**"Can I run two pods per node with a DaemonSet?"**

No. One per node is the contract. If you need two, run two DaemonSets or use a
Deployment with anti-affinity.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A StatefulSet for a stateless app | Ordered startup and per-pod volumes for no benefit, and a slower, more fragile deploy | Use a Deployment unless the pods really have identities |
| Forgetting the headless Service | Per-pod DNS does not exist, so nothing can reach a specific member | `clusterIP: None`, and `serviceName` pointing at it |
| Expecting `kubectl delete statefulset` to remove the data | The claims are kept deliberately, and still billed | Delete the PVCs by hand when you are sure |
| A DaemonSet with no tolerations | It reports healthy while collecting nothing from tainted nodes | `tolerations: [{operator: Exists}]` |
| Scaling a Deployment that mounts an RWO claim | `Multi-Attach error` on every replica but the first | That is what `volumeClaimTemplates` is for |
| Large resource requests in a DaemonSet | Multiplied by every node — 64 MB becomes 6.4 GB on a hundred nodes | Keep them small, and re-check as the cluster grows |
| Expecting two DaemonSet pods per node | One per node is the contract | Two DaemonSets, or a Deployment with anti-affinity |

## Practice

You have a three-member Redis cluster where each member keeps its own data on
disk and clients must be able to reach a specific member. A colleague has written
it as a Deployment with `replicas: 3` and one PVC. What goes wrong, and what are
the three changes?

Two failures immediately. The single RWO claim can only attach to one node, so
**two of the three pods never start** — `Multi-Attach error`. And the pods get
random names with no per-pod DNS, so nothing can address "member 2".

Three changes. Make it a **StatefulSet**, so the pods become `redis-0`, `redis-1`
and `redis-2` with stable names. Replace the single PVC with
**`volumeClaimTemplates`**, giving each member its own 20Gi claim. Add a
**headless Service** with `clusterIP: None` and set `serviceName` to it, so
`redis-1.redis` resolves to that one pod.

The thing worth noticing is that all three changes are really the same change:
each is about giving a replica an *identity*. Once pods are no longer
interchangeable, a Deployment is the wrong object — and the
`Multi-Attach error` is simply the first place that disagreement becomes
visible.

:::keypoints
- A Deployment assumes pods are interchangeable. A StatefulSet gives each one a fixed ordinal, its own DNS name and its own claim.
- StatefulSet pods start one at a time in ordinal order, and roll out in **reverse** ordinal order.
- Per-pod DNS needs a headless Service — `clusterIP: None` — because a normal Service load-balances, which is the opposite of what you want.
- Scaling down removes the highest ordinals and **keeps their claims**, so scaling back up reattaches the same data.
- A DaemonSet has no `replicas`: `DESIRED` is the node count, and a new node gets a pod within seconds.
- A DaemonSet without tolerations silently skips tainted nodes, and its resource requests are paid on every node.
:::
