---
title: Kubernetes persistent volumes and claims — with examples
description: How storage outlives a pod. PersistentVolume, PersistentVolumeClaim and StorageClass explained, with the binding rules and the access modes that trip people up.
kind: lesson
track: devops
block: E · Kubernetes
order: 41
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A PersistentVolumeClaim is a request for storage and a PersistentVolume is the storage itself. A pod mounts the claim, not the volume, so the same manifest works on any cluster. A StorageClass creates the volume on demand, which is how nearly all clusters do it now.
faq:
  - question: What is the difference between a PV and a PVC?
    answer: A PersistentVolume is a piece of storage that exists in the cluster. A PersistentVolumeClaim is a request for some, stating size and access mode. Pods reference the claim, so the application manifest does not need to know what the storage actually is.
  - question: Do I need to create PersistentVolumes myself?
    answer: Usually not. With a StorageClass the cluster provisions a volume automatically when a claim appears, which is called dynamic provisioning. You write only the claim, and that is what almost every managed cluster does.
  - question: Why is my PVC stuck in Pending?
    answer: Either no StorageClass can provision it, or no existing volume matches the size, access mode and class you asked for. kubectl describe pvc gives the reason, and with a static volume it is usually the access mode rather than the size.
  - question: Can several pods write to the same volume?
    answer: Only if the access mode is ReadWriteMany, and most block storage does not support it. ReadWriteOnce means one node at a time, which is the default for cloud disks and the reason a second replica stays Pending.
  - question: What happens to my data when the claim is deleted?
    answer: It depends on the reclaim policy. Delete, which is the usual default, destroys the volume with the claim. Retain keeps it so the data survives, and somebody must then clean it up by hand.
---

A container's filesystem dies with the container. Anything that must outlive it —
a database, uploaded files — needs storage that exists independently.

Kubernetes splits that into two objects deliberately:

- A **PersistentVolumeClaim (PVC)** is a *request*: "I need 20 GB that one node
  can write to."
- A **PersistentVolume (PV)** is the *storage itself*: a cloud disk, an NFS
  export, a local directory.

:::note
Your pod mounts the claim, never the volume. That separation is the whole point:
the same Deployment manifest works on a laptop cluster and on a cloud cluster,
because only the claim is in it.
:::

On this page you will learn how to:

- tell a claim from a volume, and why your pod only ever names the claim
- read the four access modes, and why RWO means one **node**
- avoid the reclaim policy that makes `kubectl delete pvc` destroy a database
- diagnose a `Pending` claim from the four binding rules

:::syntax
```yaml
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: shop-data
```

The pod mounts the **claim**. The volume behind it is the cluster's business.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl get pvc` | Claims, their status and what they bound to |
| `kubectl get pv` | The volumes themselves, and their reclaim policy |
| `kubectl describe pvc <name>` | **Why a claim is still Pending** |
| `kubectl get storageclass` | What can be provisioned, and the default |
| `kubectl delete pvc <name>` | Release it — and possibly destroy the data |

## Dynamic provisioning — the normal case

**What it does.** You write a claim; the cluster creates the volume to match.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: shop-data
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: standard
  resources:
    requests:
      storage: 20Gi
```

```bash
$ kubectl apply -f pvc.yaml
persistentvolumeclaim/shop-data created
$ kubectl get pvc
NAME        STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   AGE
shop-data   Bound    pvc-8f3c1a2e-4b7d-4e91-a6c3-2d8f5b1e9c04   20Gi       RWO            standard       6s
$ kubectl get pv
NAME                                       CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS   CLAIM               STORAGECLASS
pvc-8f3c1a2e-4b7d-4e91-a6c3-2d8f5b1e9c04   20Gi       RWO            Delete           Bound    default/shop-data   standard
```

:::note
Nobody created that PV. The StorageClass did, the moment the claim appeared. Its
name is generated, and its `CLAIM` column points back at the claim that caused it.
:::

```bash
$ kubectl get storageclass
NAME                 PROVISIONER             RECLAIMPOLICY   VOLUMEBINDINGMODE      AGE
standard (default)   rancher.io/local-path   Delete          WaitForFirstConsumer   22d
```

:::warning
`(default)` matters: a claim with no `storageClassName` uses it. A cluster with no
default and a claim with no class means the claim waits forever.
:::

## Using the claim in a pod

**What it does.** The pod names the claim; Kubernetes attaches the volume.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-db
spec:
  replicas: 1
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
          env:
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: shop-secrets
                  key: DATABASE_PASSWORD
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgresql/data
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: shop-data
```

