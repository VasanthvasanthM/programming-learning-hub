---
title: Kubernetes namespaces, quotas and RBAC — with examples
description: Divide a cluster with namespaces, cap what each may use with ResourceQuota and LimitRange, and control who may do what with Roles and RoleBindings.
kind: lesson
track: devops
block: E · Kubernetes
order: 44
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A namespace groups objects and scopes their names, so two teams can both have a service called api. A ResourceQuota caps what a namespace may request in total, a LimitRange supplies per-pod defaults, and RBAC decides which accounts may perform which verbs on which resources.
faq:
  - question: Does a namespace isolate anything by itself?
    answer: No. It scopes names and gives you something to attach quotas and permissions to, but pods in different namespaces can still reach each other over the network. Network isolation needs NetworkPolicy.
  - question: Why did my pod get rejected for having no resource limits?
    answer: Because a ResourceQuota that caps CPU or memory requires every pod to declare them. Without a request there is nothing to count against the quota, so the pod is refused. A LimitRange supplies defaults and fixes it.
  - question: What is the difference between a Role and a ClusterRole?
    answer: A Role grants permissions inside one namespace; a ClusterRole grants them cluster-wide or covers cluster-scoped resources such as nodes. A RoleBinding can attach a ClusterRole to a single namespace, which is the common pattern.
  - question: How do I check what I am allowed to do?
    answer: kubectl auth can-i answers for yourself, and adding --as impersonates another user or service account. It is the quickest way to test a Role before handing it to anyone.
  - question: Is granting get on secrets dangerous?
    answer: Yes. Reading a Secret gives you its value, because the contents are only base64-encoded. Granting get on secrets in a namespace is equivalent to handing over every credential in it.
---

A cluster shared by several teams or environments needs three separate things,
and they are often confused with one another:

- **Namespaces** scope *names* and give you something to attach rules to.
- **ResourceQuota and LimitRange** cap *how much* a namespace may consume.
- **RBAC** controls *who may do what*.

:::note
A namespace on its own enforces nothing. It is the handle the other two grab.
:::

On this page you will learn how to:

- keep namespaces, quotas and RBAC apart — they do three different jobs
- pair a ResourceQuota with a LimitRange, and why one without the other fails silently
- read the four RBAC objects, and the two verbs people always miss
- test a permission before granting it

:::syntax
```bash
kubectl auth can-i <verb> <resource> -n <namespace>
kubectl auth can-i --list -n <namespace> --as=<subject>
```

Ask before you grant. `--as` checks somebody else's access.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl get namespaces` | List them |
| `kubectl get pods -n <ns>` | Work in one namespace |
| `kubectl get pods -A` | Across every namespace |
| `kubectl config set-context --current --namespace=<ns>` | Change the default |
| `kubectl get resourcequota -n <ns>` | **Used against hard limits** |
| `kubectl describe limitrange -n <ns>` | Per-pod defaults and bounds |
| `kubectl auth can-i <verb> <resource>` | Test a permission |
| `kubectl auth can-i --list -n <ns>` | Everything you may do there |

## Namespaces

**What they do.** Group objects and scope their names.

```bash
$ kubectl create namespace shop-staging
namespace/shop-staging created
$ kubectl get namespaces
NAME              STATUS   AGE
default           Active   22d
kube-system       Active   22d
kube-public       Active   22d
shop-production   Active   4d
shop-staging      Active   6s
```

Names are unique **per namespace**, so the same Service name can exist twice:

```bash
$ kubectl get svc -A | grep shop-api
shop-production   shop-api   ClusterIP   10.96.142.88   <none>   80/TCP
shop-staging      shop-api   ClusterIP   10.96.201.14   <none>   80/TCP
```

Cross-namespace DNS uses the longer form, which the services lesson introduced:

```bash
$ kubectl exec -n shop-staging deploy/shop-web -- wget -qO- http://shop-api/health
{"status":"ok","env":"staging"}
$ kubectl exec -n shop-staging deploy/shop-web -- wget -qO- http://shop-api.shop-production/health
{"status":"ok","env":"production"}
```

