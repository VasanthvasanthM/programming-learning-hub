---
title: Kubernetes services — manifest and commands with examples
description: A Service gives pods one stable name and address, and finds them by label selector. The three types, the manifest, and why a selector typo fails silently.
kind: lesson
track: devops
block: E · Kubernetes
order: 34
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Pods get new names and IP addresses every time they are replaced, so nothing can address them directly. A Service is a stable name and IP that forwards to whichever pods currently match its label selector, and it removes any pod that is not ready.
faq:
  - question: How does a Service know which pods to send traffic to?
    answer: By label selector. It continuously matches pods whose labels contain every key and value in its selector, and the matching ready pods become its endpoints. It never references a pod by name.
  - question: Why does my Service return connection refused with pods running?
    answer: Usually the selector does not match the pod labels, so the Service has no endpoints. Run kubectl get endpoints servicename — if it shows none, that is the cause, and nothing will have errored to tell you.
  - question: What is the difference between port and targetPort?
    answer: port is the port the Service listens on, and targetPort is the port on the pod it forwards to. They are often different, such as a Service on 80 forwarding to a container on 3000.
  - question: When do I need NodePort or LoadBalancer?
    answer: ClusterIP is for traffic inside the cluster, which covers most services. LoadBalancer gets you a public address from your cloud provider. NodePort opens a high port on every node and is mostly used for local clusters and as a building block.
  - question: How do pods find a Service?
    answer: By DNS name. Inside the cluster a Service called shop-api is reachable at shop-api in the same namespace, or shop-api.default.svc.cluster.local in full. That name is stable for the Service's lifetime.
---

Pods are replaced constantly, and every replacement has a new name and a new IP
address. So nothing can address a pod directly and expect it to keep working.

A Service fixes that: **one stable name and address, forwarding to whichever
pods currently match its selector.**

On this page you will learn how to:

- give a set of replaceable pods one stable name and address
- tell `port` from `targetPort`, and the four Service types apart
- use cluster DNS, including the `service.namespace` form
- find the three silent selector failures with a single command

:::syntax
```bash
kubectl get svc <name>
kubectl get endpoints <name>
```

`get svc` says the Service exists. `get endpoints` says whether it points at
anything.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl apply -f service.yaml` | Create or update it |
| `kubectl get svc` | List services with their type and ports |
| `kubectl get endpoints <name>` | **Which pods it is actually sending to** |
| `kubectl describe svc <name>` | Selector, ports and endpoints together |
| `kubectl port-forward svc/<name> 8080:80` | Reach it from your machine |
| `kubectl exec -it <pod> -- wget -qO- <svc>` | Test it from inside the cluster |

:::tip
`kubectl get endpoints` is the most useful command on this page. It answers "is
this Service pointed at anything?", which is the cause of most Service problems.
:::

## The manifest

```yaml
apiVersion: v1
kind: Service
metadata:
  name: shop-api
spec:
  type: ClusterIP
  selector:
    app: shop-api
  ports:
    - name: http
      port: 80
      targetPort: 3000
      protocol: TCP
```

```bash
$ kubectl apply -f service.yaml
service/shop-api created
$ kubectl get svc shop-api
NAME       TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)   AGE
shop-api   ClusterIP   10.96.142.88    <none>        80/TCP    8s
$ kubectl get endpoints shop-api
NAME       ENDPOINTS                                            AGE
shop-api   10.244.1.21:3000,10.244.2.17:3000,10.244.2.18:3000   8s
```

Three endpoints, one per ready pod. Those addresses change as pods are replaced;
`10.96.142.88` does not.

| Field | What it does |
| --- | --- |
| `spec.selector` | Which pods to send to, matched by labels |
| `spec.ports[].port` | The port **the Service** listens on |
| `spec.ports[].targetPort` | The port **on the pod** to forward to |
| `spec.ports[].name` | Required once there is more than one port |
| `spec.type` | `ClusterIP`, `NodePort`, `LoadBalancer` or `ExternalName` |

:::warning
`port` and `targetPort` are different and frequently confused. The Service listens
on 80 and forwards to 3000, so other pods call `shop-api:80` and the container
keeps listening on 3000. Setting `targetPort` to the wrong number gives you a
Service with endpoints that refuses every connection.
:::

## Service discovery is DNS

**What it does.** Every Service gets a DNS name inside the cluster, so pods use
names rather than addresses.

```bash
$ kubectl exec -it shop-api-7d4b8c9f5d-2xk9p -- sh
/ # nslookup shop-api
Server:    10.96.0.10
Address:   10.96.0.10:53