```bash
$ kubectl exec -it shop-db-6c8f4d2a1b-xk3mp -- df -h /var/lib/postgresql/data
Filesystem      Size  Used Avail Use% Mounted on
/dev/sdb         20G  132M   19G   1% /var/lib/postgresql/data
$ kubectl delete pod shop-db-6c8f4d2a1b-xk3mp
pod "shop-db-6c8f4d2a1b-xk3mp" deleted
$ kubectl exec -it shop-db-6c8f4d2a1b-pp42w -- ls /var/lib/postgresql/data
base  global  pg_wal  postgresql.conf  PG_VERSION
```

New pod, different name, **same data**. That is the entire feature.

:::note
Note the Deployment has `replicas: 1`. With a `ReadWriteOnce` volume that is not
a coincidence, and the reason is below.
:::

## Access modes — the field that causes Pending

**What they do.** Declare how many nodes may mount the volume, and how.

| Mode | Short | Meaning |
| --- | --- | --- |
| `ReadWriteOnce` | RWO | One **node** may mount it read-write |
| `ReadOnlyMany` | ROX | Many nodes, read-only |
| `ReadWriteMany` | RWX | Many nodes, read-write |
| `ReadWriteOncePod` | RWOP | Exactly one **pod**, cluster-wide |

:::warning
`ReadWriteOnce` means one node, not one pod. Two pods on the *same* node can share
an RWO volume; two pods on *different* nodes cannot. That distinction is why
scaling a Deployment with an RWO volume sometimes works and usually does not.
:::

```bash
$ kubectl scale deploy/shop-db --replicas=3
deployment.apps/shop-db scaled
$ kubectl get pods -o wide
NAME                       READY   STATUS              NODE
shop-db-6c8f4d2a1b-pp42w   1/1     Running             worker-1
shop-db-6c8f4d2a1b-t7k2n   0/1     ContainerCreating   worker-2
shop-db-6c8f4d2a1b-w9x4v   0/1     ContainerCreating   worker-3
$ kubectl describe pod shop-db-6c8f4d2a1b-t7k2n | tail -2
  Warning  FailedAttachVolume  18s  attachdetach-controller  Multi-Attach error for
           volume "pvc-8f3c1a2e" Volume is already exclusively attached to one node
```

`Multi-Attach error` is the message, and it is not a bug. Most cloud block storage
genuinely cannot be attached to two machines at once.

| What you need | What to use |
| --- | --- |
| Several replicas, each with its own storage | A StatefulSet |
| Several replicas sharing one volume | `ReadWriteMany`, which means a network filesystem |

`ReadWriteMany` is not universally available:

| Storage | RWO | RWX |
| --- | --- | --- |
| Cloud block disk (EBS, PD, Azure Disk) | Yes | **No** |
| NFS | Yes | Yes |
| CephFS, Longhorn, cloud file services | Yes | Yes |
| `hostPath`, `local` | Yes | No |

:::warning
Asking for RWX from a provisioner that cannot supply it leaves the claim
`Pending`, with the reason in `describe`.
:::

## Static provisioning

**What it does.** You create the PV yourself. Needed when the storage already
exists, or on clusters with no provisioner.

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: shop-archive
spec:
  capacity:
    storage: 100Gi
  accessModes:
    - ReadWriteMany
  persistentVolumeReclaimPolicy: Retain
  storageClassName: ""
  nfs:
    server: 10.0.2.40
    path: /exports/shop-archive