:::warning
That second command working is the point about isolation. Nothing stopped a
staging pod from reaching production — namespaces do not isolate the network. For
that you need a `NetworkPolicy`.
:::

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: deny-other-namespaces
  namespace: shop-production
spec:
  podSelector: {}
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector: {}        # only pods in this namespace
```

:::warning
A NetworkPolicy needs a CNI that implements it. With one that does not, the object
applies cleanly and enforces nothing — the same trap as an Ingress with no
controller.
:::

Note also that some objects are **not** namespaced at all:

```bash
$ kubectl api-resources --namespaced=false | head -5
NAME                 SHORTNAMES   APIVERSION   NAMESPACED   KIND
namespaces           ns           v1           false        Namespace
nodes                no           v1           false        Node
persistentvolumes    pv           v1           false        PersistentVolume
clusterroles                      rbac.../v1   false        ClusterRole
```

:::note
PersistentVolumes are cluster-scoped while PersistentVolumeClaims are not, which
is why a claim can only bind within its own namespace.
:::

## ResourceQuota

**What it does.** Caps the total a namespace may request or create.

```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: shop-staging-quota
  namespace: shop-staging
spec:
  hard:
    requests.cpu: "4"
    requests.memory: 8Gi
    limits.cpu: "8"
    limits.memory: 16Gi
    pods: "20"
    persistentvolumeclaims: "5"
    services.loadbalancers: "1"
```

```bash
$ kubectl get resourcequota -n shop-staging
NAME                 AGE   REQUEST                                              LIMIT
shop-staging-quota   1m    persistentvolumeclaims: 2/5, pods: 7/20,
                           requests.cpu: 1200m/4, requests.memory: 2304Mi/8Gi   limits.cpu: 3/8, limits.memory: 5Gi/16Gi
```

:::tip
Used against hard, for every counted resource. That output is the single most
useful thing here: when a deploy starts failing, it tells you which dimension ran
out.
:::

`services.loadbalancers: "1"` is worth noticing — quotas cap *object counts* as well
as compute, which is how you stop a team accidentally creating twelve cloud load
balancers.

:::warning
Once a quota caps `requests.cpu` or `requests.memory`, every pod in that namespace
must declare them.
:::

```bash
$ kubectl apply -f deployment.yaml
deployment.apps/shop-worker created
$ kubectl get pods -n shop-staging
No resources found in shop-staging namespace.
$ kubectl describe rs -n shop-staging shop-worker-5f8d2c1a | tail -2
  Warning  FailedCreate  8s  replicaset-controller  Error creating: pods
           "shop-worker-5f8d2c1a-" is forbidden: failed quota: shop-staging-quota:
           must specify limits.cpu for: worker; limits.memory for: worker
```

:::warning
The Deployment was accepted and no pods exist. Nothing is wrong with the
Deployment — the ReplicaSet is being refused, and the message only appears if you
look at the ReplicaSet rather than the Deployment. This is one of the most
confusing failures in Kubernetes, and a LimitRange prevents it.
:::

## LimitRange

**What it does.** Supplies default requests and limits for pods that omit them,
and bounds what they may ask for.

```yaml
apiVersion: v1
kind: LimitRange
metadata:
  name: shop-staging-defaults
  namespace: shop-staging
spec:
  limits:
    - type: Container
      default:                 # becomes limits
        cpu: "500m"
        memory: 512Mi
      defaultRequest:          # becomes requests
        cpu: "100m"
        memory: 128Mi
      max:
        cpu: "2"
        memory: 4Gi
      min:
        cpu: "10m"
        memory: 16Mi