Name:      shop-api.default.svc.cluster.local
Address:   10.96.142.88

/ # wget -qO- http://shop-api/health
{"status":"ok"}
/ # wget -qO- http://shop-db.default.svc.cluster.local:5432
```

Three forms, all valid, in increasing specificity:

| Name | Works from |
| --- | --- |
| `shop-api` | The same namespace |
| `shop-api.default` | Anywhere, naming the namespace |
| `shop-api.default.svc.cluster.local` | Anywhere, fully qualified |

:::tip
Use the short form inside one namespace, and `service.namespace` when crossing
one. This is the Kubernetes equivalent of Compose's service names, and it works
the same way.
:::

## The types

**What they do.** The `type` field decides who can reach the Service.

```text
   ClusterIP        reachable only inside the cluster
   (the default)    pods -> 10.96.142.88:80

   NodePort         ClusterIP, plus a high port on EVERY node
                    outside -> any-node-ip:30080 -> pods

   LoadBalancer     NodePort, plus a cloud load balancer in front
                    internet -> 203.0.113.40:80 -> nodes -> pods

   ExternalName     no proxying at all, just a DNS CNAME
                    shop-db -> rds.example.com
```

```bash
$ kubectl get svc
NAME         TYPE           CLUSTER-IP      EXTERNAL-IP      PORT(S)        AGE
shop-api     ClusterIP      10.96.142.88    <none>           80/TCP         5m
shop-admin   NodePort       10.96.201.14    <none>           80:30080/TCP   3m
shop-edge    LoadBalancer   10.96.88.7      203.0.113.40     80:31420/TCP   2m
shop-db      ExternalName   <none>          rds.example.com  <none>         1m
```

:::note
Each type builds on the previous one: a LoadBalancer still has a NodePort and a
ClusterIP, which is why its `PORT(S)` column shows `80:31420`.
:::

| Type | Use it when |
| --- | --- |
| `ClusterIP` | Anything only other pods need — most services |
| `NodePort` | Local clusters, or behind your own load balancer |
| `LoadBalancer` | One public entry point, on a cloud provider |
| `ExternalName` | Pointing a cluster name at something outside |

:::warning
A LoadBalancer per service gets expensive, because most providers charge per load
balancer. One Ingress in front of many ClusterIP Services is the usual answer,
which is the next lesson.
:::

```bash
$ kubectl get svc shop-edge
NAME        TYPE           CLUSTER-IP   EXTERNAL-IP   PORT(S)        AGE
shop-edge   LoadBalancer   10.96.88.7   <pending>     80:31420/TCP   4m
```

:::note
`<pending>` forever means nothing is provisioning it — normal on a local cluster,
which has no cloud provider to ask.
:::

## Reaching a Service from your machine

**What it does.** `port-forward` tunnels a local port to a Service without
exposing anything.

```bash
$ kubectl port-forward svc/shop-api 8080:80
Forwarding from 127.0.0.1:8080 -> 3000
Forwarding from [::1]:8080 -> 3000
```

```bash
$ curl -s localhost:8080/health
{"status":"ok"}
```

:::tip
This is the right way to test a ClusterIP Service during development. It needs no
NodePort, no LoadBalancer and no change to the manifest, and it stops when you
press Ctrl+C.
:::

## Why it works — the selector is a subset test

A Service never names a pod. It holds a set of label key-value pairs, and a pod
is an endpoint when **every pair in the selector appears in the pod's labels**.
The pod may have extra labels; it may not be missing any.

That one rule explains both how rolling updates keep working and why a typo
silently breaks everything:

```python
# Pods currently in the namespace, with their labels and readiness.
pods = {
    "shop-api-7d4b8c9f5d-2xk9p": {"labels": {"app": "shop-api", "version": "1.0"},
                                  "ready": True},
    "shop-api-7d4b8c9f5d-8mn4w": {"labels": {"app": "shop-api", "version": "1.0"},
                                  "ready": True},
    "shop-api-6b9c4d7f8e-k4m2x": {"labels": {"app": "shop-api", "version": "1.1"},
                                  "ready": False},     # new pod, still starting
    "shop-worker-5f8d2c1a-pp31": {"labels": {"app": "shop-worker"},
                                  "ready": True},
}