```

```bash
$ kubectl get pv shop-archive
NAME           CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS      CLAIM   STORAGECLASS
shop-archive   100Gi      RWX            Retain           Available            
```

:::note
`Available` means it exists and nothing has claimed it. A claim then binds to it
if — and only if — every requirement is satisfied.
:::

## Reclaim policy — what happens to the data

**What it does.** Decides the volume's fate when its claim is deleted.

| Policy | On `kubectl delete pvc` |
| --- | --- |
| `Delete` | The volume **and the data** are destroyed |
| `Retain` | The volume is kept, marked `Released`, data intact |

```bash
$ kubectl get pv
NAME                   CAPACITY   RECLAIM POLICY   STATUS     CLAIM
pvc-8f3c1a2e-4b7d      20Gi       Delete           Bound      default/shop-data
shop-archive           100Gi      Retain           Bound      default/shop-archive
$ kubectl delete pvc shop-data shop-archive
persistentvolumeclaim "shop-data" deleted
persistentvolumeclaim "shop-archive" deleted
$ kubectl get pv
NAME                   CAPACITY   RECLAIM POLICY   STATUS     CLAIM
shop-archive           100Gi      Retain           Released   default/shop-archive
```

:::warning
The first volume is gone entirely — deleting the claim deleted 20 GB of database.
`Delete` is the default on most StorageClasses, which makes `kubectl delete pvc`
one of the most destructive commands in Kubernetes.
:::

The second survives as `Released`, which means the data is there and no new claim
can bind to it until somebody clears the old claim reference.

:::tip
For anything you care about, set `Retain`.
:::

```bash
$ kubectl patch pv pvc-8f3c1a2e-4b7d -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'
persistentvolume/pvc-8f3c1a2e-4b7d patched
```

## Why it works — binding is a four-way match

A claim binds to a volume only when every one of four conditions holds. Getting
one wrong produces a `Pending` claim with no obvious cause, so it is worth
seeing the rules run:

```python
# Volumes that exist in the cluster, unbound.
volumes = {
    "pv-small":   {"size": 10,  "modes": {"RWO"},        "class": "standard", "status": "Available"},
    "pv-medium":  {"size": 50,  "modes": {"RWO"},        "class": "standard", "status": "Available"},
    "pv-shared":  {"size": 100, "modes": {"RWX", "ROX"}, "class": "nfs",      "status": "Available"},
    "pv-taken":   {"size": 50,  "modes": {"RWO"},        "class": "standard", "status": "Bound"},
    "pv-released":{"size": 100, "modes": {"RWX"},        "class": "nfs",      "status": "Released"},
}

def binds_to(claim):
    """A claim binds to the SMALLEST available volume satisfying all four rules."""
    fits = []
    for name, volume in volumes.items():
        if volume["status"] != "Available":          # 1. must be free
            continue
        if volume["class"] != claim["class"]:        # 2. class must match exactly
            continue
        if not claim["modes"] <= volume["modes"]:    # 3. modes must be supported
            continue
        if volume["size"] < claim["size"]:           # 4. must be big enough
            continue
        fits.append((volume["size"], name))
    return sorted(fits)

claims = {
    "20Gi RWO standard":        {"size": 20, "modes": {"RWO"}, "class": "standard"},
    "5Gi  RWO standard":        {"size":  5, "modes": {"RWO"}, "class": "standard"},
    "20Gi RWX standard":        {"size": 20, "modes": {"RWX"}, "class": "standard"},
    "20Gi RWX nfs":             {"size": 20, "modes": {"RWX"}, "class": "nfs"},
    "200Gi RWX nfs":            {"size": 200, "modes": {"RWX"}, "class": "nfs"},
    "20Gi RWO no class set":    {"size": 20, "modes": {"RWO"}, "class": ""},
}

