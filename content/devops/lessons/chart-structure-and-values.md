---
title: Helm chart structure and values — with examples
description: What goes in Chart.yaml, values.yaml and templates, and the exact order in which values.yaml, -f files and --set override one another.
kind: lesson
track: devops
block: F · Helm
order: 46
runtime: helm
version: Helm 4.1
tested: yes
reviewed: 2026-12-26
answer: A chart is Chart.yaml for metadata, values.yaml for defaults and templates for the manifests. Values are merged in order — the chart defaults first, then each -f file left to right, then each --set — so --set always wins and the last file named beats the first.
faq:
  - question: In what order are Helm values applied?
    answer: Chart defaults first, then every -f file in the order you name them, then --set, then --set-string and --set-file. Later layers override earlier ones key by key, so --set always wins over any file.
  - question: Does a values file replace the defaults or merge with them?
    answer: Maps merge key by key, so you only need to list what differs. Lists are the exception — a list in a later layer replaces the whole list rather than merging into it, which surprises people with things like extra environment variables.
  - question: Why did my image tag become a number?
    answer: Because YAML read an unquoted 1.0 as a float, so the rendered tag is 1 rather than 1.0. Quote version-like values in values.yaml, or pipe them through quote in the template, or use --set-string.
  - question: How do I see the values a chart actually used?
    answer: helm show values prints the chart defaults, and for an installed release helm get values shows what was supplied, with --all including every default that was in effect.
  - question: What is the difference between version and appVersion?
    answer: version is the chart's own version and must be bumped whenever you change the templates, since that is what a repository indexes. appVersion is only a label recording which release of the software the chart installs.
---

A chart has three parts. One of them causes most Helm confusion: the rules by
which values override one another.

On this page you will learn how to:

- read and write `Chart.yaml`, and tell `version` from `appVersion`
- use `values.yaml` as both the defaults and the documentation
- apply the fixed order in which files and `--set` override one another
- see why maps merge and lists do not
- find out what values a release actually used

```text
   shop/
     Chart.yaml        metadata: name, version, appVersion, dependencies
     values.yaml       the DEFAULT values, and your documentation of them
     templates/        the manifests, with {{ }} placeholders
     charts/           subcharts, if any
     .helmignore       what to leave out when packaging
```

:::syntax
```bash
helm template <chart> -f values.yaml --set key=value
```

Chart defaults first, then every `-f` file left to right, then every `--set`.
Later layers win.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `helm show chart <chart>` | The metadata from `Chart.yaml` |
| `helm show values <chart>` | The chart's default values |
| `helm template <chart> -f <file>` | Render with a values file |
| `helm template <chart> --set k=v` | Render with one value overridden |
| `helm template <chart> --set-string k=v` | The same, forced to a string |
| `helm get values <release>` | What a release was given |
| `helm get values <release> --all` | Every value in effect, defaults included |

## Chart.yaml and values.yaml

**What they do.** `Chart.yaml` identifies the chart; only three fields are
required. `values.yaml` supplies the defaults, and doubles as the documentation
of what the chart can be configured with. `helm show` reads both back:

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
description: The Riverside Books shop API
type: application
version: 0.1.0
appVersion: "1.0.0"
YAML
cat > shop/values.yaml <<'YAML'
replicaCount: 2

image:
  repository: shop-api
  tag: "1.0"
  pullPolicy: IfNotPresent

service:
  port: 80

resources:
  requests:
    cpu: 100m
    memory: 128Mi

env: {}
YAML
helm show chart shop
helm show values shop
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
description: The Riverside Books shop API
type: application
version: 0.1.0
appVersion: "1.0.0"
YAML
$ cat > shop/values.yaml <<'YAML'
replicaCount: 2

image:
  repository: shop-api
  tag: "1.0"
  pullPolicy: IfNotPresent

service:
  port: 80

resources:
  requests:
    cpu: 100m
    memory: 128Mi

env: {}
YAML
$ helm show chart shop
apiVersion: v2
appVersion: 1.0.0
description: The Riverside Books shop API
name: shop
type: application
version: 0.1.0
$ helm show values shop
replicaCount: 2

image:
  repository: shop-api
  tag: "1.0"
  pullPolicy: IfNotPresent

service:
  port: 80

resources:
  requests:
    cpu: 100m
    memory: 128Mi

