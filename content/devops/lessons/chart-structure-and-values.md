---
title: Helm chart structure and values — with examples
description: What goes in Chart.yaml, values.yaml and templates, and the exact order in which values.yaml, -f files and --set override one another.
kind: lesson
track: devops
block: F · Helm
order: 46
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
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

A chart has three parts, and one of them causes most Helm confusion: the rules
by which values override one another.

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
| `helm show all <chart>` | Both, plus the README |
| `helm template <chart> -f <file>` | Render with a values file |
| `helm template <chart> --set k=v` | Render with one value overridden |
| `helm template <chart> --set-string k=v` | The same, forced to a string |
| `helm get values <release>` | What a release was given |
| `helm get values <release> --all` | Every value in effect, defaults included |

## Chart.yaml

**What it does.** Identifies the chart. Only three fields are required.

```yaml
apiVersion: v2
name: shop
description: The Riverside Books shop API
type: application
version: 0.1.0
appVersion: "1.0.0"
```

```bash
$ helm show chart shop
apiVersion: v2
appVersion: 1.0.0
description: The Riverside Books shop API
name: shop
type: application
version: 0.1.0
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
A repository indexes charts by `version`, so two charts with the same `version`
and different templates are indistinguishable to it. Change a template, bump
`version`. `appVersion` can stay at `1.0.0` through twenty chart revisions.
:::

## values.yaml

**What it does.** Supplies the defaults, and doubles as the documentation of
what the chart can be configured with.

```yaml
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

```bash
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

:::warning
Note `tag: "1.0"` is quoted. Unquoted, YAML reads `1.0` as a floating-point
number and the rendered image tag becomes `shop-api:1` — a tag that does not
exist, so the pod sits in `ImagePullBackOff` while the file plainly says `1.0`.
Quote anything that looks like a number but is really a string.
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

Each layer overrides the one before it **key by key**, so a values file only
needs to list what differs. Here is the whole chain, really rendered:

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

write("shop/Chart.yaml", "apiVersion: v2\nname: shop\nversion: 0.1.0\n")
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
spec:
  replicas: {{ .Values.replicaCount }}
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
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
""")

# Two override files, to show left-to-right ordering.
write("staging.yaml", 'replicaCount: 3\nimage:\n  tag: "2.0"\n')
write("prod.yaml", 'replicaCount: 5\nimage:\n  tag: "2.3"\n')

def render(*args):
    """Pull just the two interesting lines out of the rendered Deployment."""
    out = helm("template", "shop", "--show-only", "templates/deployment.yaml", *args)
    replicas = next(l.strip() for l in out.split("\n") if l.strip().startswith("replicas:"))
    image = next(l.strip() for l in out.split("\n") if l.strip().startswith("image:"))
    policy = next(l.strip() for l in out.split("\n") if "imagePullPolicy" in l)
    return replicas, image, policy

cases = [
    ("chart defaults only",              []),
    ("-f staging.yaml",                  ["-f", "staging.yaml"]),
    ("-f prod.yaml",                     ["-f", "prod.yaml"]),
    ("-f staging.yaml -f prod.yaml",     ["-f", "staging.yaml", "-f", "prod.yaml"]),
    ("-f prod.yaml -f staging.yaml",     ["-f", "prod.yaml", "-f", "staging.yaml"]),
    ("-f prod.yaml --set replicaCount=9", ["-f", "prod.yaml", "--set", "replicaCount=9"]),
]

for label, args in cases:
    replicas, image, policy = render(*args)
    print(f"{label:36} {replicas:14} {image}")

print()
print("Note the last two rows: naming the SAME two files in a different")
print("order gives a different answer. The rightmost -f wins.")
print()

# Maps merge; lists do not.
write("shop/templates/cm.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-cm
data:
  ports: {{ .Values.ports | toJson }}
""")
write("shop/values.yaml", """replicaCount: 2
image:
  repository: shop-api
  tag: "1.0"
  pullPolicy: IfNotPresent
ports:
  - 8080
  - 8081
  - 8082
""")
write("oneport.yaml", "ports:\n  - 9090\n")
for label, args in [("chart default list", []), ("-f oneport.yaml", ["-f", "oneport.yaml"])]:
    out = helm("template", "shop", "--show-only", "templates/cm.yaml", *args)
    line = next(l.strip() for l in out.split("\n") if l.strip().startswith("ports:"))
    print(f"{label:22} {line}")

print()
print("The three-element list was REPLACED, not merged. Maps merge")
print("key by key; lists are swapped wholesale.")
print()

# The number trap: it lives in YAML files, not on the command line.
write("shop/templates/type.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-type
data:
  rendered: {{ .Values.tag }}
  type:     {{ kindOf .Values.tag }}
""")

def tag_type(label, values_text=None, extra=()):
    if values_text is not None:
        write("tagfile.yaml", values_text)
    out = helm("template", "shop", "--show-only", "templates/type.yaml", *extra)
    rendered = next(l.split(":", 1)[1].strip() for l in out.split("\n")
                    if l.strip().startswith("rendered:"))
    kind = next(l.split(":", 1)[1].strip() for l in out.split("\n")
                if l.strip().startswith("type:"))
    print(f"  {label:34} rendered {rendered:6} type {kind}")

print("the same value 1.0, supplied four ways:")
tag_type('values file, quoted   tag: "1.0"', 'tag: "1.0"\n', ["-f", "tagfile.yaml"])
tag_type("values file, unquoted tag: 1.0",   "tag: 1.0\n",   ["-f", "tagfile.yaml"])
tag_type("--set tag=1.0",                    'tag: "1.0"\n', ["-f", "tagfile.yaml",
                                                              "--set", "tag=1.0"])
tag_type("--set-string tag=1.0",             'tag: "1.0"\n', ["-f", "tagfile.yaml",
                                                              "--set-string", "tag=1.0"])
print()
print("Only the unquoted FILE value became a float, and a float 1.0")
print("renders as 1 -- so the image tag silently loses its decimal.")
```

