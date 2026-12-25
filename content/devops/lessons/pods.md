---
title: Kubernetes pods — manifest and commands with examples
description: A pod is one or more containers that share a network and storage. The manifest field by field, the commands to inspect one, and what each status means.
kind: lesson
track: devops
block: E · Kubernetes
order: 32
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A pod is the smallest thing Kubernetes runs — one or more containers that share an IP address and storage. You rarely write one directly; a Deployment creates them for you. Pods are disposable by design, so they are never repaired, only replaced.
faq:
  - question: Is a pod the same as a container?
    answer: Almost, in practice. A pod usually holds one container, but it can hold several that share a network and volumes. Kubernetes schedules and restarts the pod as a unit, which is why it is the smallest thing you can deploy.
  - question: Should I write pod manifests myself?
    answer: Rarely. A bare pod is not recreated if its node dies, because nothing is watching it. Write a Deployment instead, which creates pods and replaces them. Bare pods are useful for one-off debugging.
  - question: Why did my pod get a new name?
    answer: Because pods are replaced, not repaired. Any change to the template creates new pods with new names, and a deleted pod is replaced by a new one. Never depend on a pod name or its IP address.
  - question: What is the difference between Pending and CrashLoopBackOff?
    answer: Pending means the pod has not been placed on a node yet, usually for lack of resources. CrashLoopBackOff means it was placed and started, and the container keeps exiting, so Kubernetes is waiting longer between restarts.
  - question: What are requests and limits?
    answer: A request is what the scheduler reserves for the container and is what decides placement. A limit is the ceiling it may use. Exceeding a memory limit kills the container; exceeding a CPU limit only slows it down.
---

A pod is the smallest thing Kubernetes runs. It is **one or more containers that
share an IP address, a port range and any volumes you attach.**

You will mostly meet pods as things a Deployment created for you, but
understanding the pod manifest matters, because the Deployment's `template:`
section *is* a pod manifest.

On this page you will learn how to:

- read a pod manifest field by field, including the `template:` a Deployment uses
- use labels, which is how everything in Kubernetes finds everything else
- tell `requests` from `limits`, and why one kills a container and the other only slows it
- read every `STATUS` value, and reach for `describe` and `logs --previous`

:::syntax
```bash
kubectl get pods
kubectl describe pod <name>
kubectl logs <pod> --previous
```

`get` to see it, `describe` to read why. `--previous` shows the container that
died, not the one starting now.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl get pods` | List pods and their status |
| `kubectl get pods -o wide` | Also show node and pod IP |
| `kubectl describe pod <name>` | Full detail and recent events |
| `kubectl logs <pod>` | Container output |
| `kubectl logs <pod> --previous` | Output of the **crashed** container |
| `kubectl exec -it <pod> -- sh` | Shell inside it |
| `kubectl delete pod <name>` | Remove it (a Deployment will replace it) |
| `kubectl get pod <name> -o yaml` | The full object, spec and status |

## The manifest, field by field

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: shop-api
  labels:
    app: shop-api
spec:
  containers:
    - name: api
      image: shop-api:1.0
      ports:
        - containerPort: 3000
      env:
        - name: NODE_ENV
          value: production
      resources:
        requests:
          memory: "128Mi"
          cpu: "100m"
        limits:
          memory: "256Mi"
          cpu: "500m"
```

```bash
$ kubectl apply -f pod.yaml
pod/shop-api created
$ kubectl get pods
NAME       READY   STATUS    RESTARTS   AGE
shop-api   1/1     Running   0          12s
```

What each part is for:

| Field | Meaning |
| --- | --- |
| `metadata.name` | The pod's name. Must be unique in the namespace. |
| `metadata.labels` | Key-value tags. **Services find pods by these.** |
| `spec.containers` | A list — one entry per container |
| `containers[].name` | The container's name inside the pod |
| `containers[].image` | The image to run |
| `containers[].ports` | Documentation, like `EXPOSE`. It publishes nothing. |
| `containers[].env` | Environment variables |
| `resources.requests` | What the scheduler reserves — decides placement |
| `resources.limits` | The ceiling it may use |

Two of those deserve more than a table row.

## Labels are how everything finds everything

**What they do.** Kubernetes has almost no hard-coded relationships. A Service
does not reference a pod by name — it matches a **label selector**, and whatever
matches is what receives traffic.

```bash
$ kubectl get pods --show-labels
NAME       READY   STATUS    RESTARTS   AGE   LABELS
shop-api   1/1     Running   0          2m    app=shop-api
$ kubectl get pods -l app=shop-api
NAME       READY   STATUS    RESTARTS   AGE
shop-api   1/1     Running   0          2m
$ kubectl get pods -l app=worker
No resources found in default namespace.
```