env: {}
```

| Field | What it is |
| --- | --- |
| `apiVersion` | `v2` for Helm 3 and later. `v1` is Helm 2. |
| `name` | The chart's name. Must match the directory. |
| `version` | **The chart's** version. Bump it when templates change. |
| `appVersion` | The version of the software installed. A label only. |
| `type` | `application`, or `library` for a chart of helpers only |
| `dependencies` | Subcharts — covered in its own lesson |

:::warning
A repository indexes charts by `version`. Two charts with the same `version` and
different templates are indistinguishable to it. Change a template, bump
`version`. `appVersion` can stay at `1.0.0` through twenty chart revisions.
:::

:::warning
Note `tag: "1.0"` is quoted. Unquoted, YAML reads `1.0` as a floating-point
number and the rendered tag becomes `shop-api:1`. That tag does not exist, so the
pod sits in `ImagePullBackOff` while the file plainly says `1.0`. There is a
demonstration of this further down.
:::

:::note
`env: {}` is there on purpose. An empty map documents that the key exists and is
configurable. Omit it entirely and `.Values.env` is nil, so a `range` over it in
a template fails differently.
:::

## Where values come from, in order

**What it does.** Helm merges several sources into one `.Values` object, and the
order is fixed:

```text
   1. the chart's own values.yaml            (lowest priority)
   2. a parent chart's values, for subcharts
   3. each -f / --values file, LEFT TO RIGHT
   4. --set
   5. --set-string
   6. --set-file                              (highest priority)
```

Each layer overrides the one before it **key by key**. A values file therefore
lists only what differs.

Here is the whole chain, really rendered. The chart is a ConfigMap, so each
render is short enough to compare:

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
cat > shop/values.yaml <<'YAML'
replicaCount: 2
image:
  repository: shop-api
  tag: "1.0"
  pullPolicy: IfNotPresent
YAML
cat > shop/templates/settings.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-settings
data:
  replicas: "{{ .Values.replicaCount }}"
  image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
  pullPolicy: "{{ .Values.image.pullPolicy }}"
YAML
cat > staging.yaml <<'YAML'
replicaCount: 3
image:
  tag: "2.0"
YAML
cat > prod.yaml <<'YAML'
replicaCount: 5
image:
  tag: "2.3"
YAML
helm template shop shop
helm template shop shop -f staging.yaml
helm template shop shop -f staging.yaml -f prod.yaml
helm template shop shop -f prod.yaml -f staging.yaml
helm template shop shop -f prod.yaml --set replicaCount=9
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
$ cat > shop/values.yaml <<'YAML'
replicaCount: 2
image:
  repository: shop-api
  tag: "1.0"
  pullPolicy: IfNotPresent
YAML
$ cat > shop/templates/settings.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-settings
data:
  replicas: "{{ .Values.replicaCount }}"
  image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
  pullPolicy: "{{ .Values.image.pullPolicy }}"
YAML
$ cat > staging.yaml <<'YAML'
replicaCount: 3
image:
  tag: "2.0"
YAML
$ cat > prod.yaml <<'YAML'
replicaCount: 5
image:
  tag: "2.3"
YAML
$ helm template shop shop
---
# Source: shop/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-settings
data:
  replicas: "2"
  image: "shop-api:1.0"
  pullPolicy: "IfNotPresent"
$ helm template shop shop -f staging.yaml
---
# Source: shop/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-settings
data:
  replicas: "3"
  image: "shop-api:2.0"
  pullPolicy: "IfNotPresent"
$ helm template shop shop -f staging.yaml -f prod.yaml
---
# Source: shop/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-settings
data:
  replicas: "5"
  image: "shop-api:2.3"
  pullPolicy: "IfNotPresent"
$ helm template shop shop -f prod.yaml -f staging.yaml
---
# Source: shop/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-settings
data:
  replicas: "3"
  image: "shop-api:2.0"
  pullPolicy: "IfNotPresent"
$ helm template shop shop -f prod.yaml --set replicaCount=9
---
# Source: shop/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-settings
data:
  replicas: "9"
  image: "shop-api:2.3"
  pullPolicy: "IfNotPresent"
```

Three things that output settles.

**A values file lists only what differs.** `staging.yaml` never mentions
`pullPolicy` or `repository`, and both survive from the defaults. That is the
map merge.

**The rightmost `-f` wins.** The same two files in the other order give a
different answer: `staging.yaml -f prod.yaml` renders 5, and
`prod.yaml -f staging.yaml` renders 3. Nothing about the filenames decides it.

**`--set` beats every file.** `-f prod.yaml --set replicaCount=9` keeps
`prod.yaml`'s tag and takes the `--set` replica count.

## Lists are replaced, not merged

This is the exception to the key-by-key merge, and it is the one that bites:

```helm
mkdir -p ports/templates
cat > ports/Chart.yaml <<'YAML'
apiVersion: v2
name: ports
version: 0.1.0
YAML
cat > ports/values.yaml <<'YAML'
ports:
  - 8080
  - 8081
  - 8082
YAML
cat > ports/templates/settings.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: ports
data:
  ports: "{{ .Values.ports }}"
YAML
cat > oneport.yaml <<'YAML'
ports:
  - 9090
YAML
helm template ports ports
helm template ports ports -f oneport.yaml
```

```output
$ mkdir -p ports/templates
$ cat > ports/Chart.yaml <<'YAML'
apiVersion: v2
name: ports
version: 0.1.0
YAML
$ cat > ports/values.yaml <<'YAML'
ports:
  - 8080
  - 8081
  - 8082
YAML
$ cat > ports/templates/settings.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: ports
data:
  ports: "{{ .Values.ports }}"
YAML
$ cat > oneport.yaml <<'YAML'
ports:
  - 9090
YAML
$ helm template ports ports
---
# Source: ports/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: ports
data:
  ports: "[8080 8081 8082]"
$ helm template ports ports -f oneport.yaml
---
# Source: ports/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: ports
data:
  ports: "[9090]"
```

The three-element list was **replaced**, not merged.

| What the key holds | What a later layer does | What that means for you |
| --- | --- | --- |
| A **map** | Merges key by key | An environment file lists only what differs |
| A **list** | Replaces the whole list | You restate every item, even unchanged ones |
| A **scalar** | Replaces it | The rightmost layer wins outright |

:::warning
You cannot *add* one item to a list from an override file. This catches people
constantly with `extraEnv`, `volumes` and `tolerations`. A one-element override
replaces a three-element default entirely, and nothing warns you. A chart that
takes a **map** for anything users extend avoids the problem by design.
:::

## The unquoted number trap

**What it does.** YAML types a bare `1.0` as a number, and a template renders a
float `1.0` as `1`. Sprig's `kindOf` makes the type visible, so here is the same
value supplied three ways:

```helm
mkdir -p tagtype/templates
cat > tagtype/Chart.yaml <<'YAML'
apiVersion: v2
name: tagtype
version: 0.1.0
YAML
cat > tagtype/values.yaml <<'YAML'
quoted: "1.0"
unquoted: 1.0
YAML
cat > tagtype/templates/settings.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: tagtype
data:
  quoted:   "{{ .Values.quoted }}"   # kind {{ kindOf .Values.quoted }}
  unquoted: "{{ .Values.unquoted }}" # kind {{ kindOf .Values.unquoted }}
YAML
helm template t tagtype
helm template t tagtype --set unquoted=1.0
helm template t tagtype --set-string unquoted=1.0
```

```output
$ mkdir -p tagtype/templates
$ cat > tagtype/Chart.yaml <<'YAML'
apiVersion: v2
name: tagtype
version: 0.1.0
YAML
$ cat > tagtype/values.yaml <<'YAML'
quoted: "1.0"
unquoted: 1.0
YAML
$ cat > tagtype/templates/settings.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: tagtype
data:
  quoted:   "{{ .Values.quoted }}"   # kind {{ kindOf .Values.quoted }}
  unquoted: "{{ .Values.unquoted }}" # kind {{ kindOf .Values.unquoted }}
YAML
$ helm template t tagtype
---
# Source: tagtype/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: tagtype
data:
  quoted:   "1.0"   # kind string
  unquoted: "1" # kind float64
$ helm template t tagtype --set unquoted=1.0
---
# Source: tagtype/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: tagtype
data:
  quoted:   "1.0"   # kind string
  unquoted: "1.0" # kind string
$ helm template t tagtype --set-string unquoted=1.0
---
# Source: tagtype/templates/settings.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: tagtype
data:
  quoted:   "1.0"   # kind string
  unquoted: "1.0" # kind string
```

Only the **unquoted file value** became a `float64`, and it rendered as `1`. No
such image tag exists, so the pod sits in `ImagePullBackOff` — while the values
file plainly reads `1.0`.

Both `--set` and `--set-string` produced a string. On Helm 4 plain `--set`
already keeps version-like values as strings, so for a tag the two agree.

:::note
The number problem is in YAML files, not on the command line. On older Helm 3
releases `--set` did coerce, which is why so much existing advice reaches for
`--set-string`. Worth knowing when you read it. Test it on your own version
rather than believing either of us.
:::

## --set, and its syntax

**What it does.** Overrides a single value from the command line, above every
file.

| Form | Effect |
| --- | --- |
| `--set replicaCount=5` | A scalar |
| `--set image.tag=2.3` | A nested key |
| `--set 'ports={8080,8081}'` | A list |
| `--set env.LOG_LEVEL=debug` | A map entry |
| `--set 'node\.label=x'` | A literal dot, escaped |
| `--set-string image.tag=1.0` | Forced to a string |
| `--set-file config=app.conf` | The **contents** of a file as the value |