```output
chart defaults only                  replicas: 2    image: "shop-api:1.0"
-f staging.yaml                      replicas: 3    image: "shop-api:2.0"
-f prod.yaml                         replicas: 5    image: "shop-api:2.3"
-f staging.yaml -f prod.yaml         replicas: 5    image: "shop-api:2.3"
-f prod.yaml -f staging.yaml         replicas: 3    image: "shop-api:2.0"
-f prod.yaml --set replicaCount=9    replicas: 9    image: "shop-api:2.3"

Note the last two rows: naming the SAME two files in a different
order gives a different answer. The rightmost -f wins.

chart default list     ports: [8080,8081,8082]
-f oneport.yaml        ports: [9090]

The three-element list was REPLACED, not merged. Maps merge
key by key; lists are swapped wholesale.

the same value 1.0, supplied four ways:
  values file, quoted   tag: "1.0"   rendered 1.0    type string
  values file, unquoted tag: 1.0     rendered 1      type float64
  --set tag=1.0                      rendered 1.0    type string
  --set-string tag=1.0               rendered 1.0    type string

Only the unquoted FILE value became a float, and a float 1.0
renders as 1 -- so the image tag silently loses its decimal.
```

Two rules, and the second is the one that bites.

| What the key holds | What a later layer does | What that means for you |
| --- | --- | --- |
| A **map** | Merges key by key | An environment file lists only what differs — `image.repository` and `image.pullPolicy` survive from the defaults |
| A **list** | Replaces the whole list | You restate every item, even the ones you are not changing |
| A **scalar** | Replaces it | The rightmost layer wins outright |

:::warning
You cannot *add* one item to a list from an override file. This catches people
constantly with `extraEnv`, `volumes` and `tolerations`: a one-element override
replaces a three-element default entirely, and nothing warns you. A chart that
takes a **map** for anything users extend avoids the problem by design.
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

**`--set-string` forces a string**, for cases where you want `"8080"` rather
than the number `8080`. On Helm 4, plain `--set` already keeps version-like
values as strings, so the two agree for a tag:

```bash
$ helm template shop --set tag=1.0 --show-only templates/cm.yaml | grep kind:
  kind: string
$ helm template shop --set-string tag=1.0 --show-only templates/cm.yaml | grep kind:
  kind: string
```

:::note
The number problem is in YAML files, not on the command line. On older Helm 3
releases `--set` did coerce, which is why so much existing advice says to reach
for `--set-string` — worth knowing when you read it, and worth testing on your
own version rather than believing either of us.
:::

:::tip
`--set` is for one-off overrides, not for configuration. Anything you would type
twice belongs in a values file that is committed, reviewable and diffable. A
long `--set` chain in a deploy script is configuration with no history.
:::

## helm get values — what a release actually used

