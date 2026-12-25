---
title: Kubernetes ConfigMaps and Secrets — with examples
description: Keep configuration out of your image. How to create both, the two ways to consume them, and why a Secret is only base64 and not encryption.
kind: lesson
track: devops
block: E · Kubernetes
order: 36
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A ConfigMap holds non-secret configuration and a Secret holds sensitive values. Both can be consumed as environment variables or mounted as files. A Secret is only base64-encoded, not encrypted, so anyone who can read it in the API has the plain value.
faq:
  - question: Is a Kubernetes Secret encrypted?
    answer: No. By default it is base64-encoded, which is an encoding and not encryption — anyone who can read the object can decode it in one command. Encryption at rest in etcd is a cluster setting somebody has to turn on.
  - question: Why did my pod not pick up the changed ConfigMap?
    answer: Because environment variables are set once when the container starts and never change. Mounted files do update after a delay, but variables require a restart. Use kubectl rollout restart to pick up the new values.
  - question: Should I use environment variables or mounted files?
    answer: Files for anything secret, because variables leak into crash dumps, child processes and debug endpoints that print the environment. Files also update without a restart, which variables never do.
  - question: What happens if a ConfigMap is missing?
    answer: The pod stays in ContainerCreating or CreateContainerConfigError and never starts, and the reason is in the pod events. Mark the reference optional if the pod should start without it.
  - question: How do I keep secrets out of Git when the manifest needs them?
    answer: Do not commit the Secret. Use a sealed or external secret so the repository holds an encrypted reference, with the real value kept in a secret manager and injected into the cluster.
---

Configuration does not belong in your image. If it did, you would rebuild to
change a log level, and the same image could not serve staging and production.

Kubernetes separates it into two objects: **ConfigMap** for ordinary
configuration and **Secret** for sensitive values. They work almost identically,
and the differences matter.

On this page you will learn how to:

- create both objects from literals, from files, and by hand
- inject them as environment variables or as mounted files
- see why mounted files update and variables never do
- understand exactly what a Secret protects, and what it does not

:::syntax
```bash
kubectl create configmap <name> --from-literal=<KEY>=<value>
kubectl create secret generic <name> --from-file=<KEY>=<path>
```

Same shape for both. `--from-file` keeps the value out of your shell history.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `kubectl create configmap <name> --from-literal=K=V` | Create from a value |
| `kubectl create configmap <name> --from-file=<path>` | Create from a file |
| `kubectl create secret generic <name> --from-literal=K=V` | Create a Secret |
| `kubectl get configmap <name> -o yaml` | Read it back |
| `kubectl get secret <name> -o jsonpath='{.data.K}' \| base64 -d` | Decode one value |
| `kubectl describe configmap <name>` | Keys and values, readably |
| `kubectl rollout restart deploy/<name>` | Make pods pick up changes |

:::warning
`describe` on a Secret deliberately hides the values, while `get -o yaml` shows
them base64-encoded. That is the whole of the "protection".
:::

## The manifests

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-config
data:
  LOG_LEVEL: "info"
  FEATURE_CHECKOUT_V2: "true"
  nginx.conf: |
    server {
      listen 80;
      location /health { return 200 'ok'; }
    }
```

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: shop-secrets
type: Opaque
stringData:
  DATABASE_PASSWORD: "pV8xQ2mL9tRw"
  STRIPE_API_KEY: "sk_live_4Dt0lF2xQaJ9mB7v"
```

```bash
$ kubectl apply -f config.yaml
configmap/shop-config created
secret/shop-secrets created
$ kubectl get configmap shop-config
NAME          DATA   AGE
shop-config   3      5s
```

| Field | What it does |
| --- | --- |
| `data` | Key-value pairs. On a Secret, values must be base64. |
| `stringData` | **Secret only** — plain text that Kubernetes encodes for you |
| `type` | `Opaque` for general secrets, or a built-in type such as `kubernetes.io/tls` |

:::tip
Use `stringData` when writing a Secret by hand. With `data` you must encode every
value yourself, and a value that is not valid base64 is rejected with a message
that does not obviously say so.
:::

A multi-line value — the `nginx.conf` above — uses YAML's `|` block, and that is
how you ship whole configuration files.

## Creating them from the command line

**What it does.** Avoids hand-encoding, and avoids putting values in a file you
might commit.

```bash
$ kubectl create configmap shop-config \
    --from-literal=LOG_LEVEL=info \
    --from-literal=FEATURE_CHECKOUT_V2=true
configmap/shop-config created
$ kubectl create configmap shop-nginx --from-file=nginx.conf
configmap/shop-nginx created
$ kubectl create secret generic shop-secrets \
    --from-literal=DATABASE_PASSWORD=pV8xQ2mL9tRw
secret/shop-secrets created
```

