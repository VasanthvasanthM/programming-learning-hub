---
title: Containers vs virtual machines — the real difference
description: A container is a process with restrictions; a VM is a whole machine. What each one actually isolates, measured, and when a VM is still the right answer.
kind: lesson
track: devops
block: C · Docker
order: 23
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A virtual machine runs its own kernel on emulated hardware. A container is an ordinary process on the host kernel, restricted by namespaces and cgroups. That is why a container starts in milliseconds and a VM in tens of seconds, and why a VM isolates far more strongly.
faq:
  - question: Is a container just a lightweight virtual machine?
    answer: No. A VM virtualises hardware and boots its own kernel. A container is a normal process on the host kernel that has been given a restricted view of the system. Nothing is virtualised and nothing boots.
  - question: Why does a container start so much faster?
    answer: Because there is nothing to boot. Starting a container means creating namespaces and launching a process, which takes milliseconds. A VM must initialise virtual hardware and start an operating system.
  - question: Can I run a Linux container on Windows or macOS?
    answer: Only inside a Linux virtual machine, which is what Docker Desktop quietly runs for you. Containers share the host kernel, so a Linux container needs a Linux kernel to share.
  - question: Is a container as secure as a virtual machine?
    answer: No. Every container shares one kernel, so a kernel vulnerability can cross the boundary. A VM has its own kernel and a much smaller shared surface. For untrusted code, use a VM or a sandbox built on one.
  - question: When should I still choose a virtual machine?
    answer: When you need a different kernel or operating system, strong isolation between untrusted tenants, or a whole machine to administer. Everything else is usually better served by containers.
---

The usual diagram shows containers as small boxes and VMs as big ones, which
gets the *sizes* right and the *reason* wrong.

The real difference is one sentence: **a virtual machine runs its own kernel; a
container shares the host's.** Everything else follows from that.

On this page you will learn how to:

- see a container for what it is: an ordinary process with a restricted view
- name the three kernel features Docker wraps
- work out why startup, density and image size all come from one cause
- know where a VM still wins, and why that answer is firm

:::syntax
```bash
docker inspect <container> --format '{{.State.Pid}}'
```

The PID on the **host**. Inside the container the same process is PID 1.
:::

## What each one actually is

```text
   VIRTUAL MACHINES                    CONTAINERS

   +------+ +------+ +------+          +------+ +------+ +------+
   | app  | | app  | | app  |          | app  | | app  | | app  |
   +------+ +------+ +------+          +------+ +------+ +------+
   | libs | | libs | | libs |          | libs | | libs | | libs |
   +------+ +------+ +------+          +------+-+------+-+------+
   |GUEST | |GUEST | |GUEST |          |   container runtime     |
   |KERNEL| |KERNEL| |KERNEL|          +-------------------------+
   +------+-+------+-+------+          |      HOST KERNEL        |
   |     hypervisor         |          +-------------------------+
   +------------------------+          |      hardware           |
   |     HOST KERNEL        |          +-------------------------+
   +------------------------+
   |     hardware           |          Three processes. One kernel.
   +------------------------+          Nothing is virtualised.

   Three kernels booting.
```

:::note
A container is not a small machine. It is an ordinary process that the kernel
has given a restricted view of the system.
:::

## The three mechanisms

Docker is a convenient wrapper around three Linux kernel features. None of them
is virtualisation.

| Mechanism | What it does | What you see |
| --- | --- | --- |
| **Namespaces** | Give the process its own view of PIDs, network, mounts, hostname | `ps` inside shows only your processes |
| **cgroups** | Limit how much CPU and memory it may use | `--memory=512m` is enforced here |
| **Union filesystem** | Stack read-only image layers plus one writable layer | Layer sharing between containers |

You can see the first one directly:

```bash
$ docker run --rm alpine:3.20 ps aux
PID   USER     TIME  COMMAND
    1 root      0:00 ps aux
```

**Your process is PID 1 inside the container.** On the host it is an ordinary
process with an ordinary PID:

```bash
$ docker run -d --name sleeper alpine:3.20 sleep 300
$ docker inspect sleeper --format '{{.State.Pid}}'
24817
$ ps -o pid,comm -p 24817
    PID COMMAND
  24817 sleep
```

The same process, two views. Inside the container it is PID 1; on the host it is
PID 24817, visible in `ps` and killable with `kill`.

:::note
There is no machine boundary — just a relabelled process.
:::

And the kernel is the host's:

```bash
$ uname -r
6.8.0-51-generic
$ docker run --rm alpine:3.20 uname -r
6.8.0-51-generic
```

:::note
Alpine has no kernel of its own in that output, because an image contains no
kernel at all. That is also why a container image is 200 MB and a VM image is
several gigabytes.
:::

## Why it works — the arithmetic of sharing one kernel

Everything people notice about containers — the startup time, the density, the
image size — is downstream of not booting a kernel. Here is that worked out for
the same twenty services:

```python
# Per instance, on a 16 GB / 8 core host.
VM = {"boot_seconds": 42.0, "memory_mb": 1024, "disk_mb": 2400, "kernels": 1}
CONTAINER = {"boot_seconds": 0.35, "memory_mb": 96, "disk_mb": 14, "kernels": 0}

instances = 20
host_memory_mb = 16 * 1024
shared_image_mb = 198          # one image, shared by every container

print(f"running {instances} services\n")
print(f"{'':22} {'VMs':>12} {'containers':>12}")
print("-" * 50)

vm_boot = VM["boot_seconds"]                       # booted in parallel
container_boot = CONTAINER["boot_seconds"]
print(f"{'time to all ready':22} {vm_boot:>10.1f}s {container_boot:>11.2f}s")

vm_memory = VM["memory_mb"] * instances
container_memory = CONTAINER["memory_mb"] * instances
print(f"{'memory':22} {vm_memory:>9} MB {container_memory:>10} MB")

vm_disk = VM["disk_mb"] * instances
container_disk = shared_image_mb + CONTAINER["disk_mb"] * instances
print(f"{'disk':22} {vm_disk:>9} MB {container_disk:>10} MB")

print(f"{'kernels running':22} {VM['kernels'] * instances:>12} "
      f"{CONTAINER['kernels'] * instances:>12}")

print(f"\nhow many fit in {host_memory_mb // 1024} GB of RAM:")
print(f"  VMs:        {host_memory_mb // VM['memory_mb']:>4}")
print(f"  containers: {host_memory_mb // CONTAINER['memory_mb']:>4}")

print(f"\nratios: startup {vm_boot / container_boot:>5.0f}x faster, "
      f"memory {vm_memory / container_memory:.0f}x less, "
      f"disk {vm_disk / container_disk:.0f}x less")
print()
print("Every one of those numbers comes from the same cause:")
print("a container does not boot a kernel, and does not carry one on disk.")
```

```output
running 20 services

                                VMs   containers
--------------------------------------------------
time to all ready            42.0s        0.35s
memory                     20480 MB       1920 MB
disk                       48000 MB        478 MB
kernels running                  20            0

how many fit in 16 GB of RAM:
  VMs:          16
  containers:  170

ratios: startup   120x faster, memory 11x less, disk 100x less

Every one of those numbers comes from the same cause:
a container does not boot a kernel, and does not carry one on disk.
```

The density figure is the one that changed how software is deployed. Being able
to fit roughly ten times as many services on the same hardware, and restart any
of them in under a second, is what made deploying fifty small services a
reasonable idea rather than an expensive one.

:::warning
Notice what the table does not say: it says nothing about isolation.
:::

## Where the VM wins — isolation

One kernel means one shared attack surface. A kernel vulnerability that lets a
process escape its namespaces reaches **every container on the host**. A VM
escape has to get through the hypervisor first, which is a far smaller and more
carefully guarded interface.

```text
   container escape needs:   a Linux kernel vulnerability
                             -> reaches every container on the host

   VM escape needs:          a hypervisor vulnerability
                             -> much smaller, much harder surface
```

This is why the places that run genuinely untrusted code — cloud providers
running your workload next to a stranger's, CI services building unknown pull
requests — use VMs at the boundary, often with containers inside them. The
industry did not keep VMs out of nostalgia.

:::warning
For code you wrote, running next to other code you wrote, container isolation is
usually proportionate. For a stranger's code, it is not.
:::

## When to use which

| Choose a container when | Choose a VM when |
| --- | --- |
| You are packaging your own application | You need a different kernel or OS |
| You want fast start and high density | You are running untrusted code |
| The host OS matches the image OS | You need a whole machine to administer |
| You deploy many small services | You need kernel modules or custom kernels |
| You want image layer sharing | Compliance demands hardware-level separation |

:::note
They are also not exclusive. Nearly every managed Kubernetes cluster is
containers running inside VMs: the VM gives the tenant boundary, the container
gives the packaging and the density.
:::