**What it does.** For an installed release, shows what was supplied. This needs
a cluster, so it is a transcript.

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
maps key by key: where both sides have a map it recurses, and where either side
has a scalar or a list the later layer wins outright.

That single rule explains everything above — why a short environment file is
enough, and why you cannot append to a list. It is also why the order of `-f`
flags is significant and not merely stylistic.

## Real-world scenarios

**"The image tag renders as `1` instead of `1.0`."**

YAML parsed it as a float. Quote it in `values.yaml`, or use `--set-string`, or
pipe it through `| quote` in the template. All three work; quoting in
`values.yaml` is the one that also documents the intent.

**"My extra environment variables replaced the chart's instead of adding to
them."**

Lists are replaced wholesale. Restate the full list in your override, or use a
chart that takes a map rather than a list for that field — which is why
well-written charts prefer maps for anything users extend.

**"Two engineers get different results from the same values files."**

Check the order of the `-f` flags and whether either is also passing `--set`.
The rightmost file wins, and `--set` beats every file. `helm get values --all`
on the release settles it.

**"Which values did production actually get?"**

`helm get values <release> --all`. Do not infer it from the repository: somebody
may have passed `--set` by hand, and that is recorded in the release, not in
Git.

**"The chart has a value I cannot find in the docs."**

`helm show values <chart>` prints the authoritative defaults, which is better
than any README because it cannot drift from the chart.

**"Can I put secrets in a values file?"**

Not in a committed one. Values end up in the release Secret in plain text and in
`helm get values`, so treat them as visible. Use a Secret the chart references
by name, or a secrets operator, as in the Kubernetes lesson.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Unquoted version numbers in a values file | `1.0` becomes `1`, `1.10` becomes `1.1`, `no` becomes `false` | Quote them: `tag: "1.0"` |
| Expecting lists to merge | A one-item override wipes out the chart's whole list | Restate the full list, or use a chart that takes a map |
| Getting `-f` order backwards | The file you meant to win is overridden by the one after it | The rightmost `-f` wins; check the flag order, not the filenames |
| Long `--set` chains in a deploy script | Configuration with no history, and no way to review a change | Commit a values file and pass it with `-f` |
| Confusing `version` and `appVersion` | A repository cannot tell two different charts apart | Bump `version` whenever the templates change |
| Reading values from Git rather than the release | Somebody passed `--set` by hand and Git never saw it | `helm get values <release> --all` |
| Putting secrets in a committed values file | They sit in plain text in the release Secret and in `helm get values` | Reference a Secret by name, or use a secrets operator |
| Omitting a configurable key instead of writing `{}` | `.Values.env` is nil and `range` fails in a way the empty map would not | Declare it as `env: {}` |

## Practice

You run this. What replica count and image tag come out, and why?

```bash
$ helm template shop -f prod.yaml -f staging.yaml --set image.tag=4.0
```

Given `prod.yaml` sets `replicaCount: 5` and `tag: "2.3"`, and `staging.yaml`
sets `replicaCount: 3` and `tag: "2.0"`:

**`replicas: 3`** — both files set it, and `staging.yaml` is further right, so it
wins. The order of the flags decides this, not the filenames; naming them the
other way round would give 5.

**`image: "shop-api:4.0"`** — `--set` beats every file, so the tag comes from the
command line, and on Helm 4 `--set` keeps it as a string.

The part worth checking is what would have happened had that `4.0` been written
in `staging.yaml` **unquoted** instead. Then YAML would read it as a float, it
would render as `shop-api:4`, and the pod would sit in `ImagePullBackOff`
pulling a tag that does not exist — while every file you open plainly says
`4.0`. The measurement above shows exactly that: unquoted in a file is the only
one of the four forms that loses the decimal.

So the habit is to **quote version-like values in YAML files**. Reaching for
`--set-string` is the advice you will read everywhere, and it addresses a
coercion that Helm 4 no longer performs on the command line.

:::keypoints
- `Chart.yaml` is metadata, `values.yaml` is the defaults and the documentation, `templates/` is the manifests.
- Values merge in a fixed order: chart defaults, then each `-f` file left to right, then `--set`.
- Maps merge key by key. **Lists are replaced wholesale** — you cannot append one item from an override file.
- Quote version-like values in YAML files; unquoted `1.0` is a float and renders as `1`.
- `helm show values` is what a chart accepts; `helm get values --all` is what a release really used.
- Bump `version` whenever the templates change. `appVersion` is only a label.
:::