:::warning
That is the whole mechanism, and it is why a typo in a label is such a common and
confusing failure: nothing errors, the selector simply matches nothing.
:::

## requests and limits are different things

**What they do.** The `request` is a reservation used for scheduling. The
`limit` is enforced at runtime.

```yaml
resources:
  requests:
    memory: "128Mi"
    cpu: "100m"
  limits:
    memory: "256Mi"
    cpu: "500m"
```

`100m` is "100 millicores", a tenth of one CPU core. `128Mi` is mebibytes.

**The two are enforced completely differently**, and this surprises people:

| Resource | Over the limit |
| --- | --- |
| **Memory** | The container is **killed** — `OOMKilled`, exit 137 |
| **CPU** | The container is **throttled** — slowed, not killed |

:::note
Memory is not compressible, so the only way to enforce a memory limit is to kill
the process. CPU is compressible, so the kernel just gives it fewer slices. That
is why a pod with too little memory dies and a pod with too little CPU merely
gets slow — two very different symptoms from the same kind of mistake.
:::

```bash
$ kubectl get pods
NAME       READY   STATUS      RESTARTS      AGE
shop-api   0/1     OOMKilled   3 (42s ago)   2m
$ kubectl describe pod shop-api | grep -A3 "Last State"
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
      Started:      Sun, 01 Mar 2026 09:14:02 +0000
```

:::note
Exit code 137 again — the same 128 + 9 from the Docker lesson. The container was
killed by signal 9 for exceeding its memory limit.
:::

## Reading pod status

**What it does.** The `STATUS` column is your first diagnostic, and each value
points at a different layer.

| Status | What it means | Where to look |
| --- | --- | --- |
| `Running` | Containers started | — |
| `Pending` | Not placed on a node yet | `describe` — usually insufficient resources |
| `ContainerCreating` | Placed, pulling image or mounting volumes | `describe` events |
| `ImagePullBackOff` | Cannot fetch the image | Tag, registry, credentials |
| `CrashLoopBackOff` | Starts, exits, repeatedly | `logs --previous` |
| `OOMKilled` | Exceeded its memory limit | Raise the limit or fix the leak |
| `Completed` | Exited 0 — normal for a Job | — |
| `Terminating` | Shutting down | Stuck here means a slow or ignored SIGTERM |

:::warning
`READY 1/1` is a separate thing from `STATUS Running`. The status says the
container started; `READY` says its readiness probe passes. A pod can be
`Running` and `0/1` forever, and then receives no traffic — which is the subject
of the probes lesson.
:::

## describe and logs — the two that solve problems

**What they do.** `describe` shows the cluster's view, including events.
`logs` shows the application's view.

```bash
$ kubectl describe pod shop-api
Name:         shop-api
Namespace:    default
Node:         worker-2/10.0.1.12
Labels:       app=shop-api
Status:       Running
IP:           10.244.2.17
Containers:
  api:
    Image:          shop-api:1.0
    Port:           3000/TCP
    State:          Running
      Started:      Sun, 01 Mar 2026 09:12:44 +0000
    Ready:          True
    Restart Count:  0
    Limits:
      cpu:     500m
      memory:  256Mi
    Requests:
      cpu:     100m
      memory:  128Mi
Events:
  Type    Reason     Age   From               Message
  ----    ------     ----  ----               -------
  Normal  Scheduled  2m    default-scheduler  Successfully assigned default/shop-api to worker-2
  Normal  Pulled     2m    kubelet            Container image "shop-api:1.0" already present on machine
  Normal  Created    2m    kubelet            Created container api
  Normal  Started    2m    kubelet            Started container api
```

:::tip
Read `describe` from the bottom. The `Events` section is a timeline of what the
cluster tried, and for a broken pod the last event is usually the answer.
:::

```bash
$ kubectl logs shop-api
Listening on port 3000
$ kubectl logs shop-api --previous
Error: connect ECONNREFUSED 10.96.142.88:5432
    at TCPConnectWrap.afterConnect
```

:::tip
`--previous` is the flag worth memorising. For a crash-looping pod, plain `logs`
shows the container that is starting right now, which has usually printed nothing
yet. `--previous` shows the one that died, which is where the error is.
:::

## Multi-container pods

