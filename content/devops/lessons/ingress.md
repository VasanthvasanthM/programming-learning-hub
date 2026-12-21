---
title: Kubernetes ingress — manifest and commands with examples
description: One entry point routing by hostname and path to many Services, with TLS. The manifest, the controller you must install, and how path matching really works.
kind: lesson
track: devops
block: E · Kubernetes
order: 35
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An Ingress routes outside HTTP traffic to Services by hostname and path, so one load balancer serves many applications. It does nothing on its own — you must install an ingress controller, which is the proxy that reads your Ingress objects and implements them.
faq:
  - question: Why does my Ingress do nothing after I apply it?
    answer: Because an Ingress is only a set of rules. Something has to read them and route traffic, and that is the ingress controller. Without one installed, the object exists, has no address, and nothing happens.
  - question: What is the difference between an Ingress and a LoadBalancer Service?
    answer: A LoadBalancer Service gets its own cloud load balancer, so ten services means ten of them. An Ingress puts one load balancer in front of many ClusterIP Services and routes by hostname and path, which is far cheaper.
  - question: What does pathType Prefix actually match?
    answer: It matches whole path segments, not characters. The prefix /api matches /api and /api/users but not /apifoo, because the comparison is per segment. Exact matches the whole path and nothing below it.
  - question: Which rule wins when two paths both match?
    answer: The longest matching path wins, and an Exact match beats a Prefix match of the same length. So a specific rule can sit alongside a catch-all without the catch-all swallowing it.
  - question: How do I get HTTPS?
    answer: Reference a TLS secret holding a certificate and key for the hostname. With cert-manager installed, one annotation makes it obtain and renew a certificate from Let's Encrypt automatically.
---

A Service of type `LoadBalancer` gets its own cloud load balancer. Ten services
means ten load balancers and ten bills.

An Ingress is the alternative: **one entry point that routes by hostname and
path to many ClusterIP Services.**

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl apply -f ingress.yaml` | Create or update the rules |
| `kubectl get ingress` | List rules, hosts and the external address |
| `kubectl describe ingress <name>` | Rules, backends and events |
| `kubectl get ingressclass` | Which controllers are installed |
| `kubectl -n ingress-nginx logs deploy/ingress-nginx-controller` | The proxy's own logs |

## An Ingress is only rules

**This is the thing to understand first.** An Ingress object describes routing.
It does not route anything. A separate component — the **ingress controller** —
watches Ingress objects and configures a real proxy.

```text
   internet
      |
      v
   [ one cloud load balancer ]
      |
      v
   [ ingress controller pod ]   <- nginx, Traefik, HAProxy, cloud-native
      |   reads Ingress objects and routes accordingly
      +---------------+---------------+
      |               |               |
   Service         Service         Service
   shop-api        shop-web        shop-admin
   (ClusterIP)     (ClusterIP)     (ClusterIP)
```

Without a controller, nothing happens:

```bash
$ kubectl get ingress
NAME        CLASS    HOSTS              ADDRESS   PORTS   AGE
shop-edge   <none>   shop.example.com             80      4m
```

**`ADDRESS` is empty and `CLASS` is `<none>`.** The object is valid and inert.
Install a controller and it fills in:

```bash
$ kubectl get ingressclass
NAME    CONTROLLER             PARAMETERS   AGE
nginx   k8s.io/ingress-nginx   <none>       2m
$ kubectl get ingress
NAME        CLASS   HOSTS              ADDRESS         PORTS   AGE
shop-edge   nginx   shop.example.com   203.0.113.40    80      6m
```

## The manifest

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop-edge
spec:
  ingressClassName: nginx
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: shop-api
                port:
                  number: 80
          - path: /
            pathType: Prefix
            backend:
              service:
                name: shop-web
                port:
                  number: 80
```

```bash
$ kubectl apply -f ingress.yaml
ingress.networking.k8s.io/shop-edge created
$ kubectl describe ingress shop-edge
Name:             shop-edge
Ingress Class:    nginx
Rules:
  Host              Path  Backends
  ----              ----  --------
  shop.example.com
                    /api   shop-api:80 (10.244.1.21:3000,10.244.2.17:3000)
                    /      shop-web:80 (10.244.1.33:8080)
Annotations:        <none>
Events:
  Type    Reason  Age   From                      Message
  ----    ------  ----  ----                      -------
  Normal  Sync    30s   nginx-ingress-controller  Scheduled for sync
```

The `Backends` column shows the **resolved endpoint IPs**, which makes
`describe ingress` a good second stop after `get endpoints`: if a backend shows
no addresses, the problem is in the Service, not the Ingress.

