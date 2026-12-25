---
title: What Helm is — charts, releases and commands
description: Helm packages Kubernetes manifests into a chart you can install with one command. What a chart and a release are, and the commands you use daily.
kind: lesson
track: devops
block: F · Helm
order: 45
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A chart is a package of Kubernetes templates plus default values. A release is one installed copy of a chart, with a name and a version history. Helm renders the templates with your values and sends the result to the cluster, so installing an application is one command instead of a folder of YAML.
faq:
  - question: What is the difference between a chart and a release?
    answer: A chart is the package on disk or in a repository, like an installer. A release is one installed instance of it in a cluster, with its own name, its own values and its own revision history. One chart can produce many releases.
  - question: Do I still need to understand Kubernetes manifests?
    answer: Yes, completely. Helm generates manifests and nothing more, so every error it produces is a Kubernetes error underneath. Helm is a packaging tool, not a replacement for knowing what a Deployment is.
  - question: Can I see what Helm will send before installing?
    answer: Yes, and you should. helm template renders the chart locally and prints the manifests without contacting a cluster at all, which makes it both the main debugging tool and safe to run anywhere.
  - question: Is Helm the only way to package Kubernetes manifests?
    answer: No. Kustomize patches plain YAML without templating and ships with kubectl. Helm gives you templating, a release history and a package registry, which matters most when you distribute a chart to other people.
  - question: What happened to Tiller?
    answer: It was the in-cluster component in Helm 2 and it was removed in Helm 3, along with its cluster-admin permissions. Modern Helm is a client-side tool that talks to the API server as you do, so any guide mentioning Tiller is out of date.
---

A real application is a Deployment, a Service, a ConfigMap, maybe an Ingress and
an HPA. Installing it means applying five files in the right order, with the
right values for this environment.

Helm packages those into a **chart** and installs it as a **release**:

- A **chart** is the package: templates plus default values.
- A **release** is one installed copy of that chart, with a name and a history.

On this page you will learn how to:

- tell a chart from a release, and `version` from `appVersion`
- render a chart to plain YAML with `helm template`, without a cluster
- scaffold a chart with `helm create` and know what each generated file is for
- install, list, inspect and remove a release
- decide whether a failure is a templating problem or a Kubernetes one

:::note
Everything below was really run. `helm` renders charts **without a cluster**, so
the rendering commands here are genuine output; the commands that install things
are marked as transcripts.
:::

:::syntax
```bash
helm template <release> <chart>     # render to YAML, no cluster needed
helm install <release> <chart>      # install it as a named release
helm uninstall <release>            # remove it
```

The release name comes first, the chart second — a directory, a `.tgz`, or
`repo/name`.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `helm create <name>` | Scaffold a new chart |
| `helm lint <chart>` | Check a chart for problems |
| `helm template <chart>` | **Render the manifests locally, no cluster** |
| `helm install <release> <chart>` | Install it as a named release |
| `helm list -A` | Every release, in every namespace |
| `helm status <release>` | What a release deployed, and its state |
| `helm upgrade <release> <chart>` | Apply a new version or new values |
| `helm uninstall <release>` | Remove it |
| `helm show chart <chart>` | The chart's metadata |
| `helm show values <chart>` | Its default values |

## A chart is three things

The smallest useful chart is one metadata file, one values file and one
template.

```yaml
# shop/Chart.yaml
apiVersion: v2
name: shop
description: The Riverside Books shop API
type: application
version: 0.1.0
appVersion: "1.0.0"
```

```yaml
# shop/values.yaml
replicaCount: 2

image:
  repository: shop-api
  tag: "1.0"
  pullPolicy: IfNotPresent
```

```yaml
# shop/templates/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}-shop
  labels:
    app: {{ .Chart.Name }}
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      app: {{ .Chart.Name }}
  template:
    metadata:
      labels:
        app: {{ .Chart.Name }}
    spec:
      containers:
        - name: api
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          ports:
            - containerPort: 3000
```

**That is a complete chart.** The template is an ordinary Kubernetes manifest
with `{{ }}` placeholders, and the placeholders read from three built-in
objects:

| Object | Where it comes from |
| --- | --- |
| `.Values` | `values.yaml`, plus anything you override |
| `.Release` | The install itself — `.Name`, `.Namespace`, `.IsUpgrade` |
| `.Chart` | `Chart.yaml` — `.Name`, `.Version`, `.AppVersion` |

Two fields in `Chart.yaml` are easy to confuse:

| Field | What it versions | Bump it when |
| --- | --- | --- |
| `version` | The chart itself | You change the templates or the default values |
| `appVersion` | The software the chart installs | The application ships a new version |

:::warning
`appVersion` is only a label — nothing reads it but your own templates. Forget
to bump `version`, though, and a repository will keep serving the old chart
because the version number is the package's identity.
:::

## helm template — the command to learn first

**What it does.** Renders the chart with your values and prints the manifests.
It never contacts a cluster, so it is safe to run anywhere and is the way to see
exactly what Helm would send.

```python
import os, subprocess, tempfile

work = tempfile.mkdtemp()

def helm(*args):
    """Run helm in the scratch directory and return what it printed."""
    done = subprocess.run(["helm", *args], cwd=work,
                          capture_output=True, text=True)
    return (done.stdout + done.stderr).replace("\r\n", "\n").rstrip()

def write(path, text):
    full = os.path.join(work, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", newline="\n", encoding="utf-8") as fh:
        fh.write(text)

write("shop/Chart.yaml", """apiVersion: v2
name: shop
description: The Riverside Books shop API
type: application
version: 0.1.0
appVersion: "1.0.0"
""")

write("shop/values.yaml", """replicaCount: 2

image:
  repository: shop-api
  tag: "1.0"
  pullPolicy: IfNotPresent
""")

write("shop/templates/deployment.yaml", """apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}-shop
  labels:
    app: {{ .Chart.Name }}
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      app: {{ .Chart.Name }}
  template:
    metadata:
      labels:
        app: {{ .Chart.Name }}
    spec:
      containers:
        - name: api
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          ports:
            - containerPort: 3000
""")

print("$ helm lint shop")
print(helm("lint", "shop"))
print()
print("$ helm template shop")
print(helm("template", "shop"))
print()
print("$ helm template autumn-release shop")
print(helm("template", "autumn-release", "shop"))
```

```output
$ helm lint shop
==> Linting shop
[INFO] Chart.yaml: icon is recommended

1 chart(s) linted, 0 chart(s) failed

$ helm template shop
---
# Source: shop/templates/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: release-name-shop
  labels:
    app: shop
spec:
  replicas: 2
  selector:
    matchLabels:
      app: shop
  template:
    metadata:
      labels:
        app: shop
    spec:
      containers:
        - name: api
          image: "shop-api:1.0"
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000

$ helm template autumn-release shop
---
# Source: shop/templates/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: autumn-release-shop
  labels:
    app: shop
spec:
  replicas: 2
  selector:
    matchLabels:
      app: shop
  template:
    metadata:
      labels:
        app: shop
    spec:
      containers:
        - name: api
          image: "shop-api:1.0"
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
```

Three things to take from that output.

**The release name reaches the manifests.** With no name given, Helm uses the
placeholder `release-name`; name the release `autumn-release` and
`{{ .Release.Name }}-shop` becomes `autumn-release-shop`. That is how one chart
installs twice in one namespace without a collision.

**`# Source:` comments say which template produced which manifest.** On a chart
with twenty templates that is how you find the one that is wrong.

**`helm lint` reported an `[INFO]` and passed.** Lint grades what it finds:

| Level | What it means | Exit code |
| --- | --- | --- |
| `[INFO]` | Advice, such as a missing icon | 0 — passes |
| `[WARNING]` | A probable mistake | 0 — passes |
| `[ERROR]` | The chart is invalid | Non-zero — fails |

:::tip
Only `[ERROR]` fails the chart, so `helm lint` in CI will not stop a chart that
is merely questionable. Read the output, do not just check the exit code.
:::

## helm create — the scaffold

**What it does.** Generates a working chart with production-shaped templates.