## Docker Desktop is a virtual machine

This surprises people on macOS and Windows, and it explains several otherwise
baffling behaviours.

```bash
$ docker run --rm alpine:3.20 uname -a
Linux 2b8e1f4a9c3d 6.10.14-linuxkit #1 SMP PREEMPT_DYNAMIC x86_64 Linux
```

A Mac is not running `linuxkit`. Docker Desktop boots a small Linux VM and runs
your containers inside it, because a Linux container needs a Linux kernel to
share. Three consequences follow:

| Behaviour | Why |
| --- | --- |
| Bind mounts are slow | Every file access crosses the VM boundary — native on Linux, noticeable on macOS |
| `--memory` is inside the VM's allocation | The VM's own limit is the real ceiling |
| `host.docker.internal` exists | `localhost` is the VM, so you need another name for the real machine |

## Real-world scenarios

**"We want to run customers' code. Containers or VMs?"**

VMs, or a sandbox built on VM-grade isolation such as Firecracker or gVisor. A
container boundary is a kernel boundary, and a kernel vulnerability crosses it.
This is the one question on this page with a firm answer.

**"Can I run a Windows container on a Linux host?"**

No. Containers share the host kernel, and a Windows container needs the Windows
kernel. You need a Windows host, or a Windows VM.

**"Our containers are using more memory than we set."**

Check whether the limit is actually applied. Without `--memory`, cgroups impose
no ceiling and a container can consume everything the host has:

```bash
$ docker run -d --name api --memory=512m --memory-swap=512m shop-api:1.0
$ docker stats --no-stream api
CONTAINER   CPU %   MEM USAGE / LIMIT   MEM %
api         0.42%   118.4MiB / 512MiB   23.13%
```

With a limit set, exceeding it gets the process killed — the `Exited (137)` from
the first lesson in this block.

**"A container sees all the host's CPUs even with a limit set."**

Many runtimes read the host's CPU count rather than the cgroup limit, then size
their thread pools for hardware they cannot use. The fix is to tell the runtime
explicitly, with something like `UV_THREADPOOL_SIZE` or
`GOMAXPROCS`, matching the limit you set.

**"Should we move our VMs to containers?"**

Ask what each VM is for. One VM per application is a packaging problem and
containers solve it well. One VM per *tenant* is an isolation problem, and
moving it to a container weakens a boundary somebody is relying on.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Treating a container as a boundary for untrusted code | A kernel vulnerability reaches every container on the host | VM-grade isolation — a VM, Firecracker or gVisor |
| Expecting a container to behave like a small VM | No init system, no cron, no syslog, no kernel | One process per container; let the orchestrator do the rest |
| No memory limit | One leaking service takes down the whole host | `--memory=512m`, and watch for `Exited (137)` |
| Assuming Docker on macOS is native | Bind mounts are slow and `localhost` is the VM | It is a Linux VM; use `host.docker.internal` to reach your machine |
| Loading a kernel module from a container | The kernel is the host's | Do it on the host |
| Sizing thread pools from the host CPU count | The runtime sizes for hardware the cgroup forbids | Set `GOMAXPROCS` or `UV_THREADPOOL_SIZE` to match the limit |

## Practice

A colleague says: "containers are faster than VMs because they are smaller". Is
that right?

Not quite, and the distinction matters. A container is not inherently faster at
*running* code — the process executes on the same kernel and the same CPU, at
essentially native speed, exactly as it would in a VM with hardware
virtualisation.

What is faster is **starting**, and the reason is not size but the absence of a
boot: a VM must initialise virtual hardware and start an operating system, while
a container creates a few namespaces and runs a process. The smaller image is a
*consequence* of the same cause — no kernel and no OS to carry — rather than the
explanation. Getting that the right way round is what tells you when a VM costs
you nothing: a long-running service that starts once a month gains very little
from containers in performance terms, and the real wins there are packaging and
density.

:::keypoints
- A virtual machine runs its own kernel; a container shares the host's. Everything else follows from that.
- Docker wraps three kernel features: namespaces (what it can see), cgroups (what it can use), a union filesystem (layers).
- A container image contains no kernel, which is why it is 200 MB rather than several gigabytes.
- Startup, density and size all come from the same cause: there is no kernel to boot and none to carry.
- One kernel is one shared attack surface, so untrusted code belongs behind a VM boundary.
- Docker Desktop on macOS and Windows is a Linux VM, which explains the slow bind mounts and `host.docker.internal`.
:::