```

```bash
$ kubectl apply -f limitrange.yaml
limitrange/shop-staging-defaults created
$ kubectl apply -f deployment.yaml
deployment.apps/shop-worker created
$ kubectl get pods -n shop-staging -l app=shop-worker
NAME                          READY   STATUS    RESTARTS   AGE
shop-worker-5f8d2c1a-k2m4x    1/1     Running   0          6s
$ kubectl get pod -n shop-staging shop-worker-5f8d2c1a-k2m4x \
    -o jsonpath='{.spec.containers[0].resources}'
{"limits":{"cpu":"500m","memory":"512Mi"},"requests":{"cpu":"100m","memory":"128Mi"}}
```

The same manifest now works. The pod declared nothing; the LimitRange filled it
in. `max` also means a single pod cannot swallow the whole namespace quota.

:::tip
Pair a ResourceQuota with a LimitRange, always. A quota without defaults rejects
every manifest that does not set resources, and the rejection is hidden one object
down.
:::

## RBAC — who may do what

**What it does.** Four object types, and the shape is simple once you see it.

```text
   SUBJECT                 BINDING                 ROLE
   who                     joins them              what is allowed

   User alice      --+
   Group devs      --+-->  RoleBinding      -->    Role
   ServiceAccount  --+     (in a namespace)        (verbs on resources,
                                                    in that namespace)

                           ClusterRoleBinding -->  ClusterRole
                           (cluster-wide)          (verbs on resources,
                                                    anywhere, plus nodes/PVs)
```

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  namespace: shop-staging
  name: deploy-manager
rules:
  - apiGroups: ["apps"]
    resources: ["deployments"]
    verbs: ["get", "list", "watch", "create", "update", "patch"]
  - apiGroups: [""]
    resources: ["pods", "pods/log"]
    verbs: ["get", "list", "watch"]
  - apiGroups: [""]
    resources: ["configmaps"]
    verbs: ["get", "list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  namespace: shop-staging
  name: devs-deploy-staging
subjects:
  - kind: Group
    name: developers
    apiGroup: rbac.authorization.k8s.io
roleRef:
  kind: Role
  name: deploy-manager
  apiGroup: rbac.authorization.k8s.io
```

| Field | What it does |
| --- | --- |
| `apiGroups` | `""` is the core group (pods, services, secrets) |
| `resources` | Plural, lower case. `pods/log` is a subresource. |
| `verbs` | `get` `list` `watch` `create` `update` `patch` `delete` |
| `subjects` | Users, Groups or ServiceAccounts |
| `roleRef` | The Role or ClusterRole to grant. **Immutable.** |

Two details that catch people:

| Detail | What it looks like |
| --- | --- |
| `list` is not implied by `get` | You can fetch a pod whose name you know, and `kubectl get pods` is forbidden |
| `pods/log` is a separate resource | `kubectl get pods` works and `kubectl logs` does not |

## Testing permissions

**What it does.** `kubectl auth can-i` answers before you hand a role to anyone.

```bash
$ kubectl auth can-i create deployments -n shop-staging
yes
$ kubectl auth can-i delete deployments -n shop-staging
no
$ kubectl auth can-i get secrets -n shop-staging
no
```

And for somebody else, by impersonation:

```bash
$ kubectl auth can-i create deployments -n shop-staging --as=system:serviceaccount:shop-staging:ci
yes
$ kubectl auth can-i get secrets -n shop-production --as=system:serviceaccount:shop-staging:ci
no
$ kubectl auth can-i --list -n shop-staging --as=system:serviceaccount:shop-staging:ci
Resources                     Non-Resource URLs   Resource Names   Verbs
deployments.apps              []                  []               [get list watch create update patch]
pods                          []                  []               [get list watch]
pods/log                      []                  []               [get list watch]
configmaps                    []                  []               [get list]
```

:::tip
`--as` requires impersonation rights, which cluster administrators have. It is the
right way to verify a role rather than logging in as the service account.
:::

## Why it works — both quota and RBAC are matching rules

Admission is two independent gates: RBAC decides whether you may *ask*, and the
quota decides whether the cluster can *afford* it. Running both over a set of
requests shows where each one bites:

```python
# --- the quota gate ---
quota = {"requests.cpu": 4000, "requests.memory": 8192, "pods": 20}   # millicores, Mi
used  = {"requests.cpu": 1200, "requests.memory": 2304, "pods": 7}

limitrange_defaults = {"cpu": 100, "memory": 128}

def admit(name, replicas, cpu, memory):
    """Would this Deployment's pods be admitted?"""
    if cpu is None or memory is None:
        if limitrange_defaults:
            cpu = cpu if cpu is not None else limitrange_defaults["cpu"]
            memory = memory if memory is not None else limitrange_defaults["memory"]
            note = "(defaults from LimitRange)"
        else:
            return False, "forbidden: must specify requests", ""
    else:
        note = ""
    wants = {"requests.cpu": cpu * replicas,
             "requests.memory": memory * replicas,
             "pods": replicas}
    for key, amount in wants.items():
        if used[key] + amount > quota[key]:
            return False, f"exceeded quota on {key}: " \
                          f"{used[key]}+{amount} > {quota[key]}", note
    return True, "admitted", note

requests = [
    ("shop-web",     3, 200, 256),
    ("shop-worker",  2, None, None),     # declares nothing
    ("shop-batch",   8, 400, 512),       # too much cpu
    ("shop-many",   14, 10,  16),        # too many pods
]

print("quota gate")
for name, replicas, cpu, memory in requests:
    ok, reason, note = admit(name, replicas, cpu, memory)
    mark = "OK " if ok else "NO "
    print(f"  {mark} {name:12} x{replicas:<3} {reason} {note}")

print(f"\n  without a LimitRange, shop-worker would be refused instead,")
print(f"  and the message appears on the ReplicaSet, not the Deployment")

# --- the RBAC gate ---
# The deploy-manager Role from above, exactly as written.
role_rules = [
    {"apiGroups": ["apps"], "resources": ["deployments"],
     "verbs": ["get", "list", "watch", "create", "update", "patch"]},
    {"apiGroups": [""], "resources": ["pods", "pods/log"],
     "verbs": ["get", "list", "watch"]},
    {"apiGroups": [""], "resources": ["configmaps"],
     "verbs": ["get", "list"]},
]

def can_i(verb, resource, group=""):
    for rule in role_rules:
        if group not in rule["apiGroups"] and "*" not in rule["apiGroups"]:
            continue
        if resource not in rule["resources"] and "*" not in rule["resources"]:
            continue
        if verb in rule["verbs"] or "*" in rule["verbs"]:
            return True
    return False

checks = [
    ("create", "deployments", "apps"),
    ("delete", "deployments", "apps"),
    ("get",    "pods",        ""),
    ("get",    "pods/log",    ""),
    ("list",   "configmaps",  ""),
    ("delete", "configmaps",  ""),
    ("get",    "secrets",     ""),
]

print("\nRBAC gate -- kubectl auth can-i")
for verb, resource, group in checks:
    allowed = "yes" if can_i(verb, resource, group) else "no"
    shown = f"{resource}.{group}" if group else resource
    print(f"  {verb:7} {shown:20} {allowed}")

print("\nRBAC is purely additive: there is no 'deny' rule, so a permission")
print("is granted if ANY binding allows it. Removing access means removing")
print("the binding, never adding a deny.")
```

```output
quota gate
  OK  shop-web     x3   admitted
  OK  shop-worker  x2   admitted (defaults from LimitRange)
  NO  shop-batch   x8   exceeded quota on requests.cpu: 1200+3200 > 4000
  NO  shop-many    x14  exceeded quota on pods: 7+14 > 20

  without a LimitRange, shop-worker would be refused instead,
  and the message appears on the ReplicaSet, not the Deployment

RBAC gate -- kubectl auth can-i
  create  deployments.apps     yes
  delete  deployments.apps     no
  get     pods                 yes
  get     pods/log             yes
  list    configmaps           yes
  delete  configmaps           no
  get     secrets              no

RBAC is purely additive: there is no 'deny' rule, so a permission
is granted if ANY binding allows it. Removing access means removing
the binding, never adding a deny.
```

Three things that output settles.

**The LimitRange is what makes `shop-worker` work.** Without it the pod declares
nothing, the quota has nothing to count, and it is refused — with the message
hidden on the ReplicaSet.

**A quota can be exceeded on any dimension independently.** `shop-batch` fits the
pod count easily and fails on CPU; `shop-many` uses trivial CPU and fails on the
pod count. The `kubectl get resourcequota` output tells you which.

:::warning
RBAC has no deny. Permissions are the union of every binding that applies, so you
cannot subtract access by adding a rule — you have to find and remove the binding
that grants it. That is the single most important property to internalise before
writing roles.
:::