for label, claim in claims.items():
    fits = binds_to(claim)
    if fits:
        size, name = fits[0]
        extra = f", wasting {size - claim['size']}Gi" if size > claim["size"] else ""
        print(f"{label:26} -> Bound to {name} ({size}Gi{extra})")
    else:
        print(f"{label:26} -> Pending")
        # Say which rule blocked it, the way describe pvc does.
        reasons = []
        if not any(v["class"] == claim["class"] for v in volumes.values()):
            reasons.append(f"no volume has storageClass '{claim['class']}'")
        elif not any(claim["modes"] <= v["modes"] for v in volumes.values()
                     if v["class"] == claim["class"]):
            reasons.append(f"no {claim['class']} volume supports "
                           f"{'/'.join(sorted(claim['modes']))}")
        elif not any(v["size"] >= claim["size"] for v in volumes.values()
                     if v["class"] == claim["class"] and v["status"] == "Available"):
            reasons.append(f"no available {claim['class']} volume is {claim['size']}Gi or larger")
        else:
            reasons.append("matching volumes exist but none is Available")
        print(f"{'':29}{reasons[0]}")

print()
print("Two things worth noticing:")
print("  a 5Gi claim binds to the 10Gi volume and wastes 5Gi -- a claim")
print("  never gets less than it asked for, and often gets more")
print("  pv-released is big enough and the right class, and still cannot")
print("  be used: Released is not Available until its claimRef is cleared")
```

```output
20Gi RWO standard          -> Bound to pv-medium (50Gi, wasting 30Gi)
5Gi  RWO standard          -> Bound to pv-small (10Gi, wasting 5Gi)
20Gi RWX standard          -> Pending
                             no standard volume supports RWX
20Gi RWX nfs               -> Bound to pv-shared (100Gi, wasting 80Gi)
200Gi RWX nfs              -> Pending
                             no available nfs volume is 200Gi or larger
20Gi RWO no class set      -> Pending
                             no volume has storageClass ''

Two things worth noticing:
  a 5Gi claim binds to the 10Gi volume and wastes 5Gi -- a claim
  never gets less than it asked for, and often gets more
  pv-released is big enough and the right class, and still cannot
  be used: Released is not Available until its claimRef is cleared
```

The four rules in that output are the whole of static binding, and the last two
lines are the ones that cost people an afternoon.

:::note
A claim is never split and never shrunk. It binds to the smallest volume that
satisfies it, so a 5 GB claim can consume a 100 GB volume and the remaining 95 GB
is unusable by anything else.
:::

:::warning
`Released` is not `Available`. A volume whose claim was deleted under a `Retain`
policy keeps a reference to that old claim, and no new claim can bind until
somebody removes it.
:::

```bash
$ kubectl patch pv shop-archive -p '{"spec":{"claimRef": null}}'
persistentvolume/shop-archive patched
$ kubectl get pv shop-archive
NAME           CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS      CLAIM
shop-archive   100Gi      RWX            Retain           Available   
```

:::note
This is the deliberate safety catch in `Retain`: the data is still there, and the
cluster will not hand it to a different application by accident.
:::

## WaitForFirstConsumer

**What it does.** Delays creating the volume until a pod is scheduled, so the
volume is made in the same zone as the pod.

```bash
$ kubectl get storageclass standard -o jsonpath='{.volumeBindingMode}'
WaitForFirstConsumer
$ kubectl get pvc shop-data
NAME        STATUS    VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   AGE
shop-data   Pending                                      standard       30s
$ kubectl describe pvc shop-data | tail -2
  Normal  WaitForFirstConsumer  5s (x4 over 30s)  persistentvolume-controller
          waiting for first consumer to be created before binding
