---
title: Kubernetes taints, tolerations and node selection
description: Taints repel pods from a node, tolerations let specific pods ignore them, and nodeSelector and affinity pull pods toward nodes. With worked examples.
kind: lesson
track: devops
block: E · Kubernetes
order: 40
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A taint marks a node as repelling pods, and a toleration on a pod lets it ignore that taint. Taints push away, nodeSelector and affinity pull toward. A toleration only permits scheduling on a tainted node; it never guarantees the pod lands there.
faq:
  - question: What is the difference between a taint and a nodeSelector?
    answer: A taint is set on the node and repels every pod that does not tolerate it. A nodeSelector is set on the pod and restricts it to nodes with matching labels. One pushes away, the other pulls toward, and they are often used together.
  - question: Does a toleration mean my pod will run on that node?
    answer: No. A toleration only removes the objection. To make a pod prefer or require a particular node you also need a nodeSelector or node affinity, otherwise the scheduler may place it anywhere.
  - question: What do the three taint effects mean?
    answer: NoSchedule refuses new pods, PreferNoSchedule avoids them if it can, and NoExecute also evicts pods already running that do not tolerate it. NoExecute is the one that can empty a node.
  - question: Why does nothing schedule on my control plane node?
    answer: Because it carries a NoSchedule taint by default. That is deliberate, so your workloads cannot starve the API server. Only add a toleration for it on small single-node clusters where you have no choice.
  - question: When should I use affinity instead of nodeSelector?
    answer: Use nodeSelector for a simple required match on one label. Use node affinity when you need operators such as In or NotIn, or a soft preference rather than a hard requirement, which nodeSelector cannot express.
---

Two separate mechanisms decide where a pod can run, and they work in opposite
directions:

- **Taints** are on the **node** and **repel** pods. A pod needs a matching
  **toleration** to be allowed there at all.
- **nodeSelector** and **affinity** are on the **pod** and **attract** it to
  nodes with particular labels.

:::warning
The pairing that confuses everyone: a toleration permits, it does not attract. A
pod that tolerates a taint may still be scheduled anywhere else.
:::

On this page you will learn how to:

- keep taints and selectors apart: one repels, the other attracts
- read a taint's three effects, and why `NoExecute` empties a node
- pair a toleration with a `nodeSelector`, which is almost always required
- choose between `nodeSelector` and node affinity

:::syntax
```bash
kubectl taint nodes <node> <key>=<value>:NoSchedule
kubectl taint nodes <node> <key>=<value>:NoSchedule-
```

`key=value:effect`. The trailing `-` removes the taint.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl taint nodes <node> key=value:NoSchedule` | Add a taint |
| `kubectl taint nodes <node> key=value:NoSchedule-` | Remove it (note the trailing `-`) |
| `kubectl label nodes <node> disktype=ssd` | Label a node |
| `kubectl get nodes --show-labels` | See node labels |
| `kubectl describe node <node> \| grep Taints` | See a node's taints |
| `kubectl get nodes -o custom-columns=NAME:.metadata.name,TAINTS:.spec.taints` | All taints at once |

## Taints — repel pods from a node

**What they do.** Mark a node so that pods without a matching toleration are not
placed there.

```bash
$ kubectl taint nodes worker-3 workload=gpu:NoSchedule
node/worker-3 tainted
$ kubectl describe node worker-3 | grep -A1 Taints
Taints:             workload=gpu:NoSchedule
```

A taint is three parts — `key=value:effect` — and the effect is what matters:

| Effect | What it does |
| --- | --- |
| `NoSchedule` | No new pods without a toleration |
| `PreferNoSchedule` | Avoid if possible, but allow if there is nowhere else |
| `NoExecute` | No new pods **and evict running ones** that do not tolerate it |

:::warning
`NoExecute` is the dangerous one. Applying it to a busy node evicts every pod
that does not tolerate it, immediately.
:::

```bash
$ kubectl taint nodes worker-2 maintenance=true:NoExecute
node/worker-2 tainted
$ kubectl get pods -o wide | grep worker-2
shop-api-7d4b8c9f5d-8mn4w   1/1     Terminating   0   12m   10.244.2.17   worker-2
```

That is sometimes exactly what you want — draining a node for maintenance — but it
is not reversible for the pods already gone.

Kubernetes sets several taints itself:

```bash
$ kubectl get nodes -o custom-columns=NAME:.metadata.name,TAINTS:.spec.taints
NAME        TAINTS
control-1   [map[effect:NoSchedule key:node-role.kubernetes.io/control-plane]]
worker-1    <none>
worker-2    <none>
worker-3    [map[effect:NoSchedule key:workload value:gpu]]
```

:::note
The control-plane taint is why your pods never land on a control-plane node, and
it is deliberate: a workload that starves the API server takes the whole cluster
with it.
:::

## Tolerations — let a pod ignore a taint

**What they do.** Declare on the pod that a particular taint is acceptable.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-ml
spec:
  replicas: 2
  selector:
    matchLabels:
      app: shop-ml
  template:
    metadata:
      labels:
        app: shop-ml
    spec:
      tolerations:
        - key: workload
          operator: Equal
          value: gpu
          effect: NoSchedule
      nodeSelector:
        workload: gpu
      containers:
        - name: ml
          image: shop-ml:1.0
```