def endpoints(selector):
    """A pod matches when every selector pair is present in its labels."""
    matched = [name for name, pod in pods.items()
               if selector.items() <= pod["labels"].items()]
    ready = [name for name in matched if pods[name]["ready"]]
    return matched, ready

services = {
    "shop-api  (correct)":        {"app": "shop-api"},
    "shop-api  (typo in value)":  {"app": "shop-apis"},
    "shop-api  (typo in key)":    {"App": "shop-api"},
    "shop-api  (pinned to 1.0)":  {"app": "shop-api", "version": "1.0"},
    "everything":                 {},
}

for label, selector in services.items():
    matched, ready = endpoints(selector)
    print(f"{label:28} selector={selector}")
    print(f"{'':28} matches {len(matched)}, of which {len(ready)} ready "
          f"-> {len(ready)} endpoint(s)")
    if matched and not ready:
        print(f"{'':28} pods exist but none are ready: traffic is refused")
    if not matched:
        print(f"{'':28} NO MATCH -- no error anywhere, the Service is a black hole")
    print()

print("Two things to take from this:")
print("  - an empty selector matches EVERY pod, which is rarely intended")
print("  - a selector pinned to version 1.0 stops matching after a rollout,")
print("    so the Service empties out the moment the new pods take over")
```

```output
shop-api  (correct)          selector={'app': 'shop-api'}
                             matches 3, of which 2 ready -> 2 endpoint(s)

shop-api  (typo in value)    selector={'app': 'shop-apis'}
                             matches 0, of which 0 ready -> 0 endpoint(s)
                             NO MATCH -- no error anywhere, the Service is a black hole

shop-api  (typo in key)      selector={'App': 'shop-api'}
                             matches 0, of which 0 ready -> 0 endpoint(s)
                             NO MATCH -- no error anywhere, the Service is a black hole

shop-api  (pinned to 1.0)    selector={'app': 'shop-api', 'version': '1.0'}
                             matches 2, of which 2 ready -> 2 endpoint(s)

everything                   selector={}
                             matches 4, of which 3 ready -> 3 endpoint(s)

Two things to take from this:
  - an empty selector matches EVERY pod, which is rarely intended
  - a selector pinned to version 1.0 stops matching after a rollout,
    so the Service empties out the moment the new pods take over
```

Three failures in that output, and **none of them produces an error message**:

- A typo in the **value** matches nothing. The Service exists, has a ClusterIP,
  resolves in DNS, and refuses every connection.
- A typo in the **key** — `App` instead of `app` — does the same, and is harder
  to spot because the value is right.
- A selector **pinned to a version** works perfectly until the next rollout, then
  empties as the new pods appear with `version: 1.1`.

The last one is the nastiest, because it passes every test on the day it is
written and breaks during a deploy weeks later.

:::tip
`kubectl get endpoints` is how you catch all three in one command.
:::

## What this looks like when it breaks

**No endpoints.**

```bash
$ kubectl get endpoints shop-api
NAME       ENDPOINTS   AGE
shop-api   <none>      4m
$ kubectl describe svc shop-api | grep -E "Selector|Endpoints"
Selector:          app=shop-apis
Endpoints:         <none>
$ kubectl get pods --show-labels | head -2
NAME                        READY   STATUS    AGE   LABELS
shop-api-7d4b8c9f5d-2xk9p   1/1     Running   9m    app=shop-api,version=1.0
```

Compare the selector with the labels and the typo is obvious. Nothing logged an
error; the Service simply had nothing to send to.

**Endpoints exist but connections are refused.**

```bash
$ kubectl get endpoints shop-api
NAME       ENDPOINTS           AGE
shop-api   10.244.1.21:8080    2m
$ kubectl exec -it shop-worker-5f8d2c1a-pp31 -- wget -qO- --timeout=3 http://shop-api
wget: can't connect to remote host (10.96.142.88): Connection refused
```

The endpoint port is 8080 and the container listens on 3000 — `targetPort` is
wrong. The endpoint list shows the port it is forwarding to, which makes this
quick to confirm.

**Endpoints disappear during a deploy.** Either the selector is pinned to a
version label, or the new pods are not passing readiness. `kubectl get endpoints`
during the rollout distinguishes them: a pinned selector drops to `<none>` as new
pods appear, while a readiness problem keeps the old endpoints until they are
removed.

## Real-world scenarios

**"The Service works from inside the cluster but not from my laptop."**

That is a `ClusterIP`, which is exactly what it is for. Use
`kubectl port-forward svc/shop-api 8080:80` for development, or an Ingress for
real traffic. Do not switch it to `LoadBalancer` just to test it.

**"`EXTERNAL-IP` has said `<pending>` for ten minutes."**

Nothing is provisioning a load balancer. On a managed cloud cluster, check the
cloud-controller-manager and your quota. On kind, minikube or k3s, there is no
provider — use `port-forward`, a NodePort, or minikube's tunnel.

**"Two pods answer and one does not."**

One pod is in the endpoint list but broken, or was just added and is not really
ready. `kubectl get endpoints` lists them; curl each pod IP directly from
another pod to find the odd one out.

**"I need to reach a database outside the cluster by a cluster name."**

```yaml
apiVersion: v1
kind: Service
metadata:
  name: shop-db
