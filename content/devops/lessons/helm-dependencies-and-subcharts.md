---
title: Helm dependencies and subcharts — with examples
description: Declare another chart as a dependency, pass values into it, and switch it off with condition. Includes a real parent and subchart rendered together.
kind: lesson
track: devops
block: F · Helm
order: 51
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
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

## The commands at a glance

| Command | What it does |
| --- | --- |
| `helm dependency update <chart>` | Resolve versions, download, write `Chart.lock` |
| `helm dependency build <chart>` | Download exactly what `Chart.lock` pins |
| `helm dependency list <chart>` | What is declared, and whether it is present |
| `helm repo add <name> <url>` | Register a chart repository |
| `helm repo update` | Refresh the repository indexes |
| `helm search repo <term>` | Find a chart in your repositories |
| `helm pull <chart> --untar` | Download a chart to look inside it |
| `helm package <chart>` | Build a `.tgz` for publishing |

## Declaring a dependency

**What it does.** Lists another chart in `Chart.yaml`, with a version range and
where to get it.

```yaml
apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"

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

```bash
$ helm dependency update shop
Hang tight while we grab the latest from your chart repositories...
Saving 3 charts
Downloading postgresql from repo https://charts.bitnami.com/bitnami
Downloading redis from repo https://charts.bitnami.com/bitnami
Deleting outdated charts
$ ls shop/charts
common-1.0.0.tgz  postgresql-15.5.38.tgz  redis-20.1.7.tgz
```

**`Chart.lock` is written at the same time**, pinning the exact versions
resolved. It is the Helm equivalent of a lockfile, and it should be committed:

```yaml
dependencies:
- name: postgresql
  repository: https://charts.bitnami.com/bitnami
  version: 15.5.38
digest: sha256:4f1e8c3a7b2d9e05f6a1c84b3d7e2a9b5c8f0d31e6a4b7c2d9e5f81a3b6c4d70
generated: "2026-12-23T11:40:02Z"
```

**Use `helm dependency build` in CI, not `update`.** `build` installs exactly
what the lock pins; `update` re-resolves the ranges and can quietly pull a newer
patch release, so two CI runs from the same commit are no longer identical.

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
  primary:
    persistence:
      size: 20Gi

cache:                     # <- the ALIAS, not "redis"
  enabled: true
  architecture: standalone

global:                    # <- visible to the parent AND every subchart
  imageRegistry: registry.example.com
  storageClass: standard
```

Three rules in that file:

**The key is the subchart's name** — or its `alias` if one is set. A dependency
aliased as `cache` reads `cache:`, not `redis:`, which is easy to get wrong when
copying examples from the upstream chart's README.

**`global` is shared.** Anything under it is visible to the parent and to every
subchart, at `.Values.global.imageRegistry`. It is the only automatic sharing
there is, and it is how a registry or a storage class is set once.

**A parent can override a subchart's defaults, and nothing else can.** Values
flow *down* only. A subchart cannot read the parent's top-level values, which is
why `global` exists.

## condition — switching a dependency off

**What it does.** Points at a boolean value; the dependency renders only when it
is true.

```yaml
dependencies:
  - name: postgresql
    version: "15.5.x"
    repository: https://charts.bitnami.com/bitnami
    condition: postgresql.enabled
```

```bash
$ helm template shop --set postgresql.enabled=false | grep -c "kind: StatefulSet"
0
$ helm template shop --set postgresql.enabled=true | grep -c "kind: StatefulSet"
1
```

That is the pattern for "bundled database in development, managed database in
production": `postgresql.enabled: false` in the production values file, and the
application points at the real host instead.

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

**`condition` wins over `tags`** when both are present, and a missing condition
path is simply ignored rather than treated as false — so a typo in a condition
leaves the dependency switched **on**, which is the opposite of what you might
expect.

## Why it works — one values tree, scoped by name

A parent and its subcharts share one `.Values` tree. Each subchart is handed the
sub-tree under its own name, with `global` grafted in. Here is a real parent and
a real local subchart, rendered together:

```python
import os, subprocess, tempfile

work = tempfile.mkdtemp()

def helm(*args):
    done = subprocess.run(["helm", *args], cwd=work, capture_output=True, text=True)
    return (done.stdout + done.stderr).replace("\r\n", "\n").rstrip()

def write(path, text):
    full = os.path.join(work, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", newline="\n", encoding="utf-8") as fh:
        fh.write(text)

# --- the subchart, vendored directly into charts/ ---
write("shop/charts/cache/Chart.yaml", """apiVersion: v2
name: cache
version: 1.0.0
""")
write("shop/charts/cache/values.yaml", """size: small
enabled: true
""")
write("shop/charts/cache/templates/cm.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-cache
data:
  chart:    {{ .Chart.Name }}
  size:     {{ .Values.size | quote }}
  registry: {{ .Values.global.imageRegistry | default "none" | quote }}
  parentReplicas: {{ .Values.replicaCount | default "unreachable" | quote }}
""")

# --- the parent ---
write("shop/Chart.yaml", """apiVersion: v2
name: shop
version: 0.1.0
dependencies:
  - name: cache
    version: 1.0.0
    condition: cache.enabled
""")
write("shop/values.yaml", """replicaCount: 2

cache:
  size: large

global:
  imageRegistry: registry.example.com
""")
write("shop/templates/cm.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-shop
data:
  chart:      {{ .Chart.Name }}
  replicas:   {{ .Values.replicaCount | quote }}
  cacheSize:  {{ .Values.cache.size | quote }}
  registry:   {{ .Values.global.imageRegistry | quote }}
""")

def configmaps(*args):
    """Pull the rendered key/values out of every ConfigMap."""
    out = helm("template", "shop", *args)
    blocks, current = {}, None
    for line in out.split("\n"):
        if line.startswith("  name:"):
            current = line.split(":", 1)[1].strip()
            blocks[current] = []
        elif current and line.startswith("  ") and ":" in line and "name:" not in line:
            blocks[current].append(line.strip())
    return blocks

print("--- both charts rendered together ---")
for name, pairs in configmaps().items():
    print(f"  {name}")
    for pair in pairs:
        print(f"      {pair}")

print("\n--- the same, with the subchart switched off ---")
for name, pairs in configmaps("--set", "cache.enabled=false").items():
    print(f"  {name}")

print("\n--- setting 'size' at the TOP level does not reach the subchart ---")
out = configmaps("--set", "size=enormous")
print(f"  subchart size: "
      f"{[p for p in out['release-name-cache'] if p.startswith('size:')][0]}")
print("\n--- setting 'cache.size' does ---")
out = configmaps("--set", "cache.size=enormous")
print(f"  subchart size: "
      f"{[p for p in out['release-name-cache'] if p.startswith('size:')][0]}")
```

```output
--- both charts rendered together ---
  release-name-cache
      chart:    cache
      size:     "large"
      registry: "registry.example.com"
      parentReplicas: "unreachable"
  release-name-shop
      chart:      shop
      replicas:   "2"
      cacheSize:  "large"
      registry:   "registry.example.com"

--- the same, with the subchart switched off ---
  release-name-shop

--- setting 'size' at the TOP level does not reach the subchart ---
  subchart size: size:     "large"

--- setting 'cache.size' does ---
  subchart size: size:     "enormous"
```

Four things that output settles.

**The subchart's own `values.yaml` said `size: small`, and it rendered
`large`** — because the parent's `cache.size` overrides the child's default.
That is the whole mechanism of configuring a dependency.

**`global.imageRegistry` reached both charts.** It is set once in the parent and
is visible in the subchart as `.Values.global.imageRegistry`.

**`parentReplicas` is `unreachable`.** The subchart cannot see the parent's
top-level `replicaCount`; values flow down into the named sub-tree and nothing
else. This is the asymmetry that `global` exists to work around.

**`--set size=enormous` changed nothing in the subchart.** It set a top-level
value that belongs to the parent, and the subchart kept reading `cache.size`.
This is the single most common dependency mistake, and note that **nothing
errors** — you get the old value and no warning.

## Real-world scenarios

**"I set the database password and the database ignored it."**

The value went to the parent rather than the subchart. If the dependency is
`postgresql`, the key is `postgresql.auth.password`, not `auth.password` — and
if it is aliased, use the alias. `helm template` and grep for the rendered Secret
to confirm.

**"We want the bundled database in staging and a managed one in production."**

`condition` on the dependency, false in the production values file, and the
application's connection string pointed at the managed host. One chart, two
topologies, no separate chart to maintain.

**"CI pulled a different subchart version than my laptop did."**

Somebody ran `helm dependency update` in CI. Use `build`, which installs exactly
what `Chart.lock` pins, and commit the lock file.

**"A typo in `condition` left the subchart enabled."**

A condition path that does not resolve is ignored, so the dependency renders. If
you depend on switching something off, assert it:
`helm template ... --set x.enabled=false | grep -c StatefulSet` in a test.

**"Two subcharts define a helper with the same name."**

Named templates are global across the whole chart tree, so the last one parsed
wins. There is no scoping to save you — the fix is prefixing, which is why
upstream charts all write `postgresql.fullname` rather than `fullname`.

**"How do I read a value the subchart computes?"**

`import-values` in the dependency entry copies values from the child's
`exports` up into the parent. It is the only upward path, it is rarely needed,
and it is worth avoiding unless you own both charts.

## Common mistakes

**Setting subchart values at the top level.** They have to be nested under the
subchart's name, and nothing warns you.

**Forgetting the `alias`.** An aliased dependency reads the alias, not its own
name.

**Running `dependency update` in CI.** Use `build` so the lock is authoritative.

**Not committing `Chart.lock`.** The versions can then drift between machines.

**Expecting a subchart to see parent values.** Only `global` is shared.

**Trusting a `condition` without testing it.** A typo leaves the dependency on.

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
intended. The key is `postgres`, and the condition points at
`postgresql.enabled` — one letter different. The condition path does not
resolve, Helm treats a missing condition as "no opinion", and the dependency
renders.

Nothing errors, nothing warns, and `helm template` happily produces a
StatefulSet and a PersistentVolumeClaim for a database the production
environment already has elsewhere. The first symptom is usually a surprise
PersistentVolume or a second database quietly accumulating no data.

Two defences. Fix the key to `postgresql`, and then **assert it** rather than
trusting it:

```bash
$ helm template shop -f values-prod.yaml | grep -c "kind: StatefulSet"
0
```

A line like that in CI turns a silent misconfiguration into a failed build,
which is the only reliable protection against a typo that Helm is designed to
ignore.