| Field | Meaning |
| --- | --- |
| `key` | The taint key to tolerate |
| `operator: Equal` | Tolerate this exact key and value |
| `operator: Exists` | Tolerate any value of this key |
| `effect` | Which effect to tolerate. Omit it to tolerate all three. |
| `tolerationSeconds` | For `NoExecute`: stay this long before being evicted |

Notice the manifest has both a toleration and a `nodeSelector`. That is the
correct pairing and the point of this page:

| Field | What it says |
| --- | --- |
| The toleration | "I am **allowed** on the GPU node" |
| The `nodeSelector` | "I **must be** on the GPU node" |

:::warning
With only the toleration, the scheduler is free to put the pod on any untainted
node — so your GPU workload ends up on a plain worker with no GPU, and nothing
reports an error.
:::

A toleration with no key tolerates **everything**, which is how DaemonSets run
on every node including the control plane:

```yaml
tolerations:
  - operator: Exists
```

## nodeSelector — require a label

**What it does.** Restricts a pod to nodes carrying a label.

```bash
$ kubectl label nodes worker-3 disktype=ssd
node/worker-3 labeled
$ kubectl get nodes -l disktype=ssd
NAME       STATUS   ROLES    AGE   VERSION
worker-3   Ready    <none>   22d   v1.31.2
```

```yaml
spec:
  nodeSelector:
    disktype: ssd
```

It is a plain equality match on every key given, with no operators and no
preferences.

:::warning
If nothing matches, the pod stays `Pending` forever.
:::

```bash
$ kubectl describe pod shop-db-0 | tail -2
  Warning  FailedScheduling  30s  default-scheduler  0/3 nodes are available:
           3 node(s) didn't match Pod's node affinity/selector.
```

## Node affinity — the expressive version

**What it does.** The same idea with operators, and with the option of a
*preference* rather than a requirement.

```yaml
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        nodeSelectorTerms:
          - matchExpressions:
              - key: topology.kubernetes.io/zone
                operator: In
                values: ["eu-west-1a", "eu-west-1b"]
      preferredDuringSchedulingIgnoredDuringExecution:
        - weight: 100
          preference:
            matchExpressions:
              - key: disktype
                operator: In
                values: ["ssd"]
```

| Part | Meaning |
| --- | --- |
| `required...` | A hard requirement. No match means `Pending`. |
| `preferred...` | A soft preference, with a `weight` from 1 to 100 |
| `operator: In` / `NotIn` / `Exists` / `DoesNotExist` / `Gt` / `Lt` | The comparison |

That example reads: **must** be in one of two zones, and **prefer** an SSD node
within them. `nodeSelector` cannot express either the two-value choice or the
preference.

:::note
The long field names are worth decoding once: `IgnoredDuringExecution` means the
rule is applied when scheduling and **not** re-checked afterwards. Relabel a node
and running pods stay where they are.
:::

## Why it works — repel, then attract

Scheduling is two filters applied in sequence. A node is eligible only if the pod
tolerates every taint on it **and** satisfies every selector the pod demands.
Running both over a small cluster shows why a toleration alone is not enough:

```python
nodes = {
    "control-1": {"labels": {"role": "control"},
                  "taints": [("node-role.kubernetes.io/control-plane", "", "NoSchedule")]},
    "worker-1":  {"labels": {"disktype": "hdd", "zone": "eu-west-1a"}, "taints": []},
    "worker-2":  {"labels": {"disktype": "hdd", "zone": "eu-west-1b"}, "taints": []},
    "worker-3":  {"labels": {"disktype": "ssd", "workload": "gpu", "zone": "eu-west-1a"},
                  "taints": [("workload", "gpu", "NoSchedule")]},
}

def tolerates(tolerations, taint):
    key, value, effect = taint
    for t in tolerations:
        if t.get("operator") == "Exists" and "key" not in t:
            return True                                   # tolerates everything
        if t.get("key") != key:
            continue
        if t.get("operator") == "Exists":
            return True
        if t.get("value") == value and t.get("effect", effect) == effect:
            return True
    return False

def eligible(pod):
    allowed = []
    for name, node in nodes.items():
        blocked = [t for t in node["taints"] if not tolerates(pod["tolerations"], t)]
        if blocked:
            continue                                      # repelled by a taint
        if not pod["selector"].items() <= node["labels"].items():
            continue                                      # not attracted here
        allowed.append(name)
    return allowed

pods = {
    "plain app, no toleration, no selector":
        {"tolerations": [], "selector": {}},
    "GPU app, toleration only":
        {"tolerations": [{"key": "workload", "operator": "Equal",
                          "value": "gpu", "effect": "NoSchedule"}],
         "selector": {}},
    "GPU app, toleration + nodeSelector":
        {"tolerations": [{"key": "workload", "operator": "Equal",
                          "value": "gpu", "effect": "NoSchedule"}],
         "selector": {"workload": "gpu"}},
    "GPU app, nodeSelector only":
        {"tolerations": [], "selector": {"workload": "gpu"}},
    "DaemonSet, tolerates everything":
        {"tolerations": [{"operator": "Exists"}], "selector": {}},
}

for label, pod in pods.items():
    allowed = eligible(pod)
    print(f"{label}")
    print(f"    eligible nodes: {', '.join(allowed) if allowed else 'NONE -- stays Pending'}")
    # Only a GPU workload is harmed by landing somewhere without a GPU.
    if "GPU" in label and len(allowed) > 1:
        without_gpu = [n for n in allowed if "workload" not in nodes[n]["labels"]]
        print(f"    {len(without_gpu)} of those have no GPU: {', '.join(without_gpu)}")
    if "DaemonSet" in label:
        print(f"    which is the point -- a node agent must run everywhere")
    print()

print("The two rows to compare:")
print("  toleration only      -> allowed on 3 nodes, only one of which has a GPU")
print("  nodeSelector only    -> allowed NOWHERE, because the taint still repels it")
print("  both together        -> exactly the GPU node, which is the intent")
```

```output
plain app, no toleration, no selector
    eligible nodes: worker-1, worker-2

GPU app, toleration only
    eligible nodes: worker-1, worker-2, worker-3
    2 of those have no GPU: worker-1, worker-2

GPU app, toleration + nodeSelector
    eligible nodes: worker-3

GPU app, nodeSelector only
    eligible nodes: NONE -- stays Pending

DaemonSet, tolerates everything
    eligible nodes: control-1, worker-1, worker-2, worker-3
    which is the point -- a node agent must run everywhere

The two rows to compare:
  toleration only      -> allowed on 3 nodes, only one of which has a GPU
  nodeSelector only    -> allowed NOWHERE, because the taint still repels it
  both together        -> exactly the GPU node, which is the intent
```

Those three rows are the whole lesson.

**Toleration only** makes the pod eligible for the GPU node *and* every plain
worker — so two of its three possible homes have no GPU, and nothing warns you.

**nodeSelector only** gets you `Pending`, because the selector points at the GPU
node and the taint still refuses entry. This is the confusing one: the label is
right, the node exists, and the pod will not schedule.

**Both together** is the intent, and it is why the two mechanisms are nearly
always written as a pair.

:::note
The DaemonSet tolerating everything is eligible for the control plane too, which
is exactly how node-level agents get to run there.
:::

