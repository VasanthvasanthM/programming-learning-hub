---
title: Helm dependencies and subcharts — with examples
description: Declare another chart as a dependency, pass values into it, and switch it off with condition. Includes a real parent and subchart rendered together.
kind: lesson
track: devops
block: F · Helm
order: 51
runtime: helm
version: Helm 4.1
tested: yes
reviewed: 2026-12-26
answer: A dependency is another chart listed in Chart.yaml and pulled into charts/. Values for it go under a key named after the subchart, and condition switches it on or off. Global values are the only ones a parent and its subcharts share automatically.
faq:
  - question: Why does my subchart ignore the values I set?
    answer: Because values for a subchart must be nested under its name. Setting replicaCount at the top level configures the parent; the subchart reads subchartname.replicaCount instead.
  - question: What is the difference between condition and tags?
    answer: condition points at a single boolean value and switches that one dependency. tags label several dependencies so one switch turns a group on or off together. condition wins when both are present.
  - question: Do I commit the charts directory?
    answer: Either is defensible. Committing it makes builds reproducible with no network; committing only Chart.lock and running helm dependency build keeps the repository small. Pick one and be consistent, because mixing them causes confusing mismatches.
  - question: How do subcharts share a value with the parent?
    answer: Through the global key. Anything under global is visible to the parent and every subchart, which is how a shared image registry or a common domain is passed down without repeating it.
  - question: What is the difference between dependency update and dependency build?
    answer: update resolves the versions in Chart.yaml and rewrites Chart.lock. build installs exactly what Chart.lock already pins. Use build in CI so the versions cannot drift between runs.
---

An application rarely stands alone: it needs a database, a cache, a message
queue. Rather than copying somebody else's manifests, you declare their chart as
a **dependency**.

The part that confuses everyone is where the values go.

On this page you will learn how to:

- declare a dependency with a version range, and pin it with `Chart.lock`
- nest a subchart's values under the right key — including when it is aliased
- share one setting with every subchart through `global`
- switch a dependency off with `condition`, and test that it really is off
- see why values flow down only, and never up

:::syntax
```yaml
dependencies:
  - name: postgresql
    version: "15.5.x"
    repository: https://charts.bitnami.com/bitnami
    condition: postgresql.enabled
```

Then `helm dependency update` to download it and write `Chart.lock`.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `helm dependency update <chart>` | Resolve versions, download, write `Chart.lock` |
| `helm dependency build <chart>` | Download exactly what `Chart.lock` pins |
| `helm dependency list <chart>` | What is declared, and whether it is present |
| `helm repo add <name> <url>` | Register a chart repository |
| `helm search repo <term>` | Find a chart in your repositories |
| `helm pull <chart> --untar` | Download a chart to look inside it |
| `helm package <chart>` | Build a `.tgz` for publishing |

## Declaring a dependency

**What it does.** Lists another chart in `Chart.yaml`, with a version range and
where to get it.

```yaml
dependencies:
  - name: postgresql
    version: "15.5.x"
    repository: https://charts.bitnami.com/bitnami
    condition: postgresql.enabled

  - name: redis
    version: "~20.1.0"
    repository: https://charts.bitnami.com/bitnami
    condition: redis.enabled
    alias: cache

  - name: common
    version: "1.0.0"
    repository: file://../common
```

| Field | What it does |
| --- | --- |
| `name` | The chart to depend on |
| `version` | A version or a range — `15.5.x`, `~20.1.0`, `^2.0.0` |
| `repository` | A URL, `file://` for a local path, or `oci://` for a registry |
| `condition` | A values path that switches it on or off |
| `tags` | Labels, so one switch controls several dependencies |
| `alias` | Install it under a different name |
| `import-values` | Copy values up from the child to the parent |

Against a remote repository, `helm dependency update` prints what it fetched:

```bash
$ helm dependency update shop
Hang tight while we grab the latest from your chart repositories...
Saving 3 charts
Downloading postgresql from repo https://charts.bitnami.com/bitnami
Downloading redis from repo https://charts.bitnami.com/bitnami
Deleting outdated charts
```

`Chart.lock` is written at the same time, pinning the exact versions resolved. It
is the Helm equivalent of a lockfile, and it should be committed:

```yaml
dependencies:
- name: postgresql
  repository: https://charts.bitnami.com/bitnami
  version: 15.5.38
digest: sha256:4f1e8c3a7b2d9e05f6a1c84b3d7e2a9b5c8f0d31e6a4b7c2d9e5f81a3b6c4d70
generated: "2026-12-23T11:40:02Z"
```

| Command | What it does to `Chart.lock` | Use it |
| --- | --- | --- |
| `helm dependency update` | Re-resolves the ranges and **rewrites** the lock | On your own machine, when you mean to move a version |
| `helm dependency build` | Reads it, and downloads exactly what it pins | In CI, always |

:::warning
Use `build` in CI, never `update`. `update` re-resolves the version ranges and can
quietly pull a newer patch release. Two CI runs from the same commit then stop
being identical.
:::

## Where the values go

**This is the thing to learn.** Values for a subchart are nested under the
subchart's name.