:::warning
`--from-literal` puts the value in your shell history, which the Linux secrets
lesson warned about. Read it from a file instead.
:::

```bash
$ kubectl create secret generic shop-secrets \
    --from-file=DATABASE_PASSWORD=/run/secrets/db_password
secret/shop-secrets created
```

To update an existing one, `create` fails because it already exists. The usual
idiom regenerates and applies in one step:

```bash
$ kubectl create secret generic shop-secrets \
    --from-file=DATABASE_PASSWORD=/run/secrets/db_password \
    --dry-run=client -o yaml | kubectl apply -f -
secret/shop-secrets configured
```

## Using them as environment variables

**What it does.** Injects values into the container's environment when it
starts.

```yaml
spec:
  containers:
    - name: api
      image: shop-api:1.0
      env:
        - name: LOG_LEVEL
          valueFrom:
            configMapKeyRef:
              name: shop-config
              key: LOG_LEVEL
        - name: DATABASE_PASSWORD
          valueFrom:
            secretKeyRef:
              name: shop-secrets
              key: DATABASE_PASSWORD
      envFrom:
        - configMapRef:
            name: shop-config
```

```bash
$ kubectl exec -it shop-api-7d4b8c9f5d-2xk9p -- printenv LOG_LEVEL
info
```

| Form | What it does |
| --- | --- |
| `configMapKeyRef` | One named key from a ConfigMap |
| `secretKeyRef` | One named key from a Secret |
| `envFrom.configMapRef` | **Every** key, as variables |
| `envFrom.secretRef` | Every key of a Secret, as variables |

:::warning
`envFrom` is convenient and worth using carefully. Every key becomes a variable,
so adding a key to the ConfigMap changes the container's environment without
anyone editing the Deployment. Keys that are not valid variable names are
silently skipped.
:::

## Using them as files

**What it does.** Mounts each key as a file in a directory.

```yaml
spec:
  containers:
    - name: api
      image: shop-api:1.0
      volumeMounts:
        - name: config
          mountPath: /etc/shop
          readOnly: true
        - name: secrets
          mountPath: /etc/shop/secrets
          readOnly: true
  volumes:
    - name: config
      configMap:
        name: shop-config
    - name: secrets
      secret:
        secretName: shop-secrets
        defaultMode: 0400
```

```bash
$ kubectl exec -it shop-api-7d4b8c9f5d-2xk9p -- ls -l /etc/shop
total 0
lrwxrwxrwx 1 root root 21 Mar  1 09:14 FEATURE_CHECKOUT_V2 -> ..data/FEATURE_CHECKOUT_V2
lrwxrwxrwx 1 root root 11 Mar  1 09:14 LOG_LEVEL -> ..data/LOG_LEVEL
lrwxrwxrwx 1 root root 12 Mar  1 09:14 nginx.conf -> ..data/nginx.conf
$ kubectl exec -it shop-api-7d4b8c9f5d-2xk9p -- cat /etc/shop/LOG_LEVEL
info
```

:::note
The symlinks are how Kubernetes updates a mounted ConfigMap atomically — it writes
a new directory and moves the `..data` link, so a reader never sees a half-written
file.
:::

Files are the better choice for secrets, for three reasons:

| Reason | What it prevents |
| --- | --- |
| They do not appear in `printenv` or a crash dump | A debug endpoint or error report leaking the value |
| They are not inherited by child processes | Every tool the app shells out to holding the credential |
| `defaultMode: 0400` applies | Anything but the container's own user reading the file |

## The difference that matters: files update, variables do not

```bash
$ kubectl create configmap shop-config --from-literal=LOG_LEVEL=debug \
    --dry-run=client -o yaml | kubectl apply -f -
configmap/shop-config configured
$ kubectl exec -it shop-api-7d4b8c9f5d-2xk9p -- cat /etc/shop/LOG_LEVEL
debug
$ kubectl exec -it shop-api-7d4b8c9f5d-2xk9p -- printenv LOG_LEVEL
info
```

:::warning
The file changed and the variable did not. Environment variables are set once when
the process starts and cannot be changed from outside afterwards — a property of
processes, not a Kubernetes limitation. Mounted files are updated by the kubelet,
typically within a minute.
:::

To pick up a change in a variable, replace the pods:

```bash
$ kubectl rollout restart deploy/shop-api
deployment.apps/shop-api restarted
```