```bash
$ helm create shop
Creating shop
$ find shop -type f | sort
shop/.helmignore
shop/Chart.yaml
shop/templates/_helpers.tpl
shop/templates/deployment.yaml
shop/templates/hpa.yaml
shop/templates/httproute.yaml
shop/templates/ingress.yaml
shop/templates/NOTES.txt
shop/templates/service.yaml
shop/templates/serviceaccount.yaml
shop/templates/tests/test-connection.yaml
shop/values.yaml
```

Worth knowing what each piece is:

| Path | What it is |
| --- | --- |
| `Chart.yaml` | Name, version, appVersion, dependencies |
| `values.yaml` | The default values, and your documentation of them |
| `templates/` | The manifests, with `{{ }}` placeholders |
| `templates/_helpers.tpl` | Named templates. The leading `_` means "not a manifest". |
| `templates/NOTES.txt` | Printed after install. Not applied to the cluster. |
| `templates/tests/` | Pods run by `helm test`, not by install |
| `.helmignore` | What to exclude when packaging, like `.dockerignore` |

:::note
Files beginning with `_` are not rendered as manifests. That is how
`_helpers.tpl` can hold template definitions without producing a Kubernetes
object of its own.
:::

:::tip
The scaffold is a starting point, not a standard. It carries an HPA, an Ingress
and a ServiceAccount you may not want. Deleting what you do not need is normal
and expected.
:::

## Installing — the cluster commands

These need a live cluster, so they are transcripts rather than captured output.

```bash
$ helm install shop ./shop --namespace shop --create-namespace
NAME: shop
LAST DEPLOYED: Tue Dec 23 09:14:02 2026
NAMESPACE: shop
STATUS: deployed
REVISION: 1
TEST SUITE: None
NOTES:
1. Get the application URL by running these commands:
  kubectl port-forward svc/shop 8080:80 --namespace shop
```

```bash
$ helm list -A
NAME  NAMESPACE  REVISION  UPDATED                  STATUS    CHART       APP VERSION
shop  shop       1         2026-12-23 09:14:02 UTC  deployed  shop-0.1.0  1.0.0
```

:::note
`REVISION: 1` is the thing to notice. Helm keeps a numbered history of every
install and upgrade, and that history is what makes `helm rollback` possible.
:::

```bash
$ helm status shop -n shop
NAME: shop
LAST DEPLOYED: Tue Dec 23 09:14:02 2026
NAMESPACE: shop
STATUS: deployed
REVISION: 1
```

```bash
$ helm uninstall shop -n shop
release "shop" uninstalled
```

Three ways to check a chart, and what each one can see:

| Command | Needs a cluster? | Catches |
| --- | --- | --- |
| `helm lint <chart>` | No | Chart structure and metadata problems |
| `helm template <chart>` | No | Template errors, and YAML that is the wrong shape |
| `helm install --dry-run --debug` | Yes | All of the above, plus missing CRDs, quotas and admission webhooks |

:::tip
Run `helm install --dry-run --debug` before anything unfamiliar. It renders the
chart *and* validates it against the real API server, which is the only one of
the three that can tell you the cluster will accept the result.
:::

## Why it works — Helm is a renderer plus a record

Helm does two things and it is worth separating them:

```text
   1. RENDER      chart templates + values  ->  plain Kubernetes YAML
                  happens entirely on your machine
                  this is what `helm template` shows you

   2. RECORD      apply that YAML, and store what was applied
                  as revision N of a release, in a Secret in the namespace
                  this is what makes upgrade and rollback possible
```

Step 1 means **every Helm problem is either a templating problem or a Kubernetes
problem**, and `helm template` tells you which. If the rendered YAML is wrong,
it is your template. If the rendered YAML is right and the install fails, it is
Kubernetes — a quota, an admission rule, a missing CRD.

Step 2 is the part people underuse. Helm stores each revision's manifest, so it
can compute what changed between two versions rather than blindly re-applying,
and can put the previous one back.

```bash
$ kubectl get secret -n shop -l owner=helm
NAME                          TYPE                 DATA   AGE
sh.helm.release.v1.shop.v1    helm.sh/release.v1   1      4m
sh.helm.release.v1.shop.v2    helm.sh/release.v1   1      1m
```

One Secret per revision, in the release's own namespace. That is the whole of
Helm's server-side state — there is no controller and no Tiller, which is the
main thing that changed in Helm 3.

## Real-world scenarios