:::tip
`--set` is for one-off overrides, not for configuration. Anything you would type
twice belongs in a values file that is committed, reviewable and diffable. A long
`--set` chain in a deploy script is configuration with no history.
:::

## helm get values — what a release actually used

**What it does.** For an installed release, shows what was supplied. This needs a
cluster, so it is a transcript.

```bash
$ helm get values shop -n shop
USER-SUPPLIED VALUES:
image:
  tag: "2.3"
replicaCount: 5
```

```bash
$ helm get values shop -n shop --all
COMPUTED VALUES:
image:
  pullPolicy: IfNotPresent
  repository: shop-api
  tag: "2.3"
replicaCount: 5
service:
  port: 80
```

The difference matters when debugging:

| Command | What it shows | Answers |
| --- | --- | --- |
| `helm get values <release>` | Only the overrides that were supplied | What somebody chose |
| `helm get values <release> --all` | The merged result, defaults included | What the templates actually read |
| `helm show values <chart>` | The chart's own defaults, no release involved | What the chart accepts |

## Why it works — a merge, not a replacement

`.Values` is one object, built by merging every layer in order. Helm walks both
maps key by key. Where both sides have a map it recurses. Where either side has a
scalar or a list, the later layer wins outright.

That single rule explains everything above. It is why a short environment file is
enough, and why you cannot append to a list. It is also why `-f` order is
significant rather than stylistic.

## Real-world scenarios

**"The image tag renders as `1` instead of `1.0`."**

YAML parsed it as a float. Quote it in `values.yaml`, use `--set-string`, or pipe
it through `| quote` in the template. All three work. Quoting in `values.yaml` is
the one that also documents the intent.

**"My extra environment variables replaced the chart's instead of adding to
them."**

Lists are replaced wholesale. Restate the full list, or use a chart that takes a
map for that field.

**"Two engineers get different results from the same values files."**

Check the order of the `-f` flags, and whether either is also passing `--set`.
The rightmost file wins, and `--set` beats every file.

**"Which values did production actually get?"**

`helm get values <release> --all`. Do not infer it from the repository. Somebody
may have passed `--set` by hand, and that is recorded in the release, not in Git.

**"Can I put secrets in a values file?"**

Not in a committed one. Values sit in plain text in the release Secret and in
`helm get values`, so treat them as visible. Use a Secret the chart references
by name, or a secrets operator.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Unquoted version numbers in a values file | `1.0` becomes `1`, `1.10` becomes `1.1`, `no` becomes `false` | Quote them: `tag: "1.0"` |
| Expecting lists to merge | A one-item override wipes out the chart's whole list | Restate the full list, or use a chart that takes a map |
| Getting `-f` order backwards | The file you meant to win is overridden by the one after it | The rightmost `-f` wins; check the flag order, not the filenames |
| Long `--set` chains in a deploy script | Configuration with no history, and no way to review a change | Commit a values file and pass it with `-f` |
| Reading values from Git rather than the release | Somebody passed `--set` by hand and Git never saw it | `helm get values <release> --all` |
| Putting secrets in a committed values file | They sit in plain text in the release Secret and in `helm get values` | Reference a Secret by name, or use a secrets operator |
| Omitting a configurable key instead of writing `{}` | `.Values.env` is nil and `range` fails in a way the empty map would not | Declare it as `env: {}` |

## Practice

You run this. What replica count and image tag come out, and why?

```bash
$ helm template shop shop -f prod.yaml -f staging.yaml --set image.tag=4.0
```

Given `prod.yaml` sets `replicaCount: 5` and `tag: "2.3"`, and `staging.yaml`
sets `replicaCount: 3` and `tag: "2.0"`:

**`replicas: 3`.** Both files set it, and `staging.yaml` is further right, so it
wins. The flag order decides this, not the filenames.

**`tag: 4.0`.** `--set` sits above every file, so neither file's tag survives.

Change nothing but the order of the two `-f` flags and the replica count becomes
5. That is the whole lesson of this page in one command.

:::keypoints
- Chart defaults first, then each `-f` left to right, then `--set`. Later layers win.
- Maps merge key by key, so an environment file lists only what differs.
- Lists are replaced wholesale. You cannot append to one from an override file.
- An unquoted `1.0` in a values file is a float, and renders as `1`. Quote version-like values.
- The rightmost `-f` wins: the same two files in the other order give a different answer.
- `helm get values --all` is the only honest answer to "what did production get?"
:::