**What they do.** Containers in one pod share a network namespace — so they
reach each other on `localhost` — and can share volumes.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: shop-api
spec:
  initContainers:
    - name: wait-for-db
      image: busybox:1.36
      command: ["sh", "-c", "until nc -z shop-db 5432; do sleep 1; done"]
  containers:
    - name: api
      image: shop-api:1.0
      ports:
        - containerPort: 3000
    - name: log-shipper
      image: fluent-bit:3.1
      volumeMounts:
        - name: logs
          mountPath: /var/log/app
  volumes:
    - name: logs
      emptyDir: {}
```

```bash
$ kubectl get pod shop-api
NAME       READY   STATUS    RESTARTS   AGE
shop-api   2/2     Running   0          45s
$ kubectl logs shop-api -c log-shipper
[info] [fluent-bit] version=3.1.4
```

:::note
`READY 2/2` counts containers. With more than one, `kubectl logs` needs
`-c <container>` to say which.
:::

Two patterns worth knowing:

| Pattern | When it runs | Typical use |
| --- | --- | --- |
| `initContainers` | To completion, in order, **before** the main containers start | Waiting for a database — the Kubernetes answer to Compose's `depends_on` problem |
| Sidecars | Alongside the main container, sharing its network and volumes | A log shipper, a proxy, a metrics exporter |

:::warning
Do not put your app and its database in one pod. They scale together, restart
together and die together. One pod is one unit of scaling.
:::

## Why it works — the scheduler packs requests, not usage

The `requests` field is what decides which node a pod lands on, and
*requests*, not actual usage, is what gets added up. This is why a cluster can
show low CPU usage and still refuse to schedule anything.

```python
# A three-node cluster. Allocatable is what is left for your pods after
# the kubelet and system components take their share.
nodes = {
    "worker-1": {"cpu_m": 1800, "mem_mi": 3500},
    "worker-2": {"cpu_m": 1800, "mem_mi": 3500},
    "worker-3": {"cpu_m": 1800, "mem_mi": 3500},
}

# What each pod REQUESTS, and what it actually uses once running.
pods = [
    {"name": "shop-api-1",   "cpu_req":  500, "mem_req":  512, "cpu_used":  45},
    {"name": "shop-api-2",   "cpu_req":  500, "mem_req":  512, "cpu_used":  52},
    {"name": "shop-api-3",   "cpu_req":  500, "mem_req":  512, "cpu_used":  38},
    {"name": "queue-worker", "cpu_req": 1000, "mem_req": 1024, "cpu_used": 120},
    {"name": "reports",      "cpu_req": 1500, "mem_req": 2048, "cpu_used": 900},
    {"name": "analytics",    "cpu_req": 1000, "mem_req": 1024, "cpu_used":   0},
]

# Place each pod on the first node with room, the way the scheduler does.
free = {name: dict(capacity) for name, capacity in nodes.items()}
placed, pending = {}, []
for pod in pods:
    for node, room in free.items():
        if room["cpu_m"] >= pod["cpu_req"] and room["mem_mi"] >= pod["mem_req"]:
            room["cpu_m"] -= pod["cpu_req"]
            room["mem_mi"] -= pod["mem_req"]
            placed[pod["name"]] = node
            break
    else:
        pending.append(pod)

for name, node in placed.items():
    print(f"  {name:12} -> {node}")
for pod in pending:
    print(f"  {pod['name']:12} -> Pending (no node has {pod['cpu_req']}m free)")

requested = sum(p["cpu_req"] for p in pods if p["name"] in placed)
used = sum(p["cpu_used"] for p in pods if p["name"] in placed)
total = sum(n["cpu_m"] for n in nodes.values())

print()
print(f"cluster CPU                {total:>5}m")
print(f"requested by placed pods   {requested:>5}m  ({requested / total:.0%} reserved)")
print(f"actually used              {used:>5}m  ({used / total:.0%} busy)")
print()
print(f"{len(pending)} pod(s) cannot be scheduled while the cluster is "
      f"{used / total:.0%} busy.")
print("The scheduler adds up REQUESTS, not usage. Oversized requests")
print("reserve capacity nobody is using and nobody else can have.")
```

```output
  shop-api-1   -> worker-1
  shop-api-2   -> worker-1
  shop-api-3   -> worker-1
  queue-worker -> worker-2
  reports      -> worker-3
  analytics    -> Pending (no node has 1000m free)

cluster CPU                 5400m
requested by placed pods    4000m  (74% reserved)
actually used               1155m  (21% busy)