**"`helm template` works but `helm install` fails."**

`template` never talks to the API server, so it cannot see anything the cluster
would object to. Re-run with `helm install --dry-run --debug`, which does
validate, and the message will name the real cause — usually a quota, a missing
CRD, or an admission webhook.

**"I need to install the same chart twice in one namespace."**

Give it two release names. As long as the templates use `{{ .Release.Name }}` in
object names, nothing collides:

```bash
$ helm install shop-blue ./shop -n shop
$ helm install shop-green ./shop -n shop
```

A chart that hard-codes object names cannot do this, which is the practical
reason the scaffold prefixes everything with the release name.

**"Someone edited the Deployment with `kubectl` and the next upgrade reverted
it."**

Expected. Helm compares the previous revision's manifest with the new one and
reconciles against that, so a manual change outside Helm is invisible to it and
gets overwritten. Make the change in the chart or in values.

**"We are on Helm 2 guides that mention Tiller."**

They are obsolete. Helm 3 removed the in-cluster component entirely, along with
the cluster-admin service account it needed. Anything about `helm init` or
Tiller does not apply.

**"Should we use Helm or Kustomize?"**

Kustomize patches plain YAML and needs no templating language, which suits one
team's own manifests across a few environments. Helm gives templating, a
version history, rollbacks and a distribution format, which matters when you
publish a chart for other people to install. Many teams use Kustomize for their
own services and Helm for third-party software.

**"`helm list` shows nothing but the pods are running."**

You are in the wrong namespace, or the workload was not installed by Helm at
all. `helm list -A` searches everywhere; if it is still absent, somebody applied
plain manifests and Helm has no record of them.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Treating Helm as a Kubernetes replacement | Every error underneath is still a Kubernetes error, and the Helm message hides it | Read the rendered manifest; learn what a Deployment is |
| Installing without `--dry-run` on an unfamiliar chart | A quota, a missing CRD or an admission webhook fails the install half-applied | `helm install --dry-run --debug` first |
| Hard-coding object names in templates | The chart can only be installed once per namespace | Prefix names with `{{ .Release.Name }}` |
| Editing a Helm-managed object with `kubectl` | The next upgrade reverts it, because Helm never saw the change | Change the chart or the values instead |
| Confusing `version` with `appVersion` | A repository keeps serving the old chart because `version` never moved | Bump `version` whenever the templates change |
| Following Helm 2 instructions | `helm init` and Tiller do not exist any more | Ignore anything mentioning Tiller |
| Looking for a release in one namespace | `helm list` is namespaced and shows nothing | `helm list -A` searches everywhere |
| Debugging an install failure without rendering first | You cannot tell a template bug from a cluster rejection | `helm template` — if the YAML is wrong it is yours, if it is right it is Kubernetes |

## Practice

You install a chart as release `shop`, then edit the Deployment directly with
`kubectl scale` to 5 replicas. Later you run `helm upgrade shop ./shop` with no
other changes. What happens to the replica count, and why?

It goes back to whatever `values.yaml` says — 2, in the chart above. Helm
compares the manifest it stored for revision 1 with the manifest it renders for
revision 2. Both say `replicas: 2`, so as far as Helm is concerned nothing
changed about that field, and it reconciles the live object to match.

Your `kubectl scale` was never recorded anywhere Helm looks, so it is not a
"change" it can preserve. The fix is to set the value in the chart —
`--set replicaCount=5`, or better in a values file — so the intent lives where
Helm will read it next time. And if the replica count is genuinely meant to vary
at runtime, it should be managed by an HPA and removed from the template
altogether, because otherwise every upgrade will fight the autoscaler.

:::keypoints
- A **chart** is the package; a **release** is one installed copy of it, with its own name and revision history.
- `helm template` renders a chart locally without a cluster — the first debugging step, and safe to run anywhere.
- Every Helm problem is either a templating problem or a Kubernetes problem, and `helm template` tells you which.
- Use `{{ .Release.Name }}` in object names so one chart can be installed twice in one namespace.
- `version` is the chart's own version; `appVersion` is just a label for the software it installs.
- Helm's entire server-side state is one Secret per revision in the release's namespace — no controller, no Tiller.
:::