spec:
  type: ExternalName
  externalName: shop.abc123.eu-west-1.rds.amazonaws.com
```

Pods then use `shop-db:5432` and the name resolves to the external host. Moving
the database later is a one-line change, and no application configuration moves
with it.

**"How do I get a stable DNS name per pod, not per Service?"**

That is a headless Service — `clusterIP: None`. It creates DNS records for each
pod rather than one virtual IP, which is what StatefulSets use for databases
where clients must reach a specific member.

**"Traffic is not balanced evenly."**

A Service load-balances per **connection**, not per request. A client holding one
keep-alive connection sends everything down it. That is normal, and it is why
gRPC and HTTP/2 clients often need a proxy that balances per request.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A selector that does not match the labels | The Service resolves in DNS and refuses every connection, silently | `kubectl get endpoints`, then compare with `kubectl get pods --show-labels` |
| Confusing `port` and `targetPort` | The Service accepts the connection and then cannot deliver it | The endpoint list shows the port it forwards to |
| Pinning a selector to a version label | It works perfectly until the next rollout, then empties | Select on `app`, not on `version` |
| An empty selector | It matches every pod in the namespace | Always name at least one label |
| A `LoadBalancer` per service | Most providers bill per load balancer | One Ingress in front of ClusterIP Services |
| Addressing a pod IP directly | It changes on every replacement | That is the whole reason Services exist |

## Practice

`kubectl get svc` shows a ClusterIP and `kubectl get pods` shows three pods
`Running` and `1/1`, but requests to the Service time out. Which command do you
run first, and what are the two things it distinguishes?

Run `kubectl get endpoints shop-api`.

If it shows `<none>`, the selector does not match the pod labels — compare
`kubectl describe svc` against `kubectl get pods --show-labels` and look for a
typo, a case difference, or a selector pinned to a version.

If it **lists addresses**, the selector is fine and the problem is the port or
the application. Check the port in the endpoint list against what the container
actually listens on, which is the `targetPort` mistake.

The reason this command comes first is that it splits the problem cleanly in two
and takes a second to run. A timeout rather than a refusal also hints at the
answer: a Service with no endpoints usually refuses immediately, while a timeout
more often means the packets reach a pod that never replies.

:::keypoints
- A Service is one stable name and IP forwarding to whichever pods currently match its selector.
- `port` is what the Service listens on; `targetPort` is the port on the pod.
- A selector matches when **every** pair in it appears in the pod's labels — extra pod labels are fine, missing ones are not.
- A selector typo, a case difference, or a selector pinned to a version all fail with no error at all.
- `kubectl get endpoints` catches every one of those in one command.
- The types build on each other: a LoadBalancer has a NodePort, which has a ClusterIP. One Ingress beats a LoadBalancer per service.
:::