## Real-world scenarios

**"The pod is `Pending` and says `untolerated taint`."**

```bash
$ kubectl describe pod shop-ml-0 | tail -2
  Warning  FailedScheduling  25s  default-scheduler  0/4 nodes are available:
           1 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: },
           3 node(s) didn't match Pod's node affinity/selector.
```

Read both halves: one node repelled it by taint, three did not match its
selector. So the selector points somewhere that does not exist — check
`kubectl get nodes --show-labels` against the selector.

**"Our GPU pods are running on ordinary nodes."**

Toleration without `nodeSelector`. Add the selector; the toleration alone only
removes the objection.

**"Tainting a node emptied it instantly."**

That is `NoExecute`. Use `NoSchedule` to stop *new* pods while leaving existing
ones alone, or `kubectl drain`, which respects PodDisruptionBudgets and evicts
gracefully.

**"How do I take a node out of service properly?"**

```bash
$ kubectl cordon worker-2
node/worker-2 cordoned
$ kubectl drain worker-2 --ignore-daemonsets --delete-emptydir-data
node/worker-2 drained
```

:::tip
`cordon` marks it unschedulable, `drain` evicts the pods respecting disruption
budgets. Afterwards, `kubectl uncordon worker-2`. This is nearly always better
than a manual `NoExecute` taint.
:::

**"Pods were evicted and I taint nothing."**

Kubernetes adds taints automatically on node problems —
`node.kubernetes.io/not-ready`, `memory-pressure`, `disk-pressure`,
`unreachable`. `kubectl describe node` shows them, and they are a symptom rather
than a cause: look at why the node is under pressure.

**"I want pods spread across zones, not stacked on one node."**

That is not affinity but `topologySpreadConstraints`, which expresses "keep these
pods evenly distributed across this topology key". Affinity attracts; spread
constraints balance.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Toleration without `nodeSelector` | Permitted everywhere, attracted nowhere — the GPU pod runs on a plain worker and fails at runtime | Add the matching selector |
| `nodeSelector` at a tainted node with no toleration | Permanently `Pending`, with the label looking correct | Add the toleration too |
| `NoExecute` to stop new scheduling | Every pod that does not tolerate it is evicted immediately | `NoSchedule`, or `kubectl drain` |
| Forgetting the trailing `-` when removing a taint | You add it again instead of removing it | `key=value:NoSchedule-` |
| `operator: Exists` with no key on an ordinary workload | It becomes eligible for nodes reserved for something else, including the control plane | Reserve that only for node-level agents |
| Expecting a relabelled node to move running pods | `IgnoredDuringExecution` means scheduling-time only | Recreate the pods if the placement must change |
| Reaching for affinity to spread pods across zones | Affinity attracts; it does not balance | `topologySpreadConstraints` |

## Practice

A node is labelled `workload=gpu` and tainted `workload=gpu:NoSchedule`. Your
pod has the matching toleration but no `nodeSelector`, and the cluster has three
other untainted nodes. Where can the pod run, and what is likely to happen?

It is eligible for **all four nodes** — the toleration removes the GPU node's
objection, and nothing stops it from using the other three. With three untainted
nodes and one tainted one, the scheduler will most often place it somewhere
without a GPU, and the pod will start successfully and then fail at runtime when
it looks for a device that is not there.

The fix is to add `nodeSelector: {workload: gpu}`, which turns four eligible
nodes into one.

:::tip
The general rule worth remembering: taints and tolerations control *permission*,
labels and selectors control *placement*. You almost always need both, and the
failure from having only the toleration is silent.
:::

:::keypoints
- Taints live on the **node** and repel pods. Selectors and affinity live on the **pod** and attract it.
- A toleration permits; it does not attract. Without a `nodeSelector` the pod may land anywhere.
- A `nodeSelector` pointing at a tainted node with no toleration stays `Pending` forever.
- `NoSchedule` stops new pods; `NoExecute` also evicts the ones already running.
- `requiredDuringScheduling` is a hard rule, `preferredDuringScheduling` is a weighted preference — and `IgnoredDuringExecution` means neither is re-checked later.
- Use `cordon` and `drain` to take a node out of service, not a manual `NoExecute` taint.
:::