```

:::note
A `Pending` claim with that message is not broken. It is waiting for a pod, and it
will bind the moment one is scheduled. The alternative, `Immediate`, creates the
volume straight away — and on a multi-zone cluster that can pin it to a zone where
your pod cannot be scheduled, giving you a volume and a pod that can never meet.
:::

## Real-world scenarios

**"The PVC is `Pending` and I do not know why."**

`kubectl describe pvc <name>` and read the events. The three answers are: waiting
for a consumer (fine, see above), no provisioner for that class, or no existing
volume satisfies the four rules. The message names which.

**"`Multi-Attach error` after scaling up."**

An RWO volume cannot be on two nodes. Either keep `replicas: 1`, move to a
StatefulSet so each replica gets its own claim, or use an RWX filesystem.

**"We deleted a namespace and lost the database."**

Deleting a namespace deletes its PVCs, and a `Delete` reclaim policy then
destroys the volumes. This is the most common catastrophic storage loss in
Kubernetes, and `Retain` on anything important is the guard.

**"The claim says 20Gi but `df` shows 100Gi."**

It bound to a larger volume. A claim is a minimum, not an allocation, and under
static provisioning you get whatever volume fits.

**"Can I make a PVC bigger?"**

Only if the StorageClass has `allowVolumeExpansion: true`, and only upward:

```bash
$ kubectl patch pvc shop-data -p '{"spec":{"resources":{"requests":{"storage":"50Gi"}}}}'
persistentvolumeclaim/shop-data patched
```

Some drivers need the pod restarted to grow the filesystem. Shrinking is never
supported.

**"How do I back up a volume?"**

Either a VolumeSnapshot, if your driver supports it, or a Job that mounts the
claim read-only and copies the data out. Snapshots are not backups on their own —
they usually live in the same place as the volume.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Leaving the reclaim policy at `Delete` for real data | `kubectl delete pvc` — or deleting a namespace — destroys the volume | Patch the PV to `Retain` |
| Scaling a Deployment with an RWO volume | `Multi-Attach error` on every replica but the first | Keep `replicas: 1`, or use a StatefulSet |
| Assuming `ReadWriteOnce` means one pod | Two pods on the same node share it; two on different nodes cannot | It is one node |
| Requesting `ReadWriteMany` from block storage | The provisioner cannot supply it and the claim stays `Pending` | Use NFS, CephFS or a cloud file service |
| Expecting a `Released` volume to be reusable | No new claim can bind while the old `claimRef` is set | `kubectl patch pv <name> -p '{"spec":{"claimRef": null}}'` |
| Panicking about `WaitForFirstConsumer` | That `Pending` is normal and resolves when a pod is scheduled | Read the event message before investigating |
| Treating a snapshot as a backup | It usually lives alongside the volume it came from | Copy the data somewhere else as well |

## Practice

A claim asks for 20Gi `ReadWriteMany` with `storageClassName: standard`, where
`standard` is backed by cloud block storage. The cluster also has a 100Gi NFS
volume with RWX, `Available`. Will it bind?

**No, and it will stay `Pending` indefinitely.** The NFS volume is big enough,
free, and supports the right access mode — but its class is `nfs` and the claim
asked for `standard`. **StorageClass must match exactly**; there is no "near
enough".

Worse, the `standard` class cannot satisfy the request either, because cloud
block storage does not support `ReadWriteMany`. So neither path works:
`describe pvc` will show the provisioner failing to fulfil the access mode.

The fix is to ask for the class that can actually do it — `storageClassName: nfs`
— or to reconsider whether the application really needs shared read-write
storage. A surprising number of RWX requests exist because someone scaled a
Deployment that should have been a StatefulSet, and that is the next lesson.

:::keypoints
- A PVC is a request, a PV is the storage. The pod names only the claim, which is what makes one manifest portable.
- With dynamic provisioning the StorageClass creates the volume the moment the claim appears.
- `ReadWriteOnce` means one **node**, not one pod — which is why scaling a Deployment gives `Multi-Attach error`.
- `ReadWriteMany` needs a network filesystem; cloud block storage cannot provide it.
- The default reclaim policy is `Delete`, so deleting a claim destroys the data. Set `Retain` for anything that matters.
- Binding needs all four: free, class matches exactly, modes supported, big enough. A claim is a minimum, never an allocation.
:::