## Real-world scenarios

**"The Deployment exists but there are no pods and no error."**

A quota is refusing the pods. The Deployment is fine; look at the ReplicaSet:

```bash
$ kubectl describe rs -n shop-staging | grep -A2 FailedCreate
```

Nine times in ten it is missing requests, and a LimitRange is the fix.

**"`kubectl get pods` works but `kubectl logs` is forbidden."**

`pods/log` is a separate resource from `pods`. Add it to the role.

**"A developer can see a pod if they know its name but cannot list pods."**

The role grants `get` without `list`. They are independent verbs.

**"We added a deny rule and it did nothing."**

There is no deny in RBAC. Find the binding that grants the access —
`kubectl get rolebindings,clusterrolebindings -A -o wide` — and remove the
subject from it.

**"Deleting a namespace is stuck in `Terminating`."**

Something in it has a finalizer that is not completing, often a custom resource
whose controller is gone. `kubectl get all -n <ns>` and
`kubectl api-resources --verbs=list --namespaced -o name` to find what remains.
:::warning
Forcibly clearing finalizers is a last resort and leaves orphaned cloud resources
behind.
:::

**"Staging reached production and nobody noticed."**

Namespaces do not isolate the network. Add a NetworkPolicy, and confirm your CNI
actually enforces it — test it with a pod rather than trusting that the object
exists.

**"Which ServiceAccount is my pod using?"**

:::note
`default` in its namespace, unless you set `serviceAccountName`. The `default`
account has almost no permissions, which is right — but it also means a pod that
needs to talk to the API must be given an account deliberately.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A ResourceQuota with no LimitRange | Every manifest without resources is refused, and the error hides on the ReplicaSet | Add a LimitRange with `defaultRequest` |
| Expecting a namespace to isolate traffic | A staging pod reaches production and nothing stops it | A NetworkPolicy, on a CNI that enforces it |
| Granting `get` on secrets broadly | It is equivalent to handing over every value in the namespace | Withhold it, or move the values to an external manager |
| Granting `get` without `list` | `kubectl` half works: you can fetch a pod by name and not enumerate them | They are independent verbs |
| Forgetting `pods/log` | `kubectl get pods` works and `kubectl logs` is forbidden | Add the subresource to the role |
| Trying to deny with RBAC | Nothing happens; there is no deny rule | Find the binding with `kubectl get rolebindings,clusterrolebindings -A -o wide` and remove the subject |
| A NetworkPolicy on a CNI that ignores it | The object applies cleanly and enforces nothing | Test it with a real pod, not by reading the manifest |

## Practice

A namespace has `requests.cpu: "4"` in its quota and currently uses 1200m across
7 pods. A team applies a Deployment with `replicas: 3` and no resource fields,
and there is no LimitRange. What happens, and where do they see it?

**No pods are created**, and `kubectl get deployments` shows `0/3` with no
obvious error. The quota caps `requests.cpu`, so every pod must declare a CPU
request; these declare nothing, so the ReplicaSet controller is refused at
admission.

They see it only by looking one level down:
`kubectl describe rs -n <ns>` shows
`forbidden: failed quota: must specify requests.cpu`. The Deployment itself
reports nothing useful, which is why this wastes so much time.

Two fixes, and you want both. Add a **LimitRange** with `defaultRequest`, so
manifests that omit resources still get sensible values — that solves it for
everyone, not just this team. And set requests explicitly in the Deployment,
because the right value for *this* workload is a decision somebody should make
rather than inherit from a namespace default.

:::keypoints
- A namespace scopes **names** and gives the other two something to attach to. It enforces nothing by itself.
- Namespaces do not isolate the network — that needs a NetworkPolicy, and a CNI that implements it.
- A ResourceQuota on `requests.*` means every pod must declare them, and the refusal appears on the **ReplicaSet**, not the Deployment.
- A LimitRange supplies the defaults that make those manifests work. Always pair the two.
- `list` is not implied by `get`, and `pods/log` is a separate resource from `pods`.
- RBAC is purely additive: there is no deny. To remove access you remove the binding that grants it.
:::