:::note
Changing a ConfigMap does not start a rollout on its own, because the pod template
did not change. That is why `rollout restart` exists.
:::

## Why it works — base64 is an encoding, not encryption

This is the most important thing on the page, and the most widely
misunderstood. A Secret's values are base64. Base64 is reversible by anyone, with
no key.

```python
import base64

# Exactly what kubectl get secret -o yaml shows you.
secret_yaml_data = {
    "DATABASE_PASSWORD": "cFY4eFEybUw5dFJ3",
    "STRIPE_API_KEY": "c2tfbGl2ZV80RHQwbEYyeFFhSjltQjd2",
}

print("what the object stores:\n")
for key, encoded in secret_yaml_data.items():
    print(f"  {key:18} {encoded}")

print("\nwhat anyone who can read it sees, with no key and no password:\n")
for key, encoded in secret_yaml_data.items():
    plain = base64.b64decode(encoded).decode()
    print(f"  {key:18} {plain}")

print("\nand it round-trips both ways, which is what 'encoding' means:")
value = "pV8xQ2mL9tRw"
encoded = base64.b64encode(value.encode()).decode()
print(f"  encode('{value}') -> {encoded}")
print(f"  decode('{encoded}') -> {base64.b64decode(encoded).decode()}")
print(f"  survives a round trip: {base64.b64decode(encoded).decode() == value}")

print()
print("Compare what each object type actually protects:\n")
protections = {
    "hidden from kubectl describe":       {"ConfigMap": False, "Secret": True},
    "hidden from kubectl get -o yaml":    {"ConfigMap": False, "Secret": False},
    "encrypted in etcd by default":       {"ConfigMap": False, "Secret": False},
    "kept out of node disk where possible": {"ConfigMap": False, "Secret": True},
    "covered by separate RBAC rules":     {"ConfigMap": True,  "Secret": True},
}
print(f"{'':40} {'ConfigMap':>10} {'Secret':>8}")
for claim, values in protections.items():
    fmt = lambda v: "yes" if v else "no"
    print(f"{claim:40} {fmt(values['ConfigMap']):>10} {fmt(values['Secret']):>8}")

print()
print("So a Secret buys you RBAC separation and less accidental exposure.")
print("It does not buy you secrecy from anyone who can read the object.")
```

```output
what the object stores:

  DATABASE_PASSWORD  cFY4eFEybUw5dFJ3
  STRIPE_API_KEY     c2tfbGl2ZV80RHQwbEYyeFFhSjltQjd2

what anyone who can read it sees, with no key and no password:

  DATABASE_PASSWORD  pV8xQ2mL9tRw
  STRIPE_API_KEY     sk_live_4Dt0lF2xQaJ9mB7v

and it round-trips both ways, which is what 'encoding' means:
  encode('pV8xQ2mL9tRw') -> cFY4eFEybUw5dFJ3
  decode('cFY4eFEybUw5dFJ3') -> pV8xQ2mL9tRw
  survives a round trip: True

Compare what each object type actually protects:

                                          ConfigMap   Secret
hidden from kubectl describe                     no      yes
hidden from kubectl get -o yaml                  no       no
encrypted in etcd by default                     no       no
kept out of node disk where possible             no      yes
covered by separate RBAC rules                  yes      yes

So a Secret buys you RBAC separation and less accidental exposure.
It does not buy you secrecy from anyone who can read the object.
```

:::warning
Read that table rather than the name of the object. A Secret is not secret from
anyone who can `get` it. What it genuinely gives you is a separate thing to write
access-control rules about, values kept out of `describe` output, and an attempt
to avoid writing them to node disk.
:::

What it does **not** give you, unless somebody configured it:

```bash
$ kubectl get secret shop-secrets -o jsonpath='{.data.DATABASE_PASSWORD}' | base64 -d
pV8xQ2mL9tRw
```

One command, no credentials beyond read access to the namespace.

Three things turn this into real protection:

| Measure | What it stops |
| --- | --- |
| Encryption at rest in etcd, via a cluster `EncryptionConfiguration` | A stolen etcd backup being a plain-text list of every credential |
| RBAC that does not grant `get secrets` broadly | A read-only role being equivalent to handing over every value |
| An external secret manager, with the cluster holding only a reference | High-value credentials living in the cluster at all |

## Keeping secrets out of Git

**The problem.** GitOps wants your manifests in a repository, and a Secret
manifest contains the value.

```bash
$ kubectl get secret shop-secrets -o yaml > secret.yaml
$ git add secret.yaml   # now the password is in history, permanently
```

