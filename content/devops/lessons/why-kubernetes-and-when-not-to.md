---
title: Why Kubernetes, and when not to use it
description: What Kubernetes actually gives you over Docker Compose, what it costs in moving parts, and the honest signs that you do not need it yet.
kind: lesson
track: devops
block: E · Kubernetes
order: 31
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Kubernetes keeps a declared number of containers running across many machines, replaces failed ones, and routes traffic to the healthy ones. It is worth its complexity when you have several machines, several services and frequent deploys. For one server and a handful of containers, Compose does the same job with far less to learn.
faq:
  - question: What does Kubernetes do that Docker Compose cannot?
    answer: It schedules containers across many machines, restarts them when a machine dies, rolls out new versions gradually with automatic rollback, and scales on demand. Compose runs containers on exactly one machine and does none of that.
  - question: Do I need Kubernetes for my project?
    answer: Probably not if you run one server. The usual signals that you do are several machines, more than a handful of services, deploys several times a day, and a requirement to survive a machine failing without anyone being woken up.
  - question: Is Kubernetes a replacement for Docker?
    answer: No, it runs containers that Docker builds. You still write Dockerfiles and push images. Kubernetes decides where those containers run, how many, and what happens when they fail.
  - question: What is the hardest part of Kubernetes?
    answer: Not the commands, which are few. It is that a cluster has many moving parts that can each fail in their own way, so debugging means knowing which layer to look at. That is why the cost only pays off at a certain size.
  - question: Can I run Kubernetes on one machine to learn?
    answer: Yes. kind, minikube and k3s all run a real cluster on a laptop. They are ideal for learning the objects and commands, and they teach you nothing about the operational cost, which is the part that decides whether you need it.
---

Kubernetes is a system for running containers across many machines. You tell it
what you want — "three copies of this image, reachable on port 80" — and it
works out where to put them, replaces them when they die, and keeps the count
right.

This page is the honest version of the pitch, including the part where the
answer is "use Compose".

On this page you will learn how to:

- see the one real difference between Compose and Kubernetes
- read the four fields every manifest has, and why `spec` is not `status`
- watch the reconciliation loop put back a pod you deleted
- decide honestly whether you have enough services to amortise the overhead

:::syntax
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-api
spec:
  replicas: 3
```

Four fields, every time. `spec` is your intent; `status` is reality.
:::

## What it actually gives you

| Capability | Docker Compose | Kubernetes |
| --- | --- | --- |
| Run containers | Yes | Yes |
| Across several machines | No | Yes |
| Restart a crashed container | Yes | Yes |
| Reschedule when a **machine** dies | No | Yes |
| Roll out a new version gradually | No | Yes |
| Roll back automatically on failure | No | Yes |
| Scale on CPU or custom metrics | No | Yes |
| Built-in service discovery and load balancing | Basic | Yes |
| Declarative, reconciled continuously | No | **Yes** |

That last row is the real difference, and it is worth understanding before any
command.

## The idea: declare, do not instruct

Docker is **imperative** — you tell it to do things:

```bash
$ docker run -d --name api --restart unless-stopped shop-api:1.0
```

Kubernetes is **declarative** — you describe the state you want, in YAML, and a
controller continuously makes reality match it:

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
```

```bash
$ kubectl apply -f deployment.yaml
deployment.apps/shop-api created
$ kubectl get pods
NAME                        READY   STATUS    RESTARTS   AGE
shop-api-7d4b8c9f5d-2xk9p   1/1     Running   0          18s
shop-api-7d4b8c9f5d-8mn4w   1/1     Running   0          18s
shop-api-7d4b8c9f5d-qp7vz   1/1     Running   0          18s
```

Now delete one and watch what happens:

```bash
$ kubectl delete pod shop-api-7d4b8c9f5d-2xk9p
pod "shop-api-7d4b8c9f5d-2xk9p" deleted
$ kubectl get pods
NAME                        READY   STATUS    RESTARTS   AGE
shop-api-7d4b8c9f5d-8mn4w   1/1     Running   0          94s
shop-api-7d4b8c9f5d-qp7vz   1/1     Running   0          94s
shop-api-7d4b8c9f5d-xr2bk   1/1     Running   0          3s
```

A new one appeared, three seconds old. Nobody told Kubernetes to create it. You
declared `replicas: 3`, a controller noticed there were two, and it fixed the
difference. That loop — observe, compare, correct — runs continuously and is the
whole of what Kubernetes is.

:::warning
It is also why `kubectl delete pod` is not how you stop something. The Deployment
will simply put it back.
:::

## Every manifest has the same four fields

Before any specific object, learn the shape. **Every** Kubernetes YAML file has
these four keys at the top level:

```yaml
apiVersion: apps/v1        # which API group and version this object belongs to
kind: Deployment           # what sort of object it is
metadata:                  # name, namespace, labels
  name: shop-api
spec:                      # what you want. The content differs per kind.
  replicas: 3
```