| Field | What it does |
| --- | --- |
| `spec.ingressClassName` | Which controller should implement this |
| `rules[].host` | Match on the `Host` header. Omit it to match any host. |
| `paths[].path` | The URL path to match |
| `paths[].pathType` | `Prefix`, `Exact` or `ImplementationSpecific` |
| `paths[].backend.service` | The Service name and port to forward to |

## pathType matters more than it looks

**What it does.** Decides how `path` is compared with the request.

| `pathType` | Meaning |
| --- | --- |
| `Prefix` | Match whole path **segments** under this prefix |
| `Exact` | Match this path and nothing else |
| `ImplementationSpecific` | Up to the controller — avoid it |

**`Prefix` compares segments, not characters.** This is the part people get
wrong:

| Rule | Request | Match? |
| --- | --- | --- |
| `/api` Prefix | `/api` | Yes |
| `/api` Prefix | `/api/users` | Yes |
| `/api` Prefix | `/apifoo` | **No** — `apifoo` is a different segment |
| `/api` Exact | `/api/users` | **No** |
| `/api/` Prefix | `/api` | Yes — a trailing slash is ignored |

When two rules both match, **the longest path wins**, and `Exact` beats `Prefix`
at equal length. That is what lets a specific rule coexist with a catch-all `/`.

## TLS

**What it does.** Terminates HTTPS at the ingress controller, using a
certificate from a Secret.

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop-edge
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
spec:
  ingressClassName: nginx
  tls:
    - hosts:
        - shop.example.com
      secretName: shop-tls
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: shop-web
                port:
                  number: 80
```

```bash
$ kubectl get secret shop-tls
NAME       TYPE                DATA   AGE
shop-tls   kubernetes.io/tls   2      3m
$ kubectl get ingress shop-edge
NAME        CLASS   HOSTS              ADDRESS        PORTS     AGE
shop-edge   nginx   shop.example.com   203.0.113.40   80, 443   3m
```

`PORTS` now lists 443. Two details:

- **The Secret must be `kubernetes.io/tls`** with `tls.crt` and `tls.key` keys,
  and it must be in the **same namespace** as the Ingress. A Secret in another
  namespace is simply not found.
- **The `cert-manager.io/cluster-issuer` annotation** is cert-manager's, not
  Kubernetes'. With cert-manager installed, it obtains and renews the
  certificate for you; without it, the annotation does nothing at all.

## Why it works — longest match wins

Routing is a matching problem, and the resolution order is worth being precise
about, because a catch-all rule that swallows everything is a common and
confusing outage.

```python
# The rules from a realistic Ingress, in the order they appear in the YAML.
rules = [
    {"host": "shop.example.com",  "path": "/api/v2", "type": "Prefix", "service": "shop-api-v2"},
    {"host": "shop.example.com",  "path": "/api",    "type": "Prefix", "service": "shop-api"},
    {"host": "shop.example.com",  "path": "/health", "type": "Exact",  "service": "shop-probe"},
    {"host": "shop.example.com",  "path": "/",       "type": "Prefix", "service": "shop-web"},
    {"host": "admin.example.com", "path": "/",       "type": "Prefix", "service": "shop-admin"},
]

def matches(rule, host, path):
    if rule["host"] and rule["host"] != host:
        return False
    if rule["type"] == "Exact":
        return rule["path"] == path
    # Prefix compares whole segments, so /api does not match /apifoo.
    wanted = [s for s in rule["path"].split("/") if s]
    actual = [s for s in path.split("/") if s]
    return actual[:len(wanted)] == wanted

def route(host, path):
    candidates = [r for r in rules if matches(r, host, path)]
    if not candidates:
        return None, []
    # Longest path wins; Exact beats Prefix at the same length.
    best = max(candidates, key=lambda r: (len(r["path"]), r["type"] == "Exact"))
    return best, candidates

requests = [
    ("shop.example.com",  "/"),
    ("shop.example.com",  "/about"),
    ("shop.example.com",  "/api"),
    ("shop.example.com",  "/api/users"),
    ("shop.example.com",  "/api/v2/users"),
    ("shop.example.com",  "/apifoo"),
    ("shop.example.com",  "/health"),
    ("shop.example.com",  "/health/deep"),
    ("admin.example.com", "/settings"),
    ("other.example.com", "/"),
]

print(f"{'request':42} {'routed to':14} matched")
print("-" * 72)
for host, path in requests:
    best, candidates = route(host, path)
    target = best["service"] if best else "404 (no rule)"
    print(f"{host + path:42} {target:14} {len(candidates)}")