Three real answers, in increasing order of effort:

| Approach | How it works |
| --- | --- |
| **Sealed Secrets** | You commit an encrypted `SealedSecret`; a controller in the cluster decrypts it. Only the cluster can. |
| **External Secrets Operator** | You commit an `ExternalSecret` that names a key in a secret manager; the operator fetches and creates the real Secret. |
| **Provider CSI driver** | The secret is mounted straight from the provider's manager, never becoming a Kubernetes Secret at all. |

:::warning
All three keep the plain value out of the repository, which is the requirement.
Committing a plain Secret manifest means the value is in every clone forever, and
the only remedy is rotation.
:::

## Real-world scenarios

**"The pod will not start and says `CreateContainerConfigError`."**

```bash
$ kubectl describe pod shop-api-7d4b8c9f5d-2xk9p | tail -3
Events:
  Warning  Failed  12s  kubelet  Error: configmap "shop-config" not found
```

The reference names something that does not exist — a typo, or the wrong
namespace, since ConfigMaps and Secrets are namespaced and never shared across
namespaces. Mark it `optional: true` if the pod should start regardless.

**"I changed the Secret and nothing happened."**

Environment variables need a restart. `kubectl rollout restart deploy/<name>`.
If you mounted it as a file, wait up to a minute and check the file rather than
the variable.

**"Our logs contain the database password."**

Something printed the environment — a debug endpoint, a crash handler, or an
error report. This is the strongest argument for mounting secrets as files:
`printenv` then shows nothing, and the Linux secrets lesson covers masking by
name.

**"A developer needs read access to one namespace and we do not want them
reading secrets."**

Then do not grant `get` on `secrets` in that namespace, because it is
indistinguishable from granting the values. Split the sensitive values into a
separate namespace, or move them to an external manager.

**"The same config differs between staging and production."**

That is exactly what these objects are for: one image, a different ConfigMap per
environment. If the *shape* differs too, that is usually a sign the application
is reading configuration it should be given.

**"Can a pod in another namespace use my ConfigMap?"**

No. Both objects are namespaced and there is no cross-namespace reference.
Duplicate it, or use a tool that replicates it for you.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Believing a Secret is encrypted | `base64 -d` reveals it to anyone with read access to the namespace | Encryption at rest in etcd, plus RBAC that withholds `get secrets` |
| Committing a Secret manifest | The value is in every clone, permanently | Sealed Secrets, External Secrets Operator, or a provider CSI driver |
| Environment variables for secrets | They leak into crash dumps, child processes and anything that prints the environment | Mount them as files with `defaultMode: 0400` |
| Expecting a ConfigMap change to restart pods | Nothing happens, because the pod template is unchanged | `kubectl rollout restart deploy/<name>` |
| A secret in a ConfigMap | It shows up in `describe` and in every tool that dumps configuration | Use a Secret, even though it is only base64 |
| Hand-encoding into `data` | An invalid base64 value is rejected with a message that does not say so | Use `stringData` |
| Assuming a missing key is harmless | The pod will not start: `CreateContainerConfigError` | Fix the reference, or mark it `optional: true` |

## Practice

A colleague says "the password is safe, it is in a Secret and base64-encoded".
What do you tell them, and what would actually make it safe?

Base64 is an encoding, not encryption — `base64 -d` reverses it with no key, so
anyone who can run `kubectl get secret` in that namespace has the password. The
encoding exists so that binary values survive YAML, not to protect anything.

What genuinely helps is three separate things. **Encryption at rest** in etcd, so
a stolen backup is not a list of credentials. **RBAC** that does not hand out
`get` on secrets, since that permission is equivalent to the values themselves.
And for anything high-value, an **external secret manager**, so the cluster holds
a reference and the audit trail of who read what lives somewhere that records it.

The useful framing for the conversation: a Secret is about *access control*, not
*secrecy*. It gives you a separate object to write rules about — which is worth
having, and is not the same as being encrypted.

:::keypoints
- One image, a different ConfigMap per environment — that is what these objects are for.
- Use `stringData` when writing a Secret by hand; `data` requires you to base64-encode every value yourself.
- Mounted files are updated by the kubelet within about a minute. Environment variables are set once and never change.
- Changing a ConfigMap starts no rollout, because the pod template did not change. `kubectl rollout restart` does.
- A Secret's values are base64 — an encoding anyone can reverse with no key. It buys RBAC separation, not secrecy.
- Encryption at rest, narrow RBAC on `get secrets`, and an external manager are what make a secret actually safe.
:::