```yaml
# shop/values.yaml
replicaCount: 2            # <- the PARENT chart's value

postgresql:                # <- everything the postgresql subchart reads
  enabled: true
  auth:
    database: shop

cache:                     # <- the ALIAS, not "redis"
  enabled: true
  architecture: standalone

global:                    # <- visible to the parent AND every subchart
  imageRegistry: registry.example.com
```

Three rules in that file:

| Where a value sits | Who can read it |
| --- | --- |
| Top level, e.g. `replicaCount` | The parent chart only |
| Under the subchart's name or `alias`, e.g. `cache.size` | That subchart, as `.Values.size` |
| Under `global` | The parent **and** every subchart, as `.Values.global.x` |

:::warning
The key is the subchart's name — or its `alias` if one is set. A dependency
aliased as `cache` reads `cache:`, not `redis:`. That is easy to get wrong when
copying examples from the upstream chart's README.
:::

## Why it works — one values tree, scoped by name

A parent and its subcharts share one `.Values` tree. Each subchart is handed the
sub-tree under its own name, with `global` grafted in.

Here is a real parent and a real local subchart, built and rendered together. The
subchart's own `values.yaml` says `size: small`:

```helm
mkdir -p cache/templates
cat > cache/Chart.yaml <<'YAML'
apiVersion: v2
name: cache
version: 1.0.0
YAML
cat > cache/values.yaml <<'YAML'
size: small
YAML
cat > cache/templates/cm.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-cache
data:
  chart:          {{ .Chart.Name }}
  size:           {{ .Values.size | quote }}
  registry:       {{ .Values.global.imageRegistry | quote }}
  parentReplicas: {{ .Values.replicaCount | default "unreachable" | quote }}
YAML
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
dependencies:
  - name: cache
    version: 1.0.0
    repository: file://../cache
    condition: cache.enabled
YAML
cat > shop/values.yaml <<'YAML'
replicaCount: 2

global:
  imageRegistry: registry.example.com

cache:
  enabled: true
  size: large
YAML
cat > shop/templates/cm.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-shop
data:
  chart:     {{ .Chart.Name }}
  replicas:  {{ .Values.replicaCount | quote }}
  cacheSize: {{ .Values.cache.size | quote }}
  registry:  {{ .Values.global.imageRegistry | quote }}
YAML
cd shop
helm dependency update
helm template shop .
helm template shop . --set cache.enabled=false
helm template shop . --set size=enormous --show-only charts/cache/templates/cm.yaml
helm template shop . --set cache.size=enormous --show-only charts/cache/templates/cm.yaml
helm template shop . --set cachee.enabled=false --show-only charts/cache/templates/cm.yaml
```

```output
$ mkdir -p cache/templates
$ cat > cache/Chart.yaml <<'YAML'
apiVersion: v2
name: cache
version: 1.0.0
YAML
$ cat > cache/values.yaml <<'YAML'
size: small
YAML
$ cat > cache/templates/cm.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-cache
data:
  chart:          {{ .Chart.Name }}
  size:           {{ .Values.size | quote }}
  registry:       {{ .Values.global.imageRegistry | quote }}
  parentReplicas: {{ .Values.replicaCount | default "unreachable" | quote }}
YAML
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
dependencies:
  - name: cache
    version: 1.0.0
    repository: file://../cache
    condition: cache.enabled
YAML
$ cat > shop/values.yaml <<'YAML'
replicaCount: 2

global:
  imageRegistry: registry.example.com

cache:
  enabled: true
  size: large
YAML
$ cat > shop/templates/cm.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-shop
data:
  chart:     {{ .Chart.Name }}
  replicas:  {{ .Values.replicaCount | quote }}
  cacheSize: {{ .Values.cache.size | quote }}
  registry:  {{ .Values.global.imageRegistry | quote }}
YAML
$ cd shop
$ helm dependency update
Saving 1 charts
Deleting outdated charts
$ helm template shop .
---
# Source: shop/charts/cache/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-cache
data:
  chart:          cache
  size:           "large"
  registry:       "registry.example.com"
  parentReplicas: "unreachable"
---
# Source: shop/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-shop
data:
  chart:     shop
  replicas:  "2"
  cacheSize: "large"
  registry:  "registry.example.com"
$ helm template shop . --set cache.enabled=false
---
# Source: shop/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-shop
data:
  chart:     shop
  replicas:  "2"
  cacheSize: "large"
  registry:  "registry.example.com"
$ helm template shop . --set size=enormous --show-only charts/cache/templates/cm.yaml
---
# Source: shop/charts/cache/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-cache
data:
  chart:          cache
  size:           "large"
  registry:       "registry.example.com"
  parentReplicas: "unreachable"
$ helm template shop . --set cache.size=enormous --show-only charts/cache/templates/cm.yaml
---
# Source: shop/charts/cache/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-cache
data:
  chart:          cache
  size:           "enormous"
  registry:       "registry.example.com"
  parentReplicas: "unreachable"
$ helm template shop . --set cachee.enabled=false --show-only charts/cache/templates/cm.yaml
---
# Source: shop/charts/cache/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-cache
data:
  chart:          cache
  size:           "large"
  registry:       "registry.example.com"
  parentReplicas: "unreachable"
```