1 pod(s) cannot be scheduled while the cluster is 21% busy.
The scheduler adds up REQUESTS, not usage. Oversized requests
reserve capacity nobody is using and nobody else can have.
```

That gap between reserved and busy is the single most common Kubernetes capacity
problem. Somebody copies `cpu: 500m` into every manifest, nothing uses it, and
the cluster fills up at 14% utilisation.

:::tip
Set requests from measurement, not from habit — look at what the pod actually
uses under load and request a little above that, leaving the limit higher for
bursts.
:::

## Real-world scenarios

**"The pod is `Pending` and nothing is happening."**

```bash
$ kubectl describe pod shop-api | tail -3
Events:
  Warning  FailedScheduling  2m  default-scheduler  0/3 nodes are available:
           1 Insufficient memory, 2 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: }.
```

The message is precise: one node lacks memory and two are control-plane nodes
that do not accept ordinary workloads. Either lower the request, add a node, or
look at why only one worker is eligible.

**"`CrashLoopBackOff` and `kubectl logs` shows nothing."**

Use `--previous`. The current container has just started and has printed nothing
yet; the useful output belongs to the one that died.

```bash
$ kubectl logs shop-api --previous | tail -2
Error: DATABASE_URL is not set
```

**"`ImagePullBackOff` but the image definitely exists."**

```bash
$ kubectl describe pod shop-api | grep -A2 Warning
  Warning  Failed  30s  kubelet  Failed to pull image "shop-api:1.0":
           rpc error: code = NotFound desc = failed to pull and unpack image
```

Three usual causes: the tag does not exist in the registry, the registry needs
credentials the pod has no `imagePullSecrets` for, or the image was built
locally and never pushed — which is very common with a local cluster, where the
node cannot see your machine's Docker images.

**"The pod is `Running` but gets no traffic."**

Check `READY`. If it is `0/1`, the readiness probe is failing and the Service
has removed it from its endpoints. If it is `1/1`, check that the Service's
selector matches the pod's labels — `kubectl get pods -l <selector>` returning
nothing is the fastest way to confirm that.

**"It keeps being `OOMKilled` after exactly the same uptime."**

A leak, almost certainly. A consistent time-to-death means memory grows at a
steady rate until it hits the ceiling. Raising the limit moves the time, not the
cause — but it does buy you room to look, and `kubectl top pod` will show the
climb.

**"I deleted a pod and it came straight back."**

Something owns it. `kubectl get pod <name> -o jsonpath='{.metadata.ownerReferences}'`
names the ReplicaSet, which a Deployment owns. Scale or delete the Deployment
instead.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Writing bare pods | Nothing replaces them when a node dies, because nothing is watching | Write a Deployment |
| Depending on a pod's name or IP | Both change on every replacement | Use a Service |
| The same `requests` copied into every manifest | Capacity is reserved that nothing uses, and the cluster fills at low utilisation | Measure what the pod actually uses under load |
| A memory limit far above the request | The pod is scheduled somewhere that cannot satisfy its peak, and is killed there | Keep the gap small, and size the request from measurement |
| Forgetting `--previous` on a crash loop | You read the logs of the container that has not failed yet | `kubectl logs <pod> --previous` |
| An app and its database in one pod | They scale, restart and die as one unit | One pod is one unit of scaling |
| Expecting `ports:` to publish something | Like `EXPOSE`, it is documentation | A Service publishes |

## Practice

A pod has `requests: {cpu: 100m, memory: 128Mi}` and `limits: {cpu: 200m,
memory: 256Mi}`. Under load it tries to use 400m of CPU and 300Mi of memory.
What happens to each?

**The CPU is throttled to 200m.** The container keeps running and simply gets
fewer scheduler slices, so requests queue and latency rises. Nothing is logged,
nothing restarts, and the only symptom is that the application is slow — which
is why CPU throttling is so often diagnosed as a code problem.

**The memory kills it.** At 256Mi the kernel's OOM killer terminates the
container, Kubernetes records `OOMKilled` with exit code 137, and restarts it.
You will see the restart count climb in `kubectl get pods`.

The lesson is that these two failures look nothing alike from the outside. A
slow service with no errors points at CPU; a restarting service with exit 137
points at memory. Knowing which is which saves you looking in the wrong place.

:::keypoints
- A pod is one or more containers sharing an IP address, a port range and any volumes — the smallest thing Kubernetes runs.
- You rarely write one: a Deployment's `template:` section *is* a pod manifest.
- Nothing is wired by name. Services find pods by **label selector**, so a label typo fails silently.
- A `request` decides placement; a `limit` is enforced at runtime. Over a memory limit the container is **killed** (`OOMKilled`, exit 137); over a CPU limit it is merely **throttled**.
- `STATUS Running` and `READY 1/1` are different claims — a pod can be Running and `0/1` forever, receiving no traffic.
- The scheduler adds up **requests**, not usage, which is why a cluster fills up at 20% utilisation.
:::