| Field | What it is |
| --- | --- |
| `apiVersion` | The API group and version. `v1` for core objects, `apps/v1` for Deployments. |
| `kind` | `Pod`, `Deployment`, `Service`, `ConfigMap`, `Ingress`, … |
| `metadata` | The object's name, its namespace, and its labels |
| `spec` | The state you want. This is the part that varies. |

:::note
Objects you read back from the cluster also have a `status` field, which the
controller writes and you never set. `spec` is your intent; `status` is reality.
:::

```bash
$ kubectl get deployment shop-api -o jsonpath='{.spec.replicas} desired, {.status.readyReplicas} ready'
3 desired, 3 ready
```

:::tip
When those two numbers disagree, something is wrong — and that is the first thing
to check for almost any problem.
:::

## The commands at a glance

Nine commands cover most days. The whole block uses these.

| Command | What it does |
| --- | --- |
| `kubectl apply -f <file>` | Create or update objects from YAML |
| `kubectl get <kind>` | List objects |
| `kubectl describe <kind> <name>` | Full detail, including recent events |
| `kubectl logs <pod>` | Container output |
| `kubectl exec -it <pod> -- sh` | Shell inside a container |
| `kubectl delete -f <file>` | Remove what that file created |
| `kubectl rollout status deploy/<name>` | Watch a deployment finish |
| `kubectl scale deploy/<name> --replicas=5` | Change the count directly |
| `kubectl get events --sort-by=.lastTimestamp` | What the cluster has been doing |

:::tip
`describe` and `events` are the two that solve problems. `get` tells you
something is broken; those two tell you why.
:::

## Why it works — reconciliation, and what it costs

The reconciliation loop is genuinely powerful and genuinely expensive. The
expense is **moving parts**: every piece can fail in its own way, and you have
to know which layer to look at.

Here is the comparison counted out for the same three services:

```python
# Running the same three services: an API, a worker and a database.
COMPOSE = {
    "config files":        1,      # compose.yaml
    "config lines":       38,
    "objects to understand": 3,    # service, volume, network
    "machines":            1,
    "components you operate": 2,   # docker engine, compose
    "survives a machine dying": False,
    "rolling deploys":     False,
}

KUBERNETES = {
    "config files":        6,      # deployment, service, ingress, configmap, secret, hpa
    "config lines":      214,
    "objects to understand": 12,   # pod, rs, deploy, svc, ingress, cm, secret, pv, pvc, sa, hpa, ns
    "machines":            3,
    "components you operate": 8,   # api server, etcd, scheduler, controller manager,
                                   # kubelet, kube-proxy, CNI, ingress controller
    "survives a machine dying": True,
    "rolling deploys":     True,
}

print(f"{'':26} {'Compose':>10} {'Kubernetes':>12}")
print("-" * 52)
for key in COMPOSE:
    left, right = COMPOSE[key], KUBERNETES[key]
    fmt = lambda v: ("yes" if v else "no") if isinstance(v, bool) else str(v)
    print(f"{key:26} {fmt(left):>10} {fmt(right):>12}")

print()
print(f"config is {KUBERNETES['config lines'] / COMPOSE['config lines']:.1f}x longer")
print(f"{KUBERNETES['components you operate'] - COMPOSE['components you operate']} "
      f"more components that can fail independently")
print()

# The resource the cluster spends on itself, before your app runs.
nodes = 3
system_pods_per_node = 3          # kubelet-managed: CNI, kube-proxy, metrics
control_plane_mb = 2048
system_mb_per_node = 350
overhead_mb = control_plane_mb + system_mb_per_node * nodes

print(f"a {nodes}-node cluster spends on itself before your app starts:")
print(f"  control plane      {control_plane_mb:>5} MB")
print(f"  per-node agents    {system_mb_per_node * nodes:>5} MB "
      f"({system_pods_per_node * nodes} system pods)")
print(f"  total              {overhead_mb:>5} MB")
print()
print("That overhead is fixed. It is trivial across 50 services and")
print("absurd across 3 -- which is the whole of the sizing question.")
```

```output
                              Compose   Kubernetes
----------------------------------------------------
config files                        1            6
config lines                       38          214
objects to understand               3           12
machines                            1            3
components you operate              2            8
survives a machine dying           no          yes
rolling deploys                    no          yes

config is 5.6x longer
6 more components that can fail independently

a 3-node cluster spends on itself before your app starts:
  control plane       2048 MB
  per-node agents     1050 MB (9 system pods)
  total               3098 MB

That overhead is fixed. It is trivial across 50 services and
absurd across 3 -- which is the whole of the sizing question.
```

The last line is the point. The overhead is roughly constant, so the question is
never "is Kubernetes good?" but "do I have enough services to amortise it?"

## When you genuinely need it

Any two of these and the trade starts to make sense:

| Signal | Why it matters |
| --- | --- |
| More than one machine | A single server has no scheduling problem to solve |
| More than a handful of services | The YAML cost is per service; the cluster cost is paid once |
| Deploys several times a day | Rolling updates with automatic rollback stop being a luxury |
| Nobody should be woken up | Rescheduling a pod when a node dies is the single most valuable thing here |
| Load that varies a lot | Autoscaling needs something to scale |

## When you do not

| Situation | What to use instead |
| --- | --- |
| One server | Compose, with a restart policy |
| A small team with no platform experience | Whatever you have — somebody must operate a cluster, and they stop writing features |
| A few services with steady load | A larger VM; you are paying for elasticity you never use |
| A hobby project | A managed container service or a plain VM |

:::note
Managed Kubernetes changes this calculation, but less than people hope. The
provider runs the control plane; you still own the manifests, the networking, the
resource limits, the probes and the debugging.
:::

## Real-world scenarios

**"We are on one VM with Compose and it is creaking. Kubernetes?"**

Find out what is creaking first. If it is a single machine running out of CPU,
a bigger machine is one line of configuration and keeps everything else the
same. If it is that a deploy causes downtime, that is a rolling-update problem
and worth the move. If it is that nobody can tell what is running where, that is
a process problem and Kubernetes will not fix it.

**"We moved to Kubernetes and deploys are slower."**

Common, and usually true at first. A rolling update waits for readiness probes
to pass on each new pod, which is slower than restarting a container — and that
wait is precisely what stops a broken release reaching users. If it is *much*
slower, the probe timings are usually the cause, which the probes lesson covers.

**"The cluster was fine and now nothing schedules."**

```bash
$ kubectl get pods
NAME                        READY   STATUS    RESTARTS   AGE
shop-api-7d4b8c9f5d-2xk9p   0/1     Pending   0          4m
$ kubectl describe pod shop-api-7d4b8c9f5d-2xk9p | tail -4
Events:
  Type     Reason            Age   From               Message
  ----     ------            ----  ----               -------
  Warning  FailedScheduling  4m    default-scheduler  0/3 nodes are available: 3 Insufficient cpu.
```

`Pending` means the scheduler cannot place it. The message says exactly why —
here, no node has enough free CPU for the pod's request.

:::tip
This is the pattern for every Kubernetes problem: `get` to see it, `describe` to
read the reason.
:::

**"Do we need Kubernetes to use containers?"**

No, and conflating the two is the commonest reason teams adopt it too early.
Containers are a packaging format and give you most of the benefit — identical
environments, fast deploys, clean dependencies — on a single machine with
Compose.

**"Our cloud bill tripled after we adopted it."**

Check the cluster overhead against what you run. Three nodes that each reserve
memory and CPU for system components, plus a load balancer per Service of type
`LoadBalancer`, is a real cost that does not exist on one VM. It is reasonable
across fifty services and not across five.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Adopting it for one service | You pay a fixed overhead for a benefit that is per service | Compose, plus a restart policy |
| `kubectl delete pod` to stop something | The Deployment puts it straight back | Scale to zero, or delete the Deployment |
| `kubectl run` as the normal way to start things | You get an unmanaged pod nothing will replace | Write a Deployment |
| Skipping `describe` when something is wrong | You guess at a cause the cluster already printed | Read the events at the bottom of `describe` |
| Expecting Kubernetes to fix an app that cannot restart cleanly | It restarts it repeatedly and surfaces the fault faster | That is useful, and it is not a fix |
| Conflating containers with Kubernetes | A team adopts a cluster to get identical environments | Containers alone give you that on one machine |

## Practice

A team runs four services on two VMs with Compose, deploys twice a week, and has
no on-call rota. They ask whether to move to Kubernetes. What do you ask them?

Three questions, in this order. **What breaks today?** If nothing does, the move
buys reliability they are not short of. **What happens when a VM dies?** If the
answer is "someone notices in the morning and that is acceptable", the headline
feature is worth little to them. **Who will operate the cluster?** Four services
and no platform engineer means the person adopting it becomes the platform
engineer, and stops shipping features.

On those numbers the answer is usually no, and the useful middle step is to fix
deploys on what they have — health checks, a reverse proxy, and starting the new
container before stopping the old one gets most of the way to zero-downtime
deploys without a cluster. Revisit when there are three or more machines, or
when somebody does go on call.

:::keypoints
- Docker is imperative — you tell it to do things. Kubernetes is declarative — you describe the state and a controller keeps reality matching it.
- Observe, compare, correct, continuously. That loop is the whole of what Kubernetes is.
- Every manifest has `apiVersion`, `kind`, `metadata` and `spec`. `status` is written by the controller.
- When `spec.replicas` and `status.readyReplicas` disagree, that is the first thing to look at.
- `get` tells you something is broken; `describe` and `get events` tell you why.
- The cluster's overhead is roughly fixed, so the question is never "is Kubernetes good" but "do I have enough services to amortise it".
:::