Five things that output settles.

**The subchart rendered `large`, not its own default `small`.** The parent's
`cache.size` overrode the child's default. That is the whole mechanism of
configuring a dependency.

**`global.imageRegistry` reached both charts.** Set once in the parent, read in
the subchart as `.Values.global.imageRegistry`.

**`parentReplicas` is `unreachable`.** The subchart cannot see the parent's
top-level `replicaCount`. Values flow down into the named sub-tree and nowhere
else, which is the asymmetry `global` exists to work around.

**`--set cache.enabled=false` removed the subchart entirely**, leaving only the
parent's ConfigMap. That is `condition` doing its job.

**`--set size=enormous` changed nothing.** It set a top-level value belonging to
the parent, and the subchart went on reading `cache.size`. Only
`--set cache.size=enormous` moved it.

:::warning
That fourth render is the single most common dependency mistake, and nothing
errors. You get the old value, a successful render, and no warning of any kind.
:::

:::warning
The last render is worse. `--set cachee.enabled=false` is a typo, so the path
never resolves — and an unresolvable `condition` is **ignored**, not treated as
false. The subchart is still there. A one-letter slip leaves a dependency
switched **on**, which is the opposite of what you would expect.
:::

## condition and tags

**What they do.** `condition` points at a boolean value, and the dependency
renders only when it is true. That is the pattern for "bundled database in
development, managed database in production": `postgresql.enabled: false` in the
production values file, with the application pointed at the real host.

**`tags` do the same for a group:**

```yaml
dependencies:
  - name: postgresql
    tags: [datastores]
  - name: redis
    tags: [datastores]
```

```bash
$ helm template shop --set tags.datastores=false
```

`condition` wins over `tags` when both are present.

:::note
Because a typo leaves a dependency enabled, assert the switch in CI rather than
trusting it. `helm template ... --set x.enabled=false | grep -c "kind: StatefulSet"`
should print `0`.
:::

## Real-world scenarios

**"I set the database password and the database ignored it."**

The value went to the parent rather than the subchart. If the dependency is
`postgresql`, the key is `postgresql.auth.password`, not `auth.password`. If it
is aliased, use the alias.

**"We want the bundled database in staging and a managed one in production."**

`condition` on the dependency, false in the production values file, and the
connection string pointed at the managed host. One chart, two topologies.

**"CI pulled a different subchart version than my laptop did."**

Somebody ran `helm dependency update` in CI. Use `build`, which installs exactly
what `Chart.lock` pins, and commit the lock file.

**"Two subcharts define a helper with the same name."**

Named templates are global across the whole chart tree, so the last one parsed
wins. There is no scoping to save you. That is why upstream charts all write
`postgresql.fullname` rather than `fullname`.

**"How do I read a value the subchart computes?"**

`import-values` copies values from the child's `exports` up into the parent. It
is the only upward path, it is rarely needed, and it couples two charts tightly.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Setting subchart values at the top level | The subchart keeps its default, the render succeeds, and nothing warns you | Nest them under the subchart's name: `postgresql.auth.password` |
| Forgetting the `alias` | A dependency aliased as `cache` ignores every `redis:` key you wrote | Use the alias as the key, not the chart's own name |
| Running `dependency update` in CI | The ranges re-resolve and two runs from one commit differ | `helm dependency build` |
| Not committing `Chart.lock` | Subchart versions drift between machines | Commit it, and let `build` be authoritative |
| Expecting a subchart to see parent values | `.Values.replicaCount` is unreachable from inside the child | Put anything shared under `global` |
| Trusting a `condition` without testing it | A one-letter typo leaves the dependency **on** and deploys a database you already have | Assert it in CI, as shown above |
| Unprefixed helper names in a subchart | Named templates are global across the whole tree, so the last parsed wins | Prefix every helper with its chart name |

## Practice

Your chart declares `postgresql` as a dependency with
`condition: postgresql.enabled`, and you deploy to production with this file:

```yaml
postgres:
  enabled: false
replicaCount: 4
```

What gets deployed, and why?

**The bundled PostgreSQL is deployed**, which is almost certainly not what was
intended. The key is `postgres` and the condition points at `postgresql.enabled`
— one letter different.

The condition path therefore does not resolve, and an unresolvable condition is
ignored rather than false. The session above shows exactly this with
`--set cachee.enabled=false`.

`replicaCount: 4` does apply, since that one really is the parent's own value. So
you get four application replicas and a database nobody asked for.

:::keypoints
- A subchart's values are nested under its name — or its `alias`, if it has one.
- Top-level values belong to the parent only. A subchart cannot read them.
- `global` is the only tree shared by the parent and every subchart.
- Values flow **down** only. `import-values` is the sole upward path and is best avoided.
- An unresolvable `condition` is ignored, not false, so a typo leaves the dependency **on**.
- `helm dependency build` in CI, `update` only when you mean to move a version.
:::