print()
print("Note /apifoo -> shop-web, not shop-api: Prefix matches whole")
print("segments, so /api never matches /apifoo.")
print("Note /health/deep -> shop-web too: the /health rule is Exact,")
print("so it covers that one path and nothing underneath it.")
```

```output
request                                    routed to      matched
------------------------------------------------------------------------
shop.example.com/                          shop-web       1
shop.example.com/about                     shop-web       1
shop.example.com/api                       shop-api       2
shop.example.com/api/users                 shop-api       2
shop.example.com/api/v2/users              shop-api-v2    3
shop.example.com/apifoo                    shop-web       1
shop.example.com/health                    shop-probe     2
shop.example.com/health/deep               shop-web       1
admin.example.com/settings                 shop-admin     1
other.example.com/                         404 (no rule)  0

Note /apifoo -> shop-web, not shop-api: Prefix matches whole
segments, so /api never matches /apifoo.
Note /health/deep -> shop-web too: the /health rule is Exact,
so it covers that one path and nothing underneath it.
```

Three results in that table are the ones worth remembering.

**`/apifoo` goes to `shop-web`.** If `Prefix` matched characters it would reach
`shop-api`, and a route you never intended would exist.

**`/health/deep` goes to `shop-web`.** The `Exact` rule covers `/health` only,
which is usually what you want for a probe endpoint.

**`other.example.com` is a 404.** Every rule names a host, so an unmatched
hostname matches nothing. A rule with **no** `host` would catch it — which is how
people accidentally serve their application on every domain pointed at the
cluster.

## Real-world scenarios

**"I applied the Ingress and nothing happens."**

```bash
$ kubectl get ingressclass
No resources found
```

No controller is installed. Install one — ingress-nginx is the usual choice —
and the `ADDRESS` column fills in. This is the single most common first
experience with Ingress.

**"404 from the ingress controller, but the Service works."**

The Service is fine, so the fault is in matching. Check the `Host` header you are
actually sending:

```bash
$ curl -s -H "Host: shop.example.com" http://203.0.113.40/api/health
{"status":"ok"}
$ curl -s http://203.0.113.40/api/health
<html><head><title>404 Not Found</title></head>
```

Without the header there is no hostname to match, so no rule applies. In
production that header comes from DNS; while testing, pass it yourself.

**"502 Bad Gateway."**

The controller matched a rule and could not reach the backend.
`kubectl describe ingress` shows the resolved endpoints — if they are empty, it
is a Service selector problem, so go back to `kubectl get endpoints`. If they are
present, the port is usually wrong: the Ingress names the **Service** port, not
the container port.

**"The certificate is not issued."**

```bash
$ kubectl get certificate
NAME       READY   SECRET     AGE
shop-tls   False   shop-tls   12m
$ kubectl describe certificate shop-tls | tail -3
  Warning  Failed  10m  cert-manager  Failed to verify ACME account:
           acme: error presenting challenge: no configured challenge solvers
```

Reading the Certificate object rather than the Ingress is the shortcut here.
The usual causes are DNS not yet pointing at the load balancer, or the HTTP-01
challenge path being intercepted by a catch-all rule.

**"One application is being served on every domain."**

A rule with no `host:` matches any hostname. Add the host to every rule, and
keep a deliberate catch-all only if you want one.

**"Can I route on a header or a cookie?"**

Not with the standard Ingress object — it routes on host and path only. Anything
more needs controller-specific annotations, or the newer Gateway API, which was
designed to replace Ingress for exactly this reason.

## Common mistakes

**Expecting an Ingress to work with no controller.** It is only rules.

**Assuming `Prefix` matches characters.** It matches whole segments.

**Putting the TLS Secret in another namespace.** It must be alongside the
Ingress.

**Naming the container port in the backend.** The backend takes the **Service**
port.

**Omitting `host:` and then wondering why every domain serves your app.**

**One Ingress per service with conflicting annotations.** Controller annotations
often apply per Ingress; split applications across namespaces or consolidate the
rules.

## Practice

Your Ingress has two rules on `shop.example.com`: `/` as `Prefix` to `shop-web`,
and `/api` as `Prefix` to `shop-api`. A request to
`https://shop.example.com/api/orders` returns the web application's 404 page
rather than the API. What is the likely cause?

The routing itself is right — `/api` is longer than `/`, so it wins for
`/api/orders`. The web app answering means the request reached `shop-web`, so
either the rule is not matching or it is not present as you think.

Two checks. `kubectl describe ingress` shows the rules the controller actually
loaded; a YAML indentation slip can put the second path under the wrong key and
silently produce one rule instead of two. And if both rules are listed, look at
the backend endpoints — but note the clue in the symptom: a *web application's*
404 page means `shop-web` served it, whereas a missing backend would give you the
controller's own plain 502 or 404. The page that answers tells you which hop
failed.
